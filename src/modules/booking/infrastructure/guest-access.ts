import "server-only";
import { cookies } from "next/headers";
import { serverEnv } from "@/shared/env";
import { decodeGuestToken, encodeGuestToken, GUEST_TOKEN_TTL_MS, withBooking } from "./guest-token";

const COOKIE = "ldt_guest";

/** Réservations que ce navigateur peut ouvrir sans compte (cookie signé, httpOnly, 24 h). */
export async function guestBookingIds(): Promise<string[]> {
  const jar = await cookies();
  return decodeGuestToken(jar.get(COOKIE)?.value, serverEnv().GUEST_ACCESS_SECRET);
}

/** À appeler uniquement depuis une action serveur (création du brouillon, « Retrouver ma réservation »). */
export async function grantGuestAccess(bookingId: string): Promise<void> {
  const jar = await cookies();
  const secret = serverEnv().GUEST_ACCESS_SECRET;
  const ids = withBooking(decodeGuestToken(jar.get(COOKIE)?.value, secret), bookingId);
  jar.set(COOKIE, encodeGuestToken(ids, secret), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: GUEST_TOKEN_TTL_MS / 1000,
  });
}
