import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/shared/db";
import { AppError } from "@/shared/errors";
import type { PaymentEvent, PaymentEventResult } from "../domain/gateway";
import { applyPaymentEvent } from "./payments";

const SESSION = /^sim_cs_[0-9a-f-]{36}$/;

export type SimulatedSession = {
  paymentId: string;
  status: string;
  amountCents: number;
  bookingId: string;
  reference: string;
  channel: "b2c" | "b2b" | "agency";
  customerEmail: string | null;
};

export async function findSimulatedSession(sessionId: string): Promise<SimulatedSession | null> {
  if (!SESSION.test(sessionId)) return null;
  const [row] = await db()<SimulatedSession[]>`
    select p.id as "paymentId", p.status, p.amount_cents as "amountCents", b.id as "bookingId", b.reference,
           b.channel, b.customer_email as "customerEmail"
      from public.payments p join public.bookings b on b.id = p.booking_id
     where p.checkout_session_id = ${sessionId} and p.provider = 'simulator'`;
  return row ?? null;
}

/**
 * Le simulateur produit les mêmes notifications que Stripe (session terminée puis paiement réussi, ou refus)
 * et les fait appliquer par la même fonction SQL : le reste du système ne fait aucune différence.
 */
export async function simulatePayment(sessionId: string, outcome: "succeeded" | "failed"): Promise<{ session: SimulatedSession; result: PaymentEventResult }> {
  const session = await findSimulatedSession(sessionId);
  if (!session) throw new AppError("not_found", "Session de paiement introuvable.");
  if (session.status !== "open" && session.status !== "failed") throw new AppError("conflict", "Cette session de paiement est close.");

  const base: Omit<PaymentEvent, "eventId" | "type" | "amountCents" | "failureReason"> = {
    provider: "simulator",
    bookingId: session.bookingId,
    bookingReference: session.reference,
    sessionId,
    paymentIntentId: `sim_pi_${session.paymentId.replaceAll("-", "")}`,
    currency: "eur",
    payload: { simulated: true, outcome },
  };
  const event = (type: string, extra: Partial<PaymentEvent> = {}) =>
    applyPaymentEvent({ ...base, eventId: `sim_evt_${randomUUID()}`, type, amountCents: session.amountCents, failureReason: null, ...extra });

  if (outcome === "failed") {
    return { session, result: await event("payment_intent.payment_failed", { failureReason: "Carte refusée : fonds insuffisants (simulation)" }) };
  }
  await event("checkout.session.completed");
  return { session, result: await event("payment_intent.succeeded") };
}
