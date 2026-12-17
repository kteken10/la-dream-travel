import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Jeton d'accès invité (docs/02-donnees-et-securite.md) : la liste des réservations que ce navigateur peut ouvrir,
 * avec une échéance, signée par HMAC-SHA256. Stocké dans un cookie httpOnly ; rien n'y est secret,
 * mais rien ne peut y être ajouté sans la clé du serveur.
 */
export const GUEST_TOKEN_TTL_MS = 24 * 3600_000;
const GUEST_TOKEN_MAX_BOOKINGS = 5;

type Payload = { b: string[]; exp: number };

const sign = (data: string, secret: string) => createHmac("sha256", secret).update(data).digest("base64url");

export function encodeGuestToken(bookingIds: string[], secret: string, now = Date.now()): string {
  const payload: Payload = { b: bookingIds.slice(-GUEST_TOKEN_MAX_BOOKINGS), exp: now + GUEST_TOKEN_TTL_MS };
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${data}.${sign(data, secret)}`;
}

/** Identifiants autorisés, ou liste vide si le jeton est absent, altéré ou expiré. */
export function decodeGuestToken(token: string | undefined, secret: string, now = Date.now()): string[] {
  if (!token) return [];
  const [data, signature] = token.split(".");
  if (!data || !signature) return [];
  const expected = Buffer.from(sign(data, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return [];
  try {
    const payload = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as Payload;
    if (typeof payload.exp !== "number" || payload.exp < now || !Array.isArray(payload.b)) return [];
    return payload.b.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
}

/** Ajoute une réservation au jeton existant (la plus ancienne sort au-delà de la limite). */
export function withBooking(existing: string[], bookingId: string): string[] {
  return [...existing.filter((id) => id !== bookingId), bookingId].slice(-GUEST_TOKEN_MAX_BOOKINGS);
}
