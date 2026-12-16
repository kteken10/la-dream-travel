"use server";

import { refresh } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import {
  acceptPrice,
  cancelDraft,
  checkPrice,
  isPayable,
  grantGuestAccess,
  guestBookingIds,
  isOfferId,
  requireGuestBooking,
  saveTravellers,
  startBooking,
  type PriceCheck,
} from "@/modules/booking";
import type { TravellersInput } from "@/modules/booking/domain/travellers";
import { cityName } from "@/modules/flights/domain/airports";
import { startPayment } from "@/modules/payments";
import { searchQueryToParams } from "@/modules/search/domain/query";
import { serverEnv } from "@/shared/env";
import { formatDayFull, pluralize } from "@/shared/format";
import { AppError, ok, toActionError, type ActionResult } from "@/shared/errors";

/**
 * Actions du parcours invité. Chacune revérifie l'accès (cookie signé) : une action serveur
 * est un point d'entrée public, au même titre qu'une route d'API.
 */

/** Étape 1 : crée le brouillon, autorise ce navigateur, passe aux voyageurs. */
export async function startBookingAction(offerId: string): Promise<ActionResult<never>> {
  let target: string;
  try {
    if (!isOfferId(offerId)) throw new AppError("validation", "Offre invalide.");
    const booking = await startBooking(offerId, { reuseFrom: await guestBookingIds() });
    await grantGuestAccess(booking.id);
    target = `/reservation/${booking.reference}/voyageurs${booking.reused ? "?repris=1" : ""}`;
  } catch (error) {
    return toActionError(error);
  }
  redirect(target);
}

/** Étape 2 : enregistre les voyageurs ; renvoie les erreurs par champ, sinon passe à la vérification. */
export async function saveTravellersAction(
  reference: string,
  input: TravellersInput,
): Promise<ActionResult<{ fieldErrors: Record<string, string> }>> {
  try {
    const { booking } = await requireGuestBooking(reference);
    const fieldErrors = await saveTravellers(booking.id, input);
    if (fieldErrors) return ok({ fieldErrors });
  } catch (error) {
    unstable_rethrow(error);
    return toActionError(error);
  }
  redirect(`/reservation/${reference}/verification`);
}

/**
 * Étape 3 : le client accepte le nouveau prix qu'il a vu. `refresh()` renvoie la page recalculée
 * dans la même réponse : le récapitulatif et le bouton « Payer » changent ensemble, jamais l'un sans l'autre.
 */
export async function acceptPriceAction(reference: string, seenTotalCents: number): Promise<ActionResult<PriceCheck>> {
  try {
    if (!Number.isSafeInteger(seenTotalCents) || seenTotalCents <= 0) throw new AppError("validation", "Montant invalide.");
    const { booking } = await requireGuestBooking(reference);
    const result = await acceptPrice(booking, seenTotalCents);
    refresh();
    return ok(result);
  } catch (error) {
    unstable_rethrow(error);
    return toActionError(error);
  }
}

/** Abandon du brouillon ; retour aux résultats de la même recherche si demandé. */
export async function cancelBookingAction(reference: string, then: "search" | "home"): Promise<ActionResult<never>> {
  let target = "/";
  try {
    const { booking } = await requireGuestBooking(reference);
    await cancelDraft(booking.id, "Réservation abandonnée par le client");
    if (then === "search" && booking.offerSnapshot) target = `/vols?${searchQueryToParams(booking.offerSnapshot.query)}`;
  } catch (error) {
    unstable_rethrow(error);
    return toActionError(error);
  }
  redirect(target);
}

/**
 * Étape 3 → 4 : dernier contrôle du prix (R-PRIX-3), puis ouverture du paiement pour le montant
 * que le client a VU sur son écran. Si le prix a bougé, rien n'est ouvert : l'écart lui est présenté.
 */
export async function payAction(reference: string, seenTotalCents: number): Promise<ActionResult<{ priceCheck: PriceCheck }>> {
  let url: string;
  try {
    const { booking, passengers } = await requireGuestBooking(reference);
    if (passengers.length === 0) throw new AppError("validation", "Renseignez d'abord les voyageurs.");
    if (!isPayable(booking.status) || !booking.offerSnapshot) throw new AppError("conflict", "Cette réservation ne peut plus être payée.");

    const check = await checkPrice(booking);
    if (check.status !== "unchanged" && check.status !== "decreased") return ok({ priceCheck: check });
    const current = check.status === "decreased" ? check.toCents : booking.amountCents;
    if (current !== seenTotalCents) {
      return ok({ priceCheck: current > seenTotalCents ? { status: "increased", fromCents: seenTotalCents, toCents: current } : { status: "decreased", fromCents: seenTotalCents, toCents: current } });
    }

    const { query } = booking.offerSnapshot;
    const appUrl = serverEnv().APP_URL;
    ({ url } = await startPayment({
      bookingId: booking.id,
      reference: booking.reference,
      customerEmail: booking.customerEmail,
      description: `${cityName(query.origin)} → ${cityName(query.destination)}, ${formatDayFull(query.departureDate)}, ${pluralize(passengers.length, "voyageur")}`,
      successUrl: `${appUrl}/reservation/${booking.reference}/confirmation`,
      cancelUrl: `${appUrl}/reservation/${booking.reference}/verification?paiement=annule`,
      actor: { type: "guest", reason: "Paiement lancé par le client" },
    }));
  } catch (error) {
    unstable_rethrow(error);
    return toActionError(error);
  }
  redirect(url);
}
