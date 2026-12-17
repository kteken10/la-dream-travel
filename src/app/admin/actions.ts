"use server";

import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { authorize } from "@/modules/auth";
import { findBooking, isPayable } from "@/modules/booking";
import { cityName } from "@/modules/flights/domain/airports";
import { isLabScenario, runLabScenario, startPayment, type LabRun } from "@/modules/payments";
import { db, withSystem } from "@/shared/db";
import { serverEnv } from "@/shared/env";
import { AppError, ok, toActionError, type ActionResult } from "@/shared/errors";
import { formatDayFull } from "@/shared/format";
import { formatMoney } from "@/shared/money";

/**
 * Crée (ou retrouve) le lien de paiement d'une réservation, à envoyer au client.
 * Le montant vient de la réservation, jamais de l'écran ; la tentative est historisée au nom de l'agent.
 */
export async function createPaymentLinkAction(reference: string): Promise<ActionResult<{ url: string }>> {
  try {
    const user = await authorize("payments.create_link");
    const booking = await findBooking(db(), { reference });
    if (!booking) throw new AppError("not_found", "Réservation introuvable.");
    if (!isPayable(booking.status)) throw new AppError("conflict", "Cette réservation n'attend pas de paiement.");

    const snapshot = booking.offerSnapshot;
    const appUrl = serverEnv().APP_URL;
    const ret = `${appUrl}/paiement/retour?ref=${encodeURIComponent(booking.reference)}`;
    const { url } = await startPayment({
      bookingId: booking.id,
      reference: booking.reference,
      customerEmail: booking.customerEmail,
      description: snapshot
        ? `${cityName(snapshot.query.origin)} → ${cityName(snapshot.query.destination)}, ${formatDayFull(snapshot.query.departureDate)}`
        : `Réservation ${booking.reference}`,
      // {CHECKOUT_SESSION_ID} est remplacé par Stripe : la page de retour vérifie que la session appartient à la réservation.
      successUrl: `${ret}&session={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${ret}&annule=1`,
      actor: { type: "user", id: user.id, reason: "Lien de paiement créé par l'agence" },
    });
    refresh();
    return ok({ url: url.startsWith("/") ? `${appUrl}${url}` : url });
  } catch (error) {
    unstable_rethrow(error);
    return toActionError(error);
  }
}

/** Laboratoire : lance un scénario de paiement et renvoie ce qui s'est passé, vérifié en base. */
export async function runLabScenarioAction(key: string): Promise<ActionResult<LabRun>> {
  try {
    const user = await authorize("payments.lab");
    if (!isLabScenario(key)) throw new AppError("validation", "Scénario inconnu.");
    return ok(await runLabScenario(key, { type: "user", id: user.id }));
  } catch (error) {
    unstable_rethrow(error);
    return toActionError(error);
  }
}

export type PricingState = { error?: string; saved?: boolean };

/** « 5 », « 5,5 », « 5.25 » → nombre ; null si la saisie n'est pas un nombre positif à deux décimales au plus. */
function parseDecimal(raw: FormDataEntryValue | null): number | null {
  const value = String(raw ?? "").trim().replace(/\s/g, "").replace(",", ".");
  return /^\d{1,6}(\.\d{1,2})?$/.test(value) ? Number(value) : null;
}

/** Marge commerciale (R-PRIX-1) : réservée à l'administrateur plateforme, historisée avec l'avant et l'après. */
export async function updatePricingAction(_prev: PricingState, form: FormData): Promise<PricingState> {
  try {
    const user = await authorize("pricing.update");
    const percent = parseDecimal(form.get("percent"));
    const fixed = parseDecimal(form.get("fixed"));
    if (percent === null || percent > 50) return { error: "Pourcentage invalide : entre 0 et 50, deux décimales au plus." };
    if (fixed === null || fixed > 1000) return { error: "Montant fixe invalide : entre 0 et 1 000 €, deux décimales au plus." };
    const marginBp = Math.round(percent * 100);
    const fixedCents = Math.round(fixed * 100);

    await withSystem({ type: "user", id: user.id, reason: "Marge modifiée" }, async (tx) => {
      const [before] = await tx<{ marginBp: number; fixedCents: number }[]>`
        select margin_bp as "marginBp", margin_fixed_per_pax_cents as "fixedCents" from public.pricing_settings where id = 1 for update`;
      await tx`
        update public.pricing_settings
           set margin_bp = ${marginBp}, margin_fixed_per_pax_cents = ${fixedCents}, updated_by = ${user.id}, updated_at = now()
         where id = 1`;
      const describe = (bp: number, cents: number) => `${(bp / 100).toLocaleString("fr-FR")} % + ${formatMoney(cents)} par voyageur`;
      await tx`
        insert into public.audit_logs (actor_type, actor_id, action, entity_type, severity, data)
        values ('user', ${user.id}, 'pricing.updated', 'pricing_settings', 'info',
                ${tx.json({
                  reason: `${describe(before!.marginBp, before!.fixedCents)} → ${describe(marginBp, fixedCents)}`,
                  from_bp: before!.marginBp,
                  to_bp: marginBp,
                  from_fixed_cents: before!.fixedCents,
                  to_fixed_cents: fixedCents,
                })})`;
    });
    refresh();
    return { saved: true };
  } catch (error) {
    unstable_rethrow(error);
    const result = toActionError(error);
    return { error: result.ok ? undefined : result.error.message };
  }
}
