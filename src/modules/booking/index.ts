import "server-only";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/shared/db";
import { loadBooking } from "./application/guest-booking";
import { guestBookingIds } from "./infrastructure/guest-access";

export {
  acceptPrice,
  cancelDraft,
  checkPrice,
  isPayable,
  lookupBooking,
  saveTravellers,
  startBooking,
  type PriceCheck,
} from "./application/guest-booking";
export { findBooking, findOffer, type BookingRecord, type OfferSnapshot, type PassengerRecord, type StoredOffer } from "./application/repository";
export { fulfillBooking } from "./application/fulfill";
export { grantGuestAccess, guestBookingIds } from "./infrastructure/guest-access";

const REFERENCE = /^RES-\d{3,}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isOfferId = (value: string) => UUID.test(value);

/** Échéance dépassée à l'instant de la requête (pages rendues à la demande, jamais pré-calculées). */
export const isPast = (date: Date, now: number = Date.now()) => date.getTime() < now;

/**
 * Réservation ouverte par un voyageur invité : la référence seule ne suffit pas,
 * le cookie signé doit l'autoriser. Sinon, direction « Retrouver ma réservation ».
 */
export async function requireGuestBooking(reference: string) {
  await io(); // l'accès dépend du cookie et de l'heure : jamais pré-rendu
  const ref = decodeURIComponent(reference).toUpperCase();
  const allowed = REFERENCE.test(ref) ? await guestBookingIds() : [];
  const loaded = allowed.length ? await loadBooking(db(), ref) : null;
  if (!loaded || !allowed.includes(loaded.booking.id)) redirect(`/ma-reservation?ref=${encodeURIComponent(ref)}`);
  return loaded;
}
