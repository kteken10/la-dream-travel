import "server-only";
import { getMarginSettings, providerById } from "@/modules/flights/infrastructure/registry";
import { withSystem, type Sql, type Tx } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { computeMargin } from "@/shared/money";
import { genderOf, travellersSchema, type TravellersInput } from "../domain/travellers";
import {
  findBooking,
  findOffer,
  listPassengers,
  logBookingEvent,
  type BookingRecord,
  type OfferSnapshot,
  type StoredOffer,
} from "./repository";

/** Un brouillon abandonné expire au bout de 2 heures (R-RES-1). */
export const DRAFT_TTL_HOURS = 2;

/** Statuts où le client peut encore payer, donc où le prix peut encore être revérifié et accepté. */
export const PAYABLE_STATUSES = ["draft", "pending_payment", "payment_failed"] as const;
export const isPayable = (status: string) => (PAYABLE_STATUSES as readonly string[]).includes(status);

const guest = (reason?: string) => ({ type: "guest" as const, reason });

/** Étape 1 → 2 : crée le brouillon à partir de l'offre ENREGISTRÉE (le prix ne vient jamais du navigateur, R-PRIX-2). */
export async function startBooking(
  offerId: string,
  opts: { reuseFrom?: string[] } = {},
): Promise<{ id: string; reference: string; reused: boolean }> {
  return withSystem(guest("Offre choisie"), async (tx) => {
    const offer = await findOffer(tx, offerId);
    if (!offer) throw new AppError("not_found", "Cette offre n'existe plus. Relancez la recherche.");
    if (offer.expiresAt.getTime() < Date.now()) {
      throw new AppError("offer_expired", "Cette offre a expiré. Relancez la recherche pour obtenir les tarifs du moment.");
    }
    const snapshot: OfferSnapshot = {
      itinerary: offer.itinerary,
      query: offer.query,
      passengerTypes: offer.providerPassengers.map((p) => p.type),
      isDemo: offer.provider === "demo",
      offeredTotalCents: offer.totalCents,
    };
    const [row] = await tx<{ id: string; reference: string }[]>`
      insert into public.bookings (channel, status, amount_cents, provider_amount_cents, margin_cents,
                                   offer_id, offer_snapshot, provider, expires_at)
      values ('b2c', 'draft', ${offer.totalCents}, ${offer.providerAmountCents}, ${offer.marginCents},
              ${offer.id}, ${tx.json(snapshot as never)}, ${offer.provider}, now() + make_interval(hours => ${DRAFT_TTL_HOURS}))
      returning id, reference`;
    const reused = opts.reuseFrom?.length ? await reuseTravellers(tx, row!.id, opts.reuseFrom, offer) : false;
    return { ...row!, reused };
  });
}

/**
 * Données conservées d'une réservation à l'autre : quand le client abandonne un vol (prix modifié, vol complet)
 * et en choisit un autre pour le même groupe, voyageurs et contact sont repris dans le nouveau brouillon.
 */
async function reuseTravellers(tx: Tx, bookingId: string, candidates: string[], offer: StoredOffer): Promise<boolean> {
  const [previous] = await tx<{ id: string; customerName: string; customerEmail: string; customerPhone: string }[]>`
    select b.id, b.customer_name as "customerName", b.customer_email as "customerEmail", b.customer_phone as "customerPhone"
      from public.bookings b
     where b.id = any(${candidates}::uuid[]) and b.id <> ${bookingId}
       and b.status in ('draft', 'cancelled', 'expired') and b.customer_email is not null
     order by b.created_at desc limit 1`;
  if (!previous) return false;
  const passengers = await listPassengers(tx, previous.id);
  const types = offer.providerPassengers.map((p) => p.type);
  if (passengers.length !== types.length || passengers.some((p, i) => p.type !== types[i])) return false;
  await tx`
    insert into public.passengers ${tx(
      passengers.map((p, i) => ({
        booking_id: bookingId,
        position: i + 1,
        type: p.type,
        title: p.title,
        given_name: p.givenName,
        family_name: p.familyName,
        born_on: p.bornOn,
        gender: genderOf(p.title === "mrs" ? "ms" : p.title),
        provider_passenger_id: offer.providerPassengers[i]?.id ?? null,
      })),
    )}`;
  await tx`
    update public.bookings set customer_name = ${previous.customerName}, customer_email = ${previous.customerEmail},
           customer_phone = ${previous.customerPhone}
     where id = ${bookingId}`;
  return true;
}

