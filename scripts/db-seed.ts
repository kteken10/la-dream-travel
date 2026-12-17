/**
 * Données de démonstration. Idempotent : peut être relancé sans créer de doublons.
 *   npm run db:seed              # base de DATABASE_URL
 *   npm run db:seed -- --local   # PostgreSQL local
 */
import path from "node:path";
import postgres from "postgres";
import { DEMO_PASSWORD, demoAccounts, type DemoAccount } from "../src/content/demo-accounts";
import { loadLocalEnv } from "./lib/env";
import { seedCompanies } from "./lib/seed-companies";

/** Réservations fournies par l'énoncé de l'exercice 2. */
const testBookings = [
  { reference: "RES-001", customer: "Client A", amountCents: 45_000 },
  { reference: "RES-002", customer: "Client B", amountCents: 78_000 },
  { reference: "RES-003", customer: "Client C", amountCents: 32_000 },
];

type Tx = postgres.TransactionSql;

/** Crée le compte s'il n'existe pas. Sur Supabase, remplit aussi les colonnes attendues par Supabase Auth. */
async function upsertAccount(tx: Tx, account: DemoAccount, supabase: boolean) {
  const hash = tx`extensions.crypt(${DEMO_PASSWORD}, extensions.gen_salt('bf', 10))`;
  if (supabase) {
    await tx`
      insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                              raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                              confirmation_token, recovery_token, email_change_token_new, email_change)
      values (${account.id}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', ${account.email}, ${hash}, now(),
              '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '')
      on conflict (id) do nothing`;
  } else {
    await tx`insert into auth.users (id, email, encrypted_password) values (${account.id}, ${account.email}, ${hash}) on conflict (id) do nothing`;
  }
  const inserted = await tx`
    insert into public.profiles (id, email, full_name, platform_role)
    values (${account.id}, ${account.email}, ${account.fullName}, ${account.platformRole})
    on conflict (id) do nothing
    returning id`;
  return inserted.length > 0;
}

export async function seed(databaseUrl: string, opts: { quiet?: boolean } = {}) {
  const sql = postgres(databaseUrl, { max: 1, onnotice: () => {}, prepare: false });
  const log = (msg: string) => opts.quiet || console.log(msg);
  try {
    await sql.begin(async (tx) => {
      await tx`select app.set_actor('system', null, 'Données initiales du test')`;
      const [{ supabase }] = await tx<{ supabase: boolean }[]>`
        select exists (select 1 from information_schema.columns
                        where table_schema = 'auth' and table_name = 'users' and column_name = 'aud') as supabase`;
      for (const account of demoAccounts) {
        log(`  compte ${account.email} ${(await upsertAccount(tx, account, supabase)) ? "créé" : "déjà présent"}`);
      }
      for (const b of testBookings) {
        const inserted = await tx`
          insert into public.bookings (reference, channel, customer_name, description, status, amount_cents)
          values (${b.reference}, 'agency', ${b.customer}, 'Réservation fournie par l''énoncé du test', 'pending_payment', ${b.amountCents})
          on conflict (reference) do nothing
          returning reference`;
        log(inserted.length ? `  réservation ${b.reference} créée` : `  réservation ${b.reference} déjà présente`);
      }
    });
    await seedCompanies(sql, log);
  } finally {
    await sql.end();
  }
}

async function main() {
  loadLocalEnv();
  const local = process.argv.includes("--local");
  const url = local
    ? process.env.LOCAL_DATABASE_URL ?? "postgres://postgres@127.0.0.1:54329/travel_dev"
    : process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL manquante (lancez `npm run env:local`, ou utilisez --local).");
    process.exit(1);
  }
  await seed(url);
  console.log("Données de démonstration à jour.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main().catch((err) => {
    console.error("Échec du chargement des données :", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
