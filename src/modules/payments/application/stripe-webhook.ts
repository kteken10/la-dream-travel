import "server-only";
import type Stripe from "stripe";
import { db, type Sql } from "@/shared/db";
import { asUuid, type PaymentEventResult } from "../domain/gateway";
import { fromStripeEvent, refundOutcome } from "../infrastructure/stripe-gateway";
import { applyPaymentEvent, shouldFulfill } from "./payments";
import { applyRefundOutcome } from "./refunds";

export type WebhookResponse = { status: number; body: Record<string, unknown> };

/**
 * Traitement d'une notification Stripe, séparé de la route pour être testé sans serveur :
 *  1. signature vérifiée sur le corps BRUT (sinon 400, rien n'est enregistré) ;
 *  2. application en une transaction (doublon, orphelin, écart… : 200, pour que Stripe n'insiste pas) ;
 *  3. erreur de traitement : 500, Stripe renverra la notification et rien n'a été appliqué à moitié.
 */
export async function handleStripeWebhook(
  rawBody: string,
  signature: string | null,
  deps: { stripe: Stripe; webhookSecret: string; sql?: Sql; onPaid?: (bookingId: string) => void },
): Promise<WebhookResponse> {
  let event: Stripe.Event;
  try {
    event = deps.stripe.webhooks.constructEvent(rawBody, signature ?? "", deps.webhookSecret);
  } catch {
    return { status: 400, body: { error: "Signature invalide" } };
  }
  let result: PaymentEventResult;
  try {
    result = await applyPaymentEvent(fromStripeEvent(event), deps.sql ?? db());
  } catch (error) {
    console.error(`[webhook ${event.id}] traitement impossible`, error);
    return { status: 500, body: { error: "Traitement impossible, la notification sera renvoyée" } };
  }
  if (shouldFulfill(result)) deps.onPaid?.(result.bookingId!);

  // Remboursement conclu plus tard par Stripe (demande restée « en cours ») : appliqué une seule fois.
  if (!result.duplicate && (event.type === "refund.updated" || event.type === "refund.failed")) {
    const refund = event.data.object as Stripe.Refund;
    const refundId = asUuid(refund.metadata?.refund_id);
    const outcome = refundOutcome(refund);
    if (refundId && outcome.status !== "pending") {
      try {
        await applyRefundOutcome(refundId, outcome, { type: "provider", reason: `Stripe · ${event.type}` }, deps.sql ?? db());
      } catch (error) {
        console.error(`[webhook ${event.id}] remboursement non appliqué`, error);
        return { status: 500, body: { error: "Traitement impossible, la notification sera renvoyée" } };
      }
    }
  }
  return { status: 200, body: { received: true, outcome: result.outcome, duplicate: result.duplicate } };
}
