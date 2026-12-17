import "server-only";
import type postgres from "postgres";
import { db, withSystem, type Actor, type Sql } from "@/shared/db";
import { isStripeConfigured } from "@/shared/env";
import { AppError } from "@/shared/errors";
import type { PaymentEvent, PaymentEventResult, PaymentGateway } from "../domain/gateway";
import { createSimulatorGateway } from "../infrastructure/simulator-gateway";
import { createStripeGateway } from "../infrastructure/stripe-gateway";

/** Stripe dès qu'une clé de test et un secret de webhook sont configurés ; sinon le simulateur. */
export function paymentGateway(): PaymentGateway {
  return isStripeConfigured() ? createStripeGateway() : createSimulatorGateway();
}

type Attempt = {
  payment_id: string;
  attempt: number;
  idempotency_key: string;
  amount_cents: number;
  reused: boolean;
  checkout_url: string | null;
  superseded_session_id: string | null;
};

const attemptErrors: Record<string, string> = {
  not_payable: "Cette réservation ne peut plus être payée.",
  incomplete: "Renseignez d'abord les voyageurs.",
  processing: "Un paiement est déjà en cours de traitement par la banque. Patientez quelques instants.",
  in_progress: "Le paiement est en cours de préparation. Patientez quelques secondes puis réessayez.",
};

function asAttemptError(error: unknown): never {
  const hint = (error as postgres.PostgresError | undefined)?.hint;
  if (hint && attemptErrors[hint]) throw new AppError("conflict", attemptErrors[hint], { cause: error });
  throw error;
}

export type StartPaymentInput = {
  bookingId: string;
  reference: string;
  customerEmail: string | null;
  description: string;
  successUrl: string;
  cancelUrl: string;
  actor: Actor;
};

/**
 * Ouvre (ou réutilise) la session de paiement d'une réservation. Le montant vient de la base
 * (`begin_payment_attempt`), jamais de l'appelant : un montant non accepté ne peut pas être prélevé.
 */
export async function startPayment(input: StartPaymentInput, gateway: PaymentGateway = paymentGateway(), sql: Sql = db()) {
  const attempt = await withSystem(
    input.actor,
    async (tx) => (await tx<Attempt[]>`select * from app.begin_payment_attempt(${input.bookingId}, ${gateway.id})`)[0]!,
    sql,
  ).catch(asAttemptError);

  if (attempt.reused && attempt.checkout_url) return { url: attempt.checkout_url, gateway: gateway.id };
  if (attempt.superseded_session_id) {
    await gateway.expireCheckout(attempt.superseded_session_id).catch((e) => console.warn("[paiement] session remplacée non expirée", e));
  }

  try {
    const session = await gateway.createCheckout({
      bookingId: input.bookingId,
      reference: input.reference,
      amountCents: attempt.amount_cents,
      currency: "EUR",
      description: input.description,
      customerEmail: input.customerEmail,
      idempotencyKey: `checkout:${attempt.idempotency_key}`,
      successUrl: input.successUrl,
      cancelUrl: input.cancelUrl,
    });
    await withSystem(
      input.actor,
      (tx) => tx`
        update public.payments set status = 'open', checkout_session_id = ${session.sessionId},
               checkout_url = ${session.url}, expires_at = ${session.expiresAt}
         where id = ${attempt.payment_id} and status = 'creating'`,
      sql,
    );
    return { url: session.url, gateway: gateway.id };
  } catch (error) {
    await withSystem(
      { type: "system", reason: "Création de la session refusée par le prestataire" },
      (tx) => tx`update public.payments set status = 'canceled', failure_reason = ${String((error as Error).message).slice(0, 300)}
                  where id = ${attempt.payment_id} and status = 'creating'`,
      sql,
    );
    throw new AppError("payment_unavailable", "Le service de paiement ne répond pas. Aucun montant n'a été débité : réessayez dans un instant.", { cause: error });
  }
}

/** Applique une notification dans UNE transaction SQL (docs/03-reservations-et-paiements.md). */
export async function applyPaymentEvent(event: PaymentEvent, sql: Sql = db()): Promise<PaymentEventResult> {
  const [row] = await sql<
    { outcome: PaymentEventResult["outcome"]; detail: string; booking_id: string | null; booking_reference: string | null; booking_status: string | null; duplicate: boolean }[]
  >`
    select * from app.apply_payment_event(
      ${event.provider}, ${event.eventId}, ${event.type}, ${sql.json(JSON.parse(JSON.stringify(event.payload ?? {})))},
      ${event.bookingId}::uuid, ${event.bookingReference}, ${event.sessionId}, ${event.paymentIntentId},
      ${event.amountCents}, ${event.currency}, ${event.failureReason})`;
  return {
    outcome: row!.outcome,
    detail: row!.detail,
    bookingId: row!.booking_id,
    bookingReference: row!.booking_reference,
    bookingStatus: row!.booking_status,
    duplicate: row!.duplicate,
  };
}

/** Faut-il émettre le billet après cette notification ? Seulement au premier passage à « Payée ». */
export const shouldFulfill = (r: PaymentEventResult) => r.outcome === "processed" && !r.duplicate && r.bookingStatus === "paid" && r.bookingId !== null;
