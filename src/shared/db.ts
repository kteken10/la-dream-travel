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

/**
 * Délai d'inactivité, en secondes, au-delà duquel une connexion n'est plus réutilisée.
 *
 * Sur Vercel, l'instance est gelée entre deux requêtes : les minuteurs de postgres.js s'arrêtent, et le pooler
 * ou le réseau peut fermer une connexion inactive sans que le client le sache. Au réveil, réutiliser cette
 * connexion bloquerait la requête (guide Supabase « CONNECT_TIMEOUT or hanging queries in Serverless Functions »).
 * `idle_timeout` ne suffit donc pas : après une pause plus longue, mesurée à l'horloge, db() ouvre un nouveau pool.
 */
const IDLE_SECONDS = 20;

const globalForDb = globalThis as unknown as { __sql?: Sql; __sqlUsedAt?: number };

function connect(): Sql {
  return postgres(serverEnv().DATABASE_URL, {
    max: 5,
    idle_timeout: IDLE_SECONDS,
    connect_timeout: 10,
    // Pooler de Supabase en mode transaction (port 6543) : pas de requêtes préparées, et une seule requête à la fois
    // par connexion, car Supavisor peut ne jamais répondre à des requêtes envoyées à la suite (doc. postgres.js, « Supavisor »).
    prepare: false,
    max_pipeline: 1,
    // Filet de sécurité : une requête sans réponse (connexion morte, pooler muet) échoue au lieu de bloquer la page,
    // et la connexion est remplacée. Le temps d'un appel externe entre deux requêtes d'une transaction n'est pas compté.
    query_timeout: 15,
    onnotice: () => {},
    transform: { undefined: null },
  });
}

function touch() {
  globalForDb.__sqlUsedAt = Date.now();
}

export function db(): Sql {
  const current = globalForDb.__sql;
  if (current && Date.now() - (globalForDb.__sqlUsedAt ?? 0) > IDLE_SECONDS * 1000) {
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
