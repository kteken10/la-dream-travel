import { existsSync } from "node:fs";
import path from "node:path";

/** Charge .env.local (s'il existe) dans process.env, sans écraser les variables déjà définies. */
export function loadLocalEnv() {
  const file = path.resolve(import.meta.dirname, "..", "..", ".env.local");
  if (existsSync(file)) process.loadEnvFile(file);
}
