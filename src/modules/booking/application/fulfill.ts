import "server-only";
import { providerById } from "@/modules/flights/infrastructure/registry";
import { withSystem } from "@/shared/db";
import { genderOf } from "../domain/travellers";
import { findOffer, listPassengers } from "./repository";

/**
 * Émission du billet auprès du fournisseur, une fois le paiement confirmé par le prestataire.
 * Idempotente : n'agit que sur une réservation « Payée » sans commande ; le verrou (skip locked)
 * empêche deux émissions simultanées. Si le fournisseur refuse (prix modifié, vol complet),
 * la réservation passe « À vérifier » pour remboursement : jamais de prélèvement complémentaire (R-PRIX-4).
 */
export async function fulfillBooking(bookingId: string): Promise<"confirmed" | "needs_review" | "skipped"> {
  return withSystem({ type: "system", reason: "Émission du billet" }, async (tx) => {
    const [booking] = await tx<
      { id: string; reference: string; status: string; offerId: string | null; providerAmountCents: number | null; email: string | null; phone: string | null; orderId: string | null }[]
    >`
      select id, reference, status, offer_id as "offerId", provider_amount_cents as "providerAmountCents",
             customer_email as email, customer_phone as phone, provider_order_id as "orderId"
        from public.bookings where id = ${bookingId} for update skip locked`;
    if (!booking || booking.status !== "paid" || booking.orderId || !booking.offerId || booking.providerAmountCents === null) return "skipped";
    const offer = await findOffer(tx, booking.offerId);
    if (!offer) return "skipped";
    const passengers = await listPassengers(tx, booking.id);

    let result;
    try {
      result = await providerById(offer.provider).createOrder({
        providerOfferId: offer.providerOfferId,
        providerAmountCents: booking.providerAmountCents,
        providerMeta: offer.providerMeta.amount && offer.providerMeta.currency ? { amount: offer.providerMeta.amount, currency: offer.providerMeta.currency } : undefined,
        passengers: passengers.map((p, i) => ({
          providerPassengerId: offer.providerPassengers[i]!.id,
          type: p.type,
          title: p.title,
          gender: genderOf(p.title === "mrs" ? "ms" : p.title),
          givenName: p.givenName,
          familyName: p.familyName,
          bornOn: p.bornOn,
          email: booking.email ?? "",
          phone: booking.phone ?? "",
        })),
      });
    } catch (error) {
      result = { status: "failed" as const, reason: error instanceof Error ? error.message : "Fournisseur injoignable" };
    }

    if (result.status === "confirmed") {
      await tx`
        update public.bookings set status = 'confirmed', provider_order_id = ${result.providerOrderId},
               provider_booking_reference = ${result.bookingReference}
         where id = ${booking.id}`;
      return "confirmed";
    }
    const reason = result.priceChanged
      ? "Le fournisseur a modifié son prix après le paiement : remboursement intégral à effectuer (R-PRIX-4)"
      : `Émission du billet refusée par le fournisseur : ${result.reason}`;
    await tx`select app.set_actor('system', null, ${reason})`;
    await tx`update public.bookings set status = 'needs_review', review_reason = ${reason} where id = ${booking.id}`;
    return "needs_review";
  });
}
