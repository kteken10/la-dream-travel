import type postgres from "postgres";
import { AppError } from "./errors";

/**
 * Les fonctions SQL refusent une règle métier avec un `hint` stable et un message déjà rédigé pour l'agent
 * (montants compris). Ce message est repris tel quel ; toute autre erreur remonte sans être maquillée.
 */
export function asBusinessError(error: unknown, hints: readonly string[]): never {
  const e = error as postgres.PostgresError | undefined;
  if (e?.hint && hints.includes(e.hint)) throw new AppError("conflict", e.message, { cause: error, details: { rule: e.hint } });
  if (e?.code === "P0002") throw new AppError("not_found", e.message, { cause: error });
  throw error;
}
