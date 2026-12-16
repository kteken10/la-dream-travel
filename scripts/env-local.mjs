#!/usr/bin/env node
/**
 * Génère .env.local à partir des variables Windows TRAVEL_* (enregistrées par scripts/set-secrets.ps1).
 * N'affiche jamais une valeur : seulement le nom des variables renseignées ou manquantes.
 * Sans projet Supabase configuré, l'application utilise le PostgreSQL local.
 *   node scripts/env-local.mjs
 */
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const target = path.join(root, ".env.local");
const names = [
  "TRAVEL_SUPABASE_URL",
  "TRAVEL_SUPABASE_PUBLISHABLE_KEY",
  "TRAVEL_SUPABASE_SECRET_KEY",
  "TRAVEL_SUPABASE_DB_URL",
  "TRAVEL_STRIPE_SECRET_KEY",
  "TRAVEL_DUFFEL_ACCESS_TOKEN",
];

/** Lit les variables utilisateur de Windows (registre), à jour même si ce terminal est ancien. */
function readUserVars() {
  const values = {};
  if (process.platform === "win32") {
    const script = `$o=@{}; foreach($n in @(${names.map((n) => `'${n}'`).join(",")})){ $o[$n]=[Environment]::GetEnvironmentVariable($n,'User') }; $o | ConvertTo-Json -Compress`;
    const out = execFileSync("powershell", ["-NoProfile", "-Command", script], { encoding: "utf8" });
    Object.assign(values, JSON.parse(out));
  }
  for (const n of names) if (process.env[n]) values[n] = process.env[n];
  return values;
}

function readExisting() {
  if (!existsSync(target)) return {};
  const map = {};
  for (const line of readFileSync(target, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line);
    if (m) map[m[1]] = m[2];
  }
  return map;
}

/** Secret du webhook pour `stripe listen` en local : demandé à la Stripe CLI, jamais affiché. */
function stripeListenSecret(apiKey) {
  if (!apiKey) return undefined;
  const res = spawnSync("stripe", ["listen", "--print-secret"], {
    encoding: "utf8",
    env: { ...process.env, STRIPE_API_KEY: apiKey },
    shell: process.platform === "win32",
  });
  const secret = (res.stdout ?? "").trim();
  return secret.startsWith("whsec_") ? secret : undefined;
}

const v = readUserVars();
const existing = readExisting();
const env = {
  DATABASE_URL: v.TRAVEL_SUPABASE_DB_URL || "postgres://postgres@127.0.0.1:54329/travel_dev",
  NEXT_PUBLIC_SUPABASE_URL: v.TRAVEL_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: v.TRAVEL_SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_SECRET_KEY: v.TRAVEL_SUPABASE_SECRET_KEY,
  STRIPE_SECRET_KEY: v.TRAVEL_STRIPE_SECRET_KEY,
  STRIPE_WEBHOOK_SECRET: stripeListenSecret(v.TRAVEL_STRIPE_SECRET_KEY) ?? existing.STRIPE_WEBHOOK_SECRET,
  DUFFEL_ACCESS_TOKEN: v.TRAVEL_DUFFEL_ACCESS_TOKEN,
  APP_URL: existing.APP_URL || "http://localhost:3000",
  GUEST_ACCESS_SECRET: existing.GUEST_ACCESS_SECRET || randomBytes(32).toString("base64url"),
};

const lines = ["# Généré par scripts/env-local.mjs : ne pas versionner.", ""];
for (const [key, value] of Object.entries(env)) if (value) lines.push(`${key}=${value}`);
writeFileSync(target, lines.join("\n") + "\n", { encoding: "utf8" });

console.log(".env.local mis à jour :");
for (const [key, value] of Object.entries(env)) console.log(`  ${value ? "✓" : "–"} ${key}${value ? "" : " (non renseignée)"}`);
if (!v.TRAVEL_SUPABASE_DB_URL) console.log("  → base : PostgreSQL local (npm run db:local start).");
