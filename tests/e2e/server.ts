/**
 * Serveur des tests de bout en bout, lancé par Playwright (playwright.config.ts > webServer) :
 *  1. démarre PostgreSQL local et recrée la base travel_e2e (migrations + données de démonstration) ;
 *  2. construit l'application (sauf E2E_SKIP_BUILD=1 avec un build existant) ;
 *  3. lance `next start` avec le simulateur de paiement et les vols de démonstration.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { migrate } from "../../scripts/db-migrate";
import { seed } from "../../scripts/db-seed";
import { E2E_BASE_URL, E2E_DATABASE_URL, E2E_PORT } from "./env";

const root = path.resolve(import.meta.dirname, "../..");
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");

async function prepareDatabase() {
  const started = spawnSync(process.execPath, [path.join(root, "scripts", "local-db.mjs"), "start"], { stdio: "ignore" });
  if (started.status !== 0) throw new Error("PostgreSQL local n'a pas démarré (npm run db:local start).");
  const name = new URL(E2E_DATABASE_URL).pathname.slice(1);
  if (name !== "travel_e2e") throw new Error(`Refus de recréer la base « ${name} » : seule travel_e2e est autorisée.`);
  const admin = postgres(E2E_DATABASE_URL.replace(/\/[^/]+$/, "/postgres"), { max: 1, onnotice: () => {} });
  try {
    await admin.unsafe(`drop database if exists ${name} with (force)`);
    await admin.unsafe(`create database ${name}`);
  } finally {
    await admin.end();
  }
  await migrate(E2E_DATABASE_URL, { local: true, quiet: true });
  await seed(E2E_DATABASE_URL, { quiet: true });
}

const env: NodeJS.ProcessEnv = {
  ...process.env,
  DATABASE_URL: E2E_DATABASE_URL,
  APP_URL: E2E_BASE_URL,
  GUEST_ACCESS_SECRET: "e2e-guest-access-secret-0123456789abcdef",
  SHOW_DEMO_ACCOUNTS: "true",
  FORCE_DEMO_PROVIDERS: "true",
  NEXT_TELEMETRY_DISABLED: "1",
};

await prepareDatabase();
if (!(process.env.E2E_SKIP_BUILD === "1" && existsSync(path.join(root, ".next", "BUILD_ID")))) {
  const build = spawnSync(process.execPath, [nextBin, "build"], { cwd: root, env, stdio: ["ignore", "ignore", "inherit"] });
  if (build.status !== 0) throw new Error("Le build de l'application a échoué (npm run build pour le détail).");
}
const server = spawn(process.execPath, [nextBin, "start", "-p", String(E2E_PORT)], { cwd: root, env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));
