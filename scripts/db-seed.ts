/**
 * Données de démonstration. Idempotent : peut être relancé sans créer de doublons.
 *   npm run db:seed              # base de DATABASE_URL
 *   npm run db:seed -- --local   # PostgreSQL local
 */
import path from "node:path";
import postgres from "postgres";
import { loadLocalEnv } from "./lib/env";

/** Réservations fournies par l'énoncé de l'exercice 2. */
const testBookings = [
  { reference: "RES-001", customer: "Client A", amountCents: 45_000 },
  { reference: "RES-002", customer: "Client B", amountCents: 78_000 },
  { reference: "RES-003", customer: "Client C", amountCents: 32_000 },
];

export async function seed(databaseUrl: string, opts: { quiet?: boolean } = {}) {
  const sql = postgres(databaseUrl, { max: 1, onnotice: () => {}, prepare: false });
  const log = (msg: string) => opts.quiet || console.log(msg);
  try {
    await sql.begin(async (tx) => {
      await tx`select app.set_actor('system', null, 'Données initiales du test')`;
      for (const b of testBookings) {
        const inserted = await tx`
          insert into public.bookings (reference, channel, customer_name, description, status, amount_cents)
          values (${b.reference}, 'agency', ${b.customer}, 'Réservation fournie par l''énoncé du test', 'pending_payment', ${b.amountCents})
          on conflict (reference) do nothing
          returning reference`;
        log(inserted.length ? `  réservation ${b.reference} créée` : `  réservation ${b.reference} déjà présente`);
      }
    });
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