/** Charge une réservation et ses voyageurs ; les brouillons échus passent « Expirée » au passage. */
export async function loadBooking(sql: Sql, reference: string) {
  await sql`select app.expire_stale_drafts()`;
  const booking = await findBooking(sql, { reference });
  if (!booking) return null;
  return { booking, passengers: await listPassengers(sql, booking.id) };
}

function travelDates(snapshot: OfferSnapshot) {
  const slices = snapshot.itinerary.slices;
  return { departure: slices[0]!.departingAt.slice(0, 10), last: slices[slices.length - 1]!.arrivingAt.slice(0, 10) };
}

export type FieldErrors = Record<string, string>;

/** Étape 2 : enregistre voyageurs et contact. Retourne les erreurs par champ, ou null si tout est valide. */
export async function saveTravellers(bookingId: string, input: TravellersInput): Promise<FieldErrors | null> {
  return withSystem(guest("Voyageurs saisis"), async (tx) => {
    const booking = await findBooking(tx, { id: bookingId }, { forUpdate: true });
    if (!booking?.offerSnapshot) throw new AppError("not_found", "Réservation introuvable.");
    if (booking.status !== "draft") throw new AppError("conflict", "Cette réservation ne peut plus être modifiée.");

    const { departure, last } = travelDates(booking.offerSnapshot);
    const parsed = travellersSchema(booking.offerSnapshot.passengerTypes, departure, last).safeParse(input);
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) errors[issue.path.map(String).join(".")] ??= issue.message;
      return errors;
    }
    const { passengers, contact } = parsed.data;
    const offer = booking.offerId ? await findOffer(tx, booking.offerId) : null;

    await tx`delete from public.passengers where booking_id = ${booking.id}`;
    await tx`
      insert into public.passengers ${tx(
        passengers.map((p, i) => ({
          booking_id: booking.id,
          position: i + 1,
          type: p.type,
          title: p.title,
          given_name: p.givenName,
          family_name: p.familyName,
          born_on: p.bornOn,
          gender: genderOf(p.title),
          provider_passenger_id: offer?.providerPassengers[i]?.id ?? null,
        })),
      )}`;
    const lead = passengers.find((p) => p.type === "adult") ?? passengers[0]!;
    await tx`
      update public.bookings
         set customer_name = ${`${lead.givenName} ${lead.familyName}`}, customer_email = ${contact.email},
             customer_phone = ${contact.phone},
             expires_at = greatest(expires_at, now() + make_interval(hours => ${DRAFT_TTL_HOURS}))
       where id = ${booking.id}`;
    return null;
  });
}

export type PriceCheck =
  | { status: "unchanged"; totalCents: number }
  | { status: "decreased"; fromCents: number; toCents: number }
  | { status: "increased"; fromCents: number; toCents: number }
  | { status: "unavailable"; message: string }
  | { status: "expired" }
  | { status: "error"; message: string };

type Quote = { providerAmountCents: number; marginCents: number; totalCents: number };

/**
 * Interroge le fournisseur sur le prix actuel de l'offre (R-PRIX-3).
 * Tant que le fournisseur ne change pas son prix, la marge de la recherche est conservée :
 * un réglage de marge modifié entre-temps ne fait jamais varier le prix d'un client en cours de parcours.
 */
async function quote(booking: BookingRecord): Promise<{ quote: Quote } | { check: PriceCheck }> {
  const offer = booking.offerId ? await withSystem(guest(), (tx) => findOffer(tx, booking.offerId!)) : null;
  if (!offer || booking.providerAmountCents === null || booking.marginCents === null) {
    return { check: { status: "unavailable", message: "L'offre d'origine n'est plus disponible." } };
  }
  if (offer.expiresAt.getTime() < Date.now()) return { check: { status: "expired" } };
  try {
    const provider = providerById(offer.provider);
    const result = await provider.reprice({ providerOfferId: offer.providerOfferId, providerAmountCents: booking.providerAmountCents });
    if (result.status === "unavailable") return { check: { status: "unavailable", message: result.reason } };
    const unchanged = result.providerAmountCents === booking.providerAmountCents;
    const marginCents = unchanged
      ? booking.marginCents
      : computeMargin(result.providerAmountCents, offer.providerPassengers.length, await getMarginSettings());
    return { quote: { providerAmountCents: result.providerAmountCents, marginCents, totalCents: result.providerAmountCents + marginCents } };
  } catch (error) {
    console.warn(`[prix ${booking.reference}] vérification impossible`, error instanceof Error ? error.message : error);
    return { check: { status: "error", message: "Le fournisseur ne répond pas pour le moment. Réessayez dans un instant." } };
  }
}

