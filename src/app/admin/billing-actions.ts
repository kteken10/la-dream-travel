"use server";

import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { after } from "next/server";
import { authorize } from "@/modules/auth";
import { fulfillBooking } from "@/modules/booking";
import { correctInvoice, verifyChainsAs, type ChainStatus } from "@/modules/invoicing";
import { acceptReview, refundPayment, retryRefund, type RefundResult } from "@/modules/payments";
import { AppError, ok, toActionError, type ActionResult } from "@/shared/errors";

/**
 * Actions de facturation et de résolution. Chacune vérifie le rôle, puis laisse la base appliquer
 * les règles d'argent (plafonds, motifs, cohérence) dans une transaction : l'écran n'est jamais cru sur parole.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** « 100 », « 100,5 », « 1 250,00 » → centimes ; null si ce n'est pas un montant positif à deux décimales au plus. */
function parseEuros(raw: string): number | null {
  const value = raw.trim().replace(/[\s  ]/g, "").replace("€", "").replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(value)) return null;
  const cents = Math.round(Number(value) * 100);
  return cents > 0 ? cents : null;
}

function requireReason(reason: string): string {
  const r = reason.trim();
  if (r.length < 3) throw new AppError("validation", "Indiquez un motif (3 caractères au moins) : il figure dans l'historique et sur l'avoir.");
  if (r.length > 300) throw new AppError("validation", "Motif trop long (300 caractères au plus).");
  return r;
}

export async function refundPaymentAction(input: { paymentId: string; amount: string; reason: string }): Promise<ActionResult<RefundResult>> {
  try {
    const user = await authorize("payments.refund");
    if (!UUID.test(input.paymentId)) throw new AppError("validation", "Paiement inconnu.");
    const amountCents = parseEuros(input.amount);
    if (amountCents === null) throw new AppError("validation", "Montant invalide : un nombre positif, deux décimales au plus.");
    const result = await refundPayment({ paymentId: input.paymentId, amountCents, reason: requireReason(input.reason), actor: { type: "user", id: user.id } });
    refresh();
    return ok(result);
  } catch (error) {
    unstable_rethrow(error);
    refresh(); // une demande restée « en cours » doit apparaître, avec son bouton de relance
    return toActionError(error);
  }
}

export async function retryRefundAction(refundId: string): Promise<ActionResult<RefundResult>> {
  try {
    const user = await authorize("payments.refund");
    if (!UUID.test(refundId)) throw new AppError("validation", "Remboursement inconnu.");
    const result = await retryRefund(refundId, { type: "user", id: user.id });
    refresh();
    return ok(result);
  } catch (error) {
    unstable_rethrow(error);
    return toActionError(error);
  }
}

export async function acceptReviewAction(input: { bookingId: string; reason: string }): Promise<ActionResult<{ invoiceNumber: string }>> {
  try {
    const user = await authorize("bookings.resolve_review");
    if (!UUID.test(input.bookingId)) throw new AppError("validation", "Réservation inconnue.");
    const result = await acceptReview({ bookingId: input.bookingId, reason: requireReason(input.reason), actor: { type: "user", id: user.id } });
    // Réglée : le billet est émis comme après un paiement normal (sans effet si une commande existe déjà).
    after(() => fulfillBooking(input.bookingId).then(() => undefined, (e) => console.error("[émission]", e)));
    refresh();
    return ok(result);
  } catch (error) {
    unstable_rethrow(error);
    return toActionError(error);
  }
}

export async function correctInvoiceAction(input: { invoiceId: string; name: string; email: string; reason: string }): Promise<ActionResult<{ replacementNumber: string }>> {
  try {
    const user = await authorize("invoices.correct");
    if (!UUID.test(input.invoiceId)) throw new AppError("validation", "Facture inconnue.");
    const name = input.name.trim();
    if (name.length < 1 || name.length > 160) throw new AppError("validation", "Nom de facturation obligatoire (160 caractères au plus).");
    const email = input.email.trim() || null;
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new AppError("validation", "Email de facturation invalide.");
    const result = await correctInvoice({ invoiceId: input.invoiceId, billToName: name, billToEmail: email, reason: requireReason(input.reason), actor: { type: "user", id: user.id } });
    refresh();
    return ok(result);
  } catch (error) {
    unstable_rethrow(error);
    return toActionError(error);
  }
}

export async function verifyChainsAction(): Promise<ActionResult<{ chains: ChainStatus[]; checkedAt: string }>> {
  try {
    const user = await authorize("invoices.verify");
    const chains = await verifyChainsAs({ type: "user", id: user.id });
    refresh();
    return ok({ chains, checkedAt: new Date().toISOString() });
  } catch (error) {
    unstable_rethrow(error);
    return toActionError(error);
  }
}
