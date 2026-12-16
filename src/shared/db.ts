import "server-only";
import postgres from "postgres";
import { serverEnv } from "./env";

/**
 * Accès à PostgreSQL (Supabase en ligne, PostgreSQL local en test).
 *
 * Deux façons d'ouvrir une transaction :
 *  - withSystem : traitements de confiance du serveur (webhooks, parcours invité, facturation),
 *    exécutés avec le rôle propriétaire ; l'acteur est déclaré pour l'historique.
 *  - withUser : lectures et écritures au nom d'un utilisateur connecté, sous le rôle `authenticated` :
 *    la RLS s'applique exactement comme pour un appel direct à Supabase.
 */
export type Sql = postgres.Sql;
export type Tx = postgres.TransactionSql;

const globalForDb = globalThis as unknown as { __sql?: Sql };

export function db(): Sql {
  if (!globalForDb.__sql) {
    globalForDb.__sql = postgres(serverEnv().DATABASE_URL, {
      max: process.env.NODE_ENV === "production" ? 3 : 5,
      idle_timeout: 20,
      prepare: false, // compatible avec le pooler de Supabase en mode transaction
      onnotice: () => {},
      transform: { undefined: null },
    });
  }
  return globalForDb.__sql;
}

export type Actor =
  | { type: "system"; reason?: string }
  | { type: "provider"; reason?: string }
  | { type: "guest"; reason?: string }
  | { type: "user"; id: string; reason?: string };

export async function withSystem<T>(actor: Actor, fn: (tx: Tx) => Promise<T>, sql: Sql = db()): Promise<T> {
  return sql.begin(async (tx) => {
    await tx`select app.set_actor(${actor.type}, ${actor.type === "user" ? actor.id : null}::uuid, ${actor.reason ?? null})`;
    return fn(tx);
  }) as Promise<T>;
}

export type SessionUser = { id: string; email?: string | null };

export async function withUser<T>(user: SessionUser, fn: (tx: Tx) => Promise<T>, sql: Sql = db()): Promise<T> {
  return sql.begin(async (tx) => {
    const claims = JSON.stringify({ sub: user.id, role: "authenticated", email: user.email ?? undefined });
    await tx`select set_config('request.jwt.claims', ${claims}, true)`;
    await tx`set local role authenticated`;
    return fn(tx);
  }) as Promise<T>;
}
