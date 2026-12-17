import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { can, type OrgRole, type Permission, type PlatformRole } from "@/modules/access/permissions";
import { db, type Sql } from "@/shared/db";
import { AppError } from "@/shared/errors";

/**
 * Sessions des comptes (agence, entreprises). Jeton aléatoire de 256 bits dans un cookie httpOnly ;
 * la base n'en garde que l'empreinte SHA-256 : une fuite de la table ne permet pas d'ouvrir une session.
 */
const SESSION_HOURS = 12;
const isProd = process.env.NODE_ENV === "production";
// Préfixe __Host- en production : cookie lié à l'origine exacte, en HTTPS, sur tout le site.
export const SESSION_COOKIE = isProd ? "__Host-ldt_session" : "ldt_session";

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  platformRole: PlatformRole | null;
  orgRole: OrgRole | null;
  org: { id: string; name: string; slug: string; approvalLimitCents: number | null } | null;
};

const digest = (token: string) => createHash("sha256").update(token).digest();

type UserRow = {
  id: string;
  email: string;
  fullName: string;
  platformRole: PlatformRole | null;
  orgId: string | null;
  orgName: string | null;
  orgSlug: string | null;
  orgRole: OrgRole | null;
  approvalLimitCents: number | null;
};

const toUser = (r: UserRow): CurrentUser => ({
  id: r.id,
  email: r.email,
  fullName: r.fullName,
  platformRole: r.platformRole,
  orgRole: r.orgRole,
  org: r.orgId ? { id: r.orgId, name: r.orgName!, slug: r.orgSlug!, approvalLimitCents: r.approvalLimitCents } : null,
});

/** Vérifie le mot de passe et ouvre une session. Renvoie null si le couple est faux. */
export async function signIn(email: string, password: string, userAgent: string | null): Promise<CurrentUser | null> {
  const sql = db();
  const [row] = await sql<{ id: string | null }[]>`select app.verify_password(${email}, ${password}) as id`;
  if (!row?.id) return null;

  const token = randomBytes(32).toString("base64url");
  await sql.begin(async (tx) => {
    await tx`delete from app.sessions where user_id = ${row.id} and expires_at < now()`;
    await tx`
      insert into app.sessions (token_hash, user_id, expires_at, user_agent)
      values (${digest(token)}, ${row.id}, now() + make_interval(hours => ${SESSION_HOURS}), ${userAgent?.slice(0, 300) ?? null})`;
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
  return loadUser(row.id);
}

export async function signOut(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await db()`delete from app.sessions where token_hash = ${digest(token)}`;
  store.delete(SESSION_COOKIE);
}

const selectUser = (sql: Sql) => sql`
  select p.id, p.email, p.full_name as "fullName", p.platform_role as "platformRole",
         m.org_id as "orgId", o.name as "orgName", o.slug as "orgSlug", m.role as "orgRole",
         m.approval_limit_cents as "approvalLimitCents"
    from public.profiles p
    left join public.memberships m on m.user_id = p.id and m.active
    left join public.organizations o on o.id = m.org_id`;

async function loadUser(id: string): Promise<CurrentUser | null> {
  const sql = db();
  const [row] = await sql<UserRow[]>`${selectUser(sql)} where p.id = ${id}`;
  return row ? toUser(row) : null;
}

/** Utilisateur connecté, lu une seule fois par requête. */
export const currentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const sql = db();
  const [row] = await sql<UserRow[]>`
    ${selectUser(sql)}
    join app.sessions s on s.user_id = p.id
   where s.token_hash = ${digest(token)} and s.expires_at > now()`;
  return row ? toUser(row) : null;
});

/** Pages : redirige vers la connexion si personne n'est connecté. */
export async function requireUser(nextPath: string): Promise<CurrentUser> {
  const user = await currentUser();
  if (!user) redirect(`/connexion?suite=${encodeURIComponent(nextPath)}`);
  return user;
}

/**
 * Pages du back-office : redirige vers la connexion sans session ; renvoie null si le compte
 * n'a pas la permission (la page affiche alors un refus explicite).
 */
export async function requirePermission(permission: Permission, nextPath: string): Promise<CurrentUser | null> {
  const user = await requireUser(nextPath);
  return can(user, permission) ? user : null;
}

/** Actions serveur : refuse (erreur affichable) si la permission manque. */
export async function authorize(permission: Permission): Promise<CurrentUser> {
  const user = await currentUser();
  if (!user) throw new AppError("unauthenticated", "Votre session a expiré. Reconnectez-vous.");
  if (!can(user, permission)) throw new AppError("forbidden", "Votre rôle ne permet pas cette action.");
  return user;
}
