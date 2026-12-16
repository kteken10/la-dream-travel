#!/usr/bin/env node
// Instance PostgreSQL 17 locale pour les tests d'intégration et le développement hors ligne.
//   node scripts/local-db.mjs start | stop | status | reset
// Binaires : PG_BIN si défini, sinon le paquet npm embedded-postgres (aucune installation requise),
// sinon le PATH. Alternative : `docker compose up -d` (docker-compose.yml), même port.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";

const root = path.resolve(import.meta.dirname, "..");
const dataDir = path.join(root, ".tmp", "pgdata");
const logFile = path.join(root, ".tmp", "postgres.log");
const port = process.env.LOCAL_PG_PORT ?? "54329";
const databases = ["travel_dev", "travel_test"];

function resolveBin(name) {
  const exe = process.platform === "win32" ? `${name}.exe` : name;
  const platformPkg = `${process.platform === "win32" ? "windows" : process.platform}-${process.arch}`;
  const candidates = [
    process.env.PG_BIN,
    path.join(root, "node_modules", "@embedded-postgres", platformPkg, "native", "bin"),
  ].filter(Boolean);
  for (const dir of candidates) {
    const full = path.join(dir, exe);
    if (existsSync(full)) return full;
  }
  return exe;
}

function run(name, args, { detached = false } = {}) {
  // Au démarrage du serveur, ses sorties vont dans le journal (-l) : ne pas lui transmettre nos tubes,
  // sinon spawnSync attend la fin de postgres (comportement de Windows).
  const res = spawnSync(resolveBin(name), args, { encoding: "utf8", stdio: detached ? "ignore" : "pipe" });
  if (res.error) {
    console.error(`Impossible d'exécuter ${name} : ${res.error.message}`);
    console.error("Lancez `npm install`, définissez PG_BIN, ou utilisez `docker compose up -d`.");
    process.exit(1);
  }
  return res;
}

function isRunning() {
  if (!existsSync(path.join(dataDir, "PG_VERSION"))) return false;
  return run("pg_ctl", ["status", "-D", dataDir]).status === 0;
}

async function ensureDatabases() {
  const sql = postgres(`postgres://postgres@127.0.0.1:${port}/postgres`, { max: 1, onnotice: () => {} });
  try {
    for (const db of databases) {
      const rows = await sql`select 1 from pg_database where datname = ${db}`;
      if (rows.length === 0) await sql.unsafe(`create database ${db}`);
    }
  } finally {
    await sql.end();
  }
}

async function start() {
  mkdirSync(path.dirname(dataDir), { recursive: true });
  if (!existsSync(path.join(dataDir, "PG_VERSION"))) {
    const init = run("initdb", ["-D", dataDir, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--no-locale"]);
    if (init.status !== 0) {
      console.error(init.stderr);
      process.exit(1);
    }
  }
  if (!isRunning()) {
    const res = run("pg_ctl", ["start", "-w", "-D", dataDir, "-l", logFile, "-o", `-p ${port} -c timezone=UTC -c max_connections=60`], { detached: true });
    if (res.status !== 0) {
      console.error(`Échec du démarrage : voir ${logFile}`);
      process.exit(1);
    }
  }
  await ensureDatabases();
  console.log(`PostgreSQL local prêt sur le port ${port} (bases : ${databases.join(", ")}).`);
}

function stop() {
  if (isRunning()) run("pg_ctl", ["stop", "-w", "-D", dataDir, "-m", "fast"]);
  console.log("PostgreSQL local arrêté.");
}

const cmd = process.argv[2] ?? "status";
if (cmd === "start") await start();
else if (cmd === "stop") stop();
else if (cmd === "reset") {
  stop();
  rmSync(dataDir, { recursive: true, force: true });
  await start();
} else if (cmd === "status") {
  console.log(isRunning() ? `En marche (port ${port}).` : "Arrêté.");
} else {
  console.error("Usage : node scripts/local-db.mjs start | stop | status | reset");
  process.exit(1);
}