/** Applique un nouveau prix au brouillon, seulement s'il n'a pas changé entre-temps (verrou + contrôle). */
async function applyQuote(booking: BookingRecord, q: Quote, action: string, reason: string, acceptedByClient: boolean) {
  await withSystem(guest(reason), async (tx) => {
    const locked = await findBooking(tx, { id: booking.id }, { forUpdate: true });
    if (!locked || !isPayable(locked.status) || locked.amountCents !== booking.amountCents) {
      throw new AppError("conflict", "La réservation a été modifiée entre-temps. Rechargez la page.");
    }
    await tx`
      update public.bookings
         set amount_cents = ${q.totalCents}, provider_amount_cents = ${q.providerAmountCents}, margin_cents = ${q.marginCents},
             price_accepted_at = case when ${acceptedByClient} then now() else price_accepted_at end
       where id = ${booking.id}`;
    await logBookingEvent(tx, booking, action, {
      from_cents: booking.amountCents,
      to_cents: q.totalCents,
      provider_amount_cents: q.providerAmountCents,
      margin_cents: q.marginCents,
    });
  });
}

/**
 * Étape 3 : vérifie le prix. Une baisse est appliquée d'office (au bénéfice du client) ;
 * une hausse n'est JAMAIS appliquée sans l'accord explicite du client (acceptPrice).
 */
export async function checkPrice(booking: BookingRecord): Promise<PriceCheck> {
  const r = await quote(booking);
  if ("check" in r) return r.check;
  const { totalCents } = r.quote;
  if (totalCents === booking.amountCents) return { status: "unchanged", totalCents };
  if (totalCents < booking.amountCents) {
    await applyQuote(booking, r.quote, "booking.price_decreased", "Baisse de prix appliquée", false);
    return { status: "decreased", fromCents: booking.amountCents, toCents: totalCents };
  }
  return { status: "increased", fromCents: booking.amountCents, toCents: totalCents };
}

/**
 * Le client accepte le nouveau prix qu'il a VU (seenTotalCents). Le prix est revérifié :
 * s'il a encore bougé, rien n'est appliqué et le nouvel écart lui est présenté.
 */
export async function acceptPrice(booking: BookingRecord, seenTotalCents: number): Promise<PriceCheck> {
  if (!isPayable(booking.status)) throw new AppError("conflict", "Cette réservation ne peut plus être modifiée.");
  const r = await quote(booking);
  if ("check" in r) return r.check;
  if (r.quote.totalCents !== seenTotalCents) {
    return r.quote.totalCents === booking.amountCents
      ? { status: "unchanged", totalCents: booking.amountCents }
      : { status: "increased", fromCents: booking.amountCents, toCents: r.quote.totalCents };
  }
  if (r.quote.totalCents !== booking.amountCents) {
    await applyQuote(booking, r.quote, "booking.price_accepted", "Nouveau prix accepté par le client", true);
  }
  return { status: "unchanged", totalCents: r.quote.totalCents };
}

/** Le client abandonne son brouillon (par exemple après un changement de prix qu'il refuse). */
export async function cancelDraft(bookingId: string, reason: string) {
  await withSystem(guest(reason), async (tx) => {
    const booking = await findBooking(tx, { id: bookingId }, { forUpdate: true });
    if (!booking) throw new AppError("not_found", "Réservation introuvable.");
    if (booking.status !== "draft") throw new AppError("conflict", "Cette réservation ne peut plus être abandonnée.");
    await tx`update public.bookings set status = 'cancelled' where id = ${bookingId}`;
  });
}

/** « Retrouver ma réservation » : la paire référence + email doit correspondre, sinon rien n'est révélé. */
export async function lookupBooking(sql: Sql, reference: string, email: string): Promise<string | null> {
  const [row] = await sql<{ id: string }[]>`
    select id from public.bookings
     where reference = ${reference.trim().toUpperCase()} and lower(customer_email) = ${email.trim().toLowerCase()}`;
  return row?.id ?? null;
}
