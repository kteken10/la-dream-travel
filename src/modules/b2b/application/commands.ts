import "server-only";
import type { CurrentUser } from "@/modules/auth";
import { findBooking, findOffer } from "@/modules/booking";
import { cityName } from "@/modules/flights/domain/airports";
import { getMarginSettings, providerById } from "@/modules/flights/infrastructure/registry";
import { startPayment } from "@/modules/payments";
import { db, withSystem, withUser } from "@/shared/db";
import { asBusinessError } from "@/shared/db-errors";
import { serverEnv } from "@/shared/env";
import { AppError } from "@/shared/errors";
import { formatDayFull } from "@/shared/format";
import { computeMargin } from "@/shared/money";
import { validateRequestInput, type RequestInput } from "../domain/requests";

/**
 * Écritures de l'espace entreprise. Chacune appelle une fonction SQL sous la session de l'utilisateur :
 * la base revérifie appartenance, rôle, auteur et plafond (docs/02-donnees-et-securite.md). Le serveur n'ajoute que ce que
 * la base ne peut pas faire seule : interroger le fournisseur sur le prix du moment.
 */
const sessionOf = (user: CurrentUser) => ({ id: user.id, email: user.email });
const RULES = ["invalid", "offer_expired", "single_traveller", "not_pending", "reason_required", "not_price_changed", "not_cancellable", "not_approved", "already_booked", "offer_unavailable"] as const;

export type CreateRequestResult = { ok: true; reference: string } | { ok: false; errors: Record<string, string> };

export async function createTravelRequest(user: CurrentUser, offerId: string, input: RequestInput): Promise<CreateRequestResult> {
  const offer = await withSystem({ type: "user", id: user.id }, (tx) => findOffer(tx, offerId));
  if (!offer) throw new AppError("not_found", "Cette offre n'existe plus. Relancez la recherche.");
  const lastFlight = offer.itinerary.slices.at(-1)?.segments.at(-1)?.departingAt.slice(0, 10) ?? offer.query.departureDate;
  const checked = validateRequestInput(input, offer.query.departureDate, lastFlight);
  if (!checked.ok) return { ok: false, errors: checked.errors };
  const { justification, ...traveler } = checked.data;
  const [row] = await withUser(sessionOf(user), (tx) => tx<{ reference: string }[]>`
    select reference from app.create_travel_request(${offerId}, ${tx.json(traveler)}, ${justification})`)
    .catch((e) => asBusinessError(e, RULES));
  return { ok: true, reference: row!.reference };
}

type Quote = { total: number; provider: number; margin: number } | null;

/** Prix du moment chez le fournisseur (R-B2B-3). null : l'offre n'existe plus chez lui. */
async function currentQuote(offerId: string | null, providerAmountCents: number, marginCents: number): Promise<Quote> {
  if (!offerId) return null;
  const offer = await withSystem({ type: "system", reason: "Prix revérifié avant approbation" }, (tx) => findOffer(tx, offerId));
  if (!offer) return null;
  let result;
  try {
    result = await providerById(offer.provider).reprice({ providerOfferId: offer.providerOfferId, providerAmountCents });
  } catch (error) {
    throw new AppError("provider_unavailable", "Le fournisseur ne répond pas : la demande reste en attente. Réessayez dans un instant.", { cause: error });
  }
  if (result.status === "unavailable") return null;
  // Tant que le fournisseur ne change pas son prix, la marge d'origine est conservée.
  const margin = result.providerAmountCents === providerAmountCents
    ? marginCents
    : computeMargin(result.providerAmountCents, offer.providerPassengers.length, await getMarginSettings());
  return { total: result.providerAmountCents + margin, provider: result.providerAmountCents, margin };
}

async function requestByReference(user: CurrentUser, reference: string) {
  const [row] = await withUser(sessionOf(user), (tx) => tx<{ id: string; offerId: string | null; providerAmountCents: number | null; marginCents: number | null }[]>`
    select id, offer_id as "offerId", provider_amount_cents as "providerAmountCents", margin_cents as "marginCents"
      from public.travel_requests where reference = ${reference}`);
  if (!row) throw new AppError("not_found", "Demande introuvable.");
  return row;
}

export async function decideTravelRequest(user: CurrentUser, reference: string, approve: boolean, comment: string | null) {
  const request = await requestByReference(user, reference);
  const quote = approve && request.providerAmountCents !== null && request.marginCents !== null
    ? await currentQuote(request.offerId, request.providerAmountCents, request.marginCents)
    : null;
  const [row] = await withUser(sessionOf(user), (tx) => tx<{ status: string }[]>`
    select app.decide_travel_request(${request.id}, ${approve}, ${comment}, ${quote?.total ?? null}, ${quote?.provider ?? null}, ${quote?.margin ?? null}) as status`)
    .catch((e) => asBusinessError(e, RULES));
  return row!.status as "approved" | "rejected" | "price_changed" | "expired";
}

export async function acceptRequestPrice(user: CurrentUser, reference: string) {
  const request = await requestByReference(user, reference);
  await withUser(sessionOf(user), (tx) => tx`select app.accept_travel_request_price(${request.id})`).catch((e) => asBusinessError(e, RULES));
}

export async function cancelTravelRequest(user: CurrentUser, reference: string) {
  const request = await requestByReference(user, reference);
  await withUser(sessionOf(user), (tx) => tx`select app.cancel_travel_request(${request.id})`).catch((e) => asBusinessError(e, RULES));
}

/** Paiement par l'entreprise : la réservation est créée au prix approuvé, puis le paiement est ouvert. */
export async function payTravelRequest(user: CurrentUser, reference: string): Promise<{ url: string }> {
  const request = await requestByReference(user, reference);
  const [row] = await withUser(sessionOf(user), (tx) => tx<{ id: string }[]>`select app.book_travel_request(${request.id}) as id`)
    .catch((e) => asBusinessError(e, RULES));
  const booking = await findBooking(db(), { id: row!.id });
  if (!booking) throw new AppError("not_found", "Réservation introuvable.");
  const snapshot = booking.offerSnapshot;
  const back = `${serverEnv().APP_URL}/entreprise/paiement/${booking.reference}`;
  const { url } = await startPayment({
    bookingId: booking.id,
    reference: booking.reference,
    customerEmail: user.email,
    description: snapshot
      ? `${cityName(snapshot.query.origin)} → ${cityName(snapshot.query.destination)}, ${formatDayFull(snapshot.query.departureDate)} · ${reference}`
      : `Demande ${reference}`,
    successUrl: `${back}?session={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${back}?annule=1`,
    actor: { type: "user", id: user.id, reason: `Paiement de la demande ${reference} par l'entreprise` },
  });
  return { url };
}

export async function updateMember(user: CurrentUser, membershipId: string, change: { role: string; approvalLimitCents: number | null; active: boolean }) {
  await withUser(sessionOf(user), (tx) => tx`
    select app.update_membership(${membershipId}, ${change.role}, ${change.approvalLimitCents}, ${change.active})`)
    .catch((e) => asBusinessError(e, RULES));
}
