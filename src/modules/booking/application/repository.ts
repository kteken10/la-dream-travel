import type { Itinerary, PassengerType, ProviderId, SearchQuery } from "@/modules/flights/domain/types";
import type { Sql, Tx } from "@/shared/db";
import type { BookingStatus } from "../domain/status";

/** Ce que la réservation garde de l'offre choisie : l'affichage ne dépend plus de la recherche. */
export type OfferSnapshot = {
  itinerary: Itinerary;
  query: SearchQuery;
  passengerTypes: PassengerType[];
  isDemo: boolean;
  /** Prix affiché dans les résultats, avant toute vérification. */
  offeredTotalCents: number;
};

export type BookingRecord = {
  id: string;
  reference: string;
  channel: "b2c" | "b2b" | "agency";
  status: BookingStatus;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  description: string | null;
  amountCents: number;
  providerAmountCents: number | null;
  marginCents: number | null;
  offerId: string | null;
  offerSnapshot: OfferSnapshot | null;
  priceAcceptedAt: Date | null;
  provider: ProviderId | null;
  providerBookingReference: string | null;
  reviewReason: string | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type PassengerRecord = {
  position: number;
  type: PassengerType;
  title: "mr" | "ms" | "mrs";
  givenName: string;
  familyName: string;
  bornOn: string;
};

const columns = (sql: Sql | Tx) => sql`
  id, reference, channel, status,
  customer_name as "customerName", customer_email as "customerEmail", customer_phone as "customerPhone",
  description, amount_cents as "amountCents", provider_amount_cents as "providerAmountCents",
  margin_cents as "marginCents", offer_id as "offerId", offer_snapshot as "offerSnapshot",
  price_accepted_at as "priceAcceptedAt", provider, provider_booking_reference as "providerBookingReference",
  review_reason as "reviewReason", expires_at as "expiresAt", created_at as "createdAt", updated_at as "updatedAt"`;

export async function findBooking(sql: Sql | Tx, by: { id: string } | { reference: string }, opts: { forUpdate?: boolean } = {}) {
  const where = "id" in by ? sql`id = ${by.id}` : sql`reference = ${by.reference}`;
  const [row] = await sql<BookingRecord[]>`
    select ${columns(sql)} from public.bookings where ${where} ${opts.forUpdate ? sql`for update` : sql``}`;
  return row ?? null;
}

export async function listPassengers(sql: Sql | Tx, bookingId: string): Promise<PassengerRecord[]> {
  return sql<PassengerRecord[]>`
    select position, type, title, given_name as "givenName", family_name as "familyName", to_char(born_on, 'YYYY-MM-DD') as "bornOn"
      from public.passengers where booking_id = ${bookingId} order by position`;
}

export type StoredOffer = {
  id: string;
  provider: ProviderId;
  providerOfferId: string;
  itinerary: Itinerary;
  providerPassengers: { id: string; type: PassengerType }[];
  providerMeta: { amount?: string; currency?: string };
  providerAmountCents: number;
  marginCents: number;
  totalCents: number;
  expiresAt: Date;
  query: SearchQuery;
};

export async function findOffer(sql: Sql | Tx, offerId: string): Promise<StoredOffer | null> {
  const [row] = await sql<StoredOffer[]>`
    select o.id, o.provider, o.provider_offer_id as "providerOfferId", o.itinerary,
           o.provider_passengers as "providerPassengers", o.provider_meta as "providerMeta",
           o.provider_amount_cents as "providerAmountCents", o.margin_cents as "marginCents",
           o.total_cents as "totalCents", o.expires_at as "expiresAt", s.query
      from public.flight_offers o join public.flight_searches s on s.id = o.search_id
     where o.id = ${offerId}`;
  return row ?? null;
}

/** Journal des opérations : évènements qui ne sont pas des changements de statut (prix accepté…). */
export async function logBookingEvent(
  tx: Tx,
  booking: Pick<BookingRecord, "id" | "reference">,
  action: string,
  data: Record<string, unknown>,
  severity: "info" | "warning" = "info",
) {
  await tx`
    insert into public.audit_logs (actor_type, actor_id, action, entity_type, entity_id, entity_label, severity, data)
    values (app.actor_type(), app.actor_id(), ${action}, 'booking', ${booking.id}, ${booking.reference}, ${severity}, ${tx.json(data as never)})`;
}
