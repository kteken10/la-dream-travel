/**
 * Applique les migrations de supabase/migrations, dans l'ordre, chacune dans une transaction.
 * Suivi compatible avec la CLI Supabase (supabase_migrations.schema_migrations).
 *
 *   npm run db:migrate                 # base de DATABASE_URL (.env.local)
 *   npm run db:migrate -- --local      # PostgreSQL local : applique d'abord la compatibilité Supabase
 *   npm run db:migrate -- --url <url>  # base explicite
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { loadLocalEnv } from "./lib/env";

export async function migrate(databaseUrl: string, opts: { local: boolean; quiet?: boolean }) {
  const root = path.resolve(import.meta.dirname, "..");
  const sql = postgres(databaseUrl, { max: 1, onnotice: () => {}, prepare: false });
  const log = (msg: string) => opts.quiet || console.log(msg);
  try {
    if (opts.local) {
      await sql.unsafe(readFileSync(path.join(root, "supabase", "local", "shim.sql"), "utf8"));
    }
    await sql.unsafe(`
      create schema if not exists supabase_migrations;
      create table if not exists supabase_migrations.schema_migrations (
        version text primary key, statements text[], name text
      );`);
    const applied = new Set(
      (await sql<{ version: string }[]>`select version from supabase_migrations.schema_migrations`).map((r) => r.version),
    );
    const dir = path.join(root, "supabase", "migrations");
    const files = readdirSync(dir).filter((f) => /^\d{14}_.+\.sql$/.test(f)).sort();
    let count = 0;
    for (const file of files) {
      const version = file.slice(0, 14);
      if (applied.has(version)) continue;
      const name = file.slice(15, -4);
      const content = readFileSync(path.join(dir, file), "utf8");
      await sql.begin(async (tx) => {
        await tx.unsafe(content);
        await tx`insert into supabase_migrations.schema_migrations (version, name) values (${version}, ${name})`;
      });
      log(`  appliquée : ${file}`);
      count++;
    }
    log(count === 0 ? "Base à jour." : `${count} migration(s) appliquée(s).`);
  } finally {
    await sql.end();
  }
}

async function main() {
  loadLocalEnv();
  const args = process.argv.slice(2);
  const urlIndex = args.indexOf("--url");
  const local = args.includes("--local");
  const url =
    (urlIndex >= 0 ? args[urlIndex + 1] : undefined) ??
    (local ? process.env.LOCAL_DATABASE_URL ?? "postgres://postgres@127.0.0.1:54329/travel_dev" : process.env.DATABASE_URL);
  if (!url) {
    console.error("DATABASE_URL manquante (lancez `npm run env:local`, ou utilisez --local).");
    process.exit(1);
  }
  await migrate(url, { local });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main().catch((err) => {
    console.error("Échec de la migration :", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
