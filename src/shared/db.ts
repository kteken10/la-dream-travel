import "server-only";
import postgres from "postgres";
import { serverEnv } from "./env";

/**
 * Deux façons d'ouvrir une transaction :
 *  - withSystem : traitements de confiance du serveur (webhooks, parcours invité, facturation), rôle propriétaire ;
 *  - withUser : au nom d'un utilisateur connecté, sous le rôle `authenticated`, donc soumis à la RLS.
 */
export type Sql = postgres.Sql;
export type Tx = postgres.TransactionSql;

/**
 * Sur Vercel, l'instance est gelée entre deux requêtes et le pooler peut fermer une connexion inactive sans que
 * le client le sache. Après 20 s d'inactivité, db() ouvre donc un nouveau pool. La durée se mesure avec
 * performance.now() : Next.js refuse Date.now() pendant le prérendu d'une page.
 */
const IDLE_SECONDS = 20;

const globalForDb = globalThis as unknown as { __sql?: Sql; __sqlUsedAt?: number };

function connect(): Sql {
  return postgres(serverEnv().DATABASE_URL, {
    max: 5,
    idle_timeout: IDLE_SECONDS,
    connect_timeout: 10,
    // Pooler Supabase en mode transaction : pas de requêtes préparées, une requête à la fois par connexion.
    prepare: false,
    max_pipeline: 1,
    // Une requête sans réponse échoue au lieu de bloquer la page.
    query_timeout: 15,
    onnotice: () => {},
    transform: { undefined: null },
  });
}

function touch() {
  globalForDb.__sqlUsedAt = performance.now();
}

export function db(): Sql {
  const current = globalForDb.__sql;
  if (current && performance.now() - (globalForDb.__sqlUsedAt ?? 0) > IDLE_SECONDS * 1000) {
    // L'ancien pool termine ses transactions en cours, puis se ferme ; les nouvelles requêtes vont au nouveau.
    globalForDb.__sql = undefined;
    current.end({ timeout: 30 }).catch(() => {});
  }
  globalForDb.__sql ??= connect();
  touch();
  return globalForDb.__sql;
}

export type Actor =
  | { type: "system"; reason?: string }
  | { type: "provider"; reason?: string }
  | { type: "guest"; reason?: string }
  | { type: "user"; id: string; reason?: string };

export async function withSystem<T>(actor: Actor, fn: (tx: Tx) => Promise<T>, sql: Sql = db()): Promise<T> {
  return (sql.begin(async (tx) => {
    await tx`select app.set_actor(${actor.type}, ${actor.type === "user" ? actor.id : null}::uuid, ${actor.reason ?? null})`;
    return fn(tx);
  }) as Promise<T>).finally(touch);
}

export type SessionUser = { id: string; email?: string | null };

export async function withUser<T>(user: SessionUser, fn: (tx: Tx) => Promise<T>, sql: Sql = db()): Promise<T> {
  return (sql.begin(async (tx) => {
    const claims = JSON.stringify({ sub: user.id, role: "authenticated", email: user.email ?? undefined });
    await tx`select set_config('request.jwt.claims', ${claims}, true)`;
    await tx`set local role authenticated`;
    return fn(tx);
  }) as Promise<T>).finally(touch);
}
