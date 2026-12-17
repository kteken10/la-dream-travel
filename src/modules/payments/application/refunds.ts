import "server-only";
import { db, withSystem, type Actor, type Sql, type Tx } from "@/shared/db";
import { asBusinessError } from "@/shared/db-errors";
import { isStripeConfigured } from "@/shared/env";
import { AppError } from "@/shared/errors";
import type { PaymentGateway, RefundOutcome } from "../domain/gateway";
import { createSimulatorGateway } from "../infrastructure/simulator-gateway";
import { createStripeGateway } from "../infrastructure/stripe-gateway";

/**
 * Remboursements (docs/04-facturation.md) :
 *  1. `begin_refund` ouvre la demande dans une transaction qui verrouille le paiement : le montant ne
 *     dépasse jamais ce qui reste remboursable, demandes en cours comprises ;
 *  2. le prestataire est appelé HORS transaction, avec une clé d'idempotence propre à la demande ;
 *  3. `complete_refund` applique sa réponse : paiement, réservation et, si une part facturée n'est plus
 *     encaissée, l'avoir correspondant, dans une seule transaction.
 * Une réponse incertaine (réseau) laisse la demande « en cours » : la relancer ne rembourse jamais deux fois.
 */
export type RefundResult = {
  refundId: string;
  status: "succeeded" | "pending" | "failed";
  bookingStatus: string | null;
  creditNote: string | null;
  failureReason: string | null;
};

type PendingRefund = {
  id: string;
  bookingId: string;
  amountCents: number;
  idempotencyKey: string;
  status: string;
  provider: string;
  paymentIntentId: string;
};

const RULES = ["not_refundable", "reason_required", "over_refund", "over_credit"] as const;

function gatewayForProvider(provider: string): PaymentGateway {
  if (provider === "simulator") return createSimulatorGateway();
  if (provider === "stripe") {
    if (!isStripeConfigured()) {
      throw new AppError("payment_unavailable", "Stripe n'est pas configuré sur cet environnement : ce paiement Stripe ne peut pas y être remboursé.");
    }
    return createStripeGateway();
  }
  throw new AppError("conflict", `Prestataire inconnu : ${provider}`);
}

const selectRefund = (tx: Sql | Tx, id: string) => tx<PendingRefund[]>`
  select r.id, r.booking_id as "bookingId", r.amount_cents as "amountCents", r.idempotency_key as "idempotencyKey",
         r.status, p.provider, p.payment_intent_id as "paymentIntentId"
    from public.refunds r join public.payments p on p.id = r.payment_id
   where r.id = ${id}`;

export async function refundPayment(
  input: { paymentId: string; amountCents: number; reason: string; actor: Extract<Actor, { type: "user" }> },
  deps: { sql?: Sql; gatewayFor?: (provider: string) => PaymentGateway } = {},
): Promise<RefundResult> {
  const sql = deps.sql ?? db();
  const [payment] = await sql<{ provider: string }[]>`select provider from public.payments where id = ${input.paymentId}`;
  if (!payment) throw new AppError("not_found", "Paiement introuvable.");
  const gateway = (deps.gatewayFor ?? gatewayForProvider)(payment.provider); // refusé avant d'ouvrir quoi que ce soit

  const refund = await withSystem(
    { ...input.actor, reason: `Remboursement demandé : ${input.reason}` },
    async (tx) => {
      const [row] = await tx<{ id: string }[]>`select id from app.begin_refund(${input.paymentId}, ${input.amountCents}, ${input.reason})`;
      return (await selectRefund(tx, row!.id))[0]!;
    },
    sql,
  ).catch((e) => asBusinessError(e, RULES));
  return settle(refund, gateway, input.actor, sql);
}

/** Relance une demande restée « en cours » : même clé d'idempotence, donc jamais de second remboursement. */
export async function retryRefund(refundId: string, actor: Extract<Actor, { type: "user" }>, deps: { sql?: Sql; gatewayFor?: (provider: string) => PaymentGateway } = {}) {
  const sql = deps.sql ?? db();
  const [refund] = await selectRefund(sql, refundId);
  if (!refund) throw new AppError("not_found", "Remboursement introuvable.");
  if (refund.status !== "pending") throw new AppError("conflict", "Ce remboursement est déjà conclu.");
  return settle(refund, (deps.gatewayFor ?? gatewayForProvider)(refund.provider), actor, sql);
}

async function settle(refund: PendingRefund, gateway: PaymentGateway, actor: Actor, sql: Sql): Promise<RefundResult> {
  let outcome: RefundOutcome;
  try {
    outcome = await gateway.refund({
      refundId: refund.id,
      bookingId: refund.bookingId,
      paymentIntentId: refund.paymentIntentId,
      amountCents: refund.amountCents,
      idempotencyKey: refund.idempotencyKey,
    });
  } catch (error) {
    throw new AppError(
      "payment_unavailable",
      "Le prestataire n'a pas confirmé le remboursement. La demande reste en cours : relancez-la, elle ne sera jamais exécutée deux fois.",
      { cause: error, details: { refundId: refund.id } },
    );
  }
  return applyRefundOutcome(refund.id, outcome, actor, sql);
}

/** Applique la réponse du prestataire, immédiate ou reçue plus tard par notification. Idempotent. */
export async function applyRefundOutcome(refundId: string, outcome: RefundOutcome, actor: Actor, sql: Sql = db()): Promise<RefundResult> {
  return withSystem(actor, async (tx): Promise<RefundResult> => {
    if (outcome.status === "pending") {
      await tx`update public.refunds set provider_refund_id = ${outcome.providerRefundId}
                where id = ${refundId} and status = 'pending' and provider_refund_id is null`;
      return { refundId, status: "pending", bookingStatus: null, creditNote: null, failureReason: null };
    }
    const [row] = await tx<{ refund_status: RefundResult["status"]; booking_status: string; credit_note: string | null }[]>`
      select * from app.complete_refund(${refundId}, ${outcome.providerRefundId}, ${outcome.status === "succeeded"},
                                        ${outcome.status === "failed" ? outcome.reason : null})`;
    return {
      refundId,
      status: row!.refund_status,
      bookingStatus: row!.booking_status,
      creditNote: row!.credit_note,
      failureReason: outcome.status === "failed" ? outcome.reason : null,
    };
  }, sql).catch((e) => asBusinessError(e, RULES));
}
