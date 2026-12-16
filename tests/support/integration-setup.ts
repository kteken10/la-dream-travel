/**
 * Prépare une base PostgreSQL vierge pour les tests d'intégration :
 * démarre l'instance locale si besoin, recrée la base travel_test, applique la compatibilité Supabase et les migrations.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import postgres from "postgres";
import { migrate } from "../../scripts/db-migrate";

const port = process.env.LOCAL_PG_PORT ?? "54329";
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? `postgres://postgres@127.0.0.1:${port}/travel_test`;

export default async function setup() {
  if (!process.env.TEST_DATABASE_URL) {
    const res = spawnSync(process.execPath, [path.resolve(import.meta.dirname, "../../scripts/local-db.mjs"), "start"], {
      encoding: "utf8",
      stdio: "ignore",
    });
    if (res.status !== 0) throw new Error("Impossible de démarrer PostgreSQL local (npm run db:local start).");
  }
  const admin = postgres(TEST_DATABASE_URL.replace(/\/[^/]+$/, "/postgres"), { max: 1, onnotice: () => {} });
  try {
    await admin.unsafe("drop database if exists travel_test with (force)");
    await admin.unsafe("create database travel_test");
  } finally {
    await admin.end();
  }
  await migrate(TEST_DATABASE_URL, { local: true, quiet: true });
  process.env.TEST_DATABASE_URL = TEST_DATABASE_URL;
}
