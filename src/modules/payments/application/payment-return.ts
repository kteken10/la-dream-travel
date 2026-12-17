import "server-only";
import type { BookingStatus } from "@/modules/booking/domain/status";
import { db } from "@/shared/db";

export type PaymentReturn = {
  reference: string;
  bookingStatus: BookingStatus;
  amountCents: number;
  paymentStatus: string;
  failureReason: string | null;
  /** Lien pour reprendre le paiement, tant que la session est utilisable. */
  resumeUrl: string | null;
};

const SESSION_ID = /^(cs_test_[A-Za-z0-9]{10,200}|sim_cs_[0-9a-f-]{36})$/;

/**
 * Page de retour d'un lien de paiement : le client n'a pas de compte, la page ne connaît que la référence
 * et l'identifiant de session renvoyé par Stripe. Les deux doivent correspondre, sinon rien n'est affiché.
 * Seuls la référence, le montant et le statut sont exposés.
 */
export async function findPaymentReturn(reference: string, sessionId: string): Promise<PaymentReturn | null> {
  if (!SESSION_ID.test(sessionId) || !/^RES-\d{3,}$/.test(reference)) return null;
  const [row] = await db()<(PaymentReturn & { checkoutUrl: string | null; expiresAt: Date | null })[]>`
    select b.reference, b.status as "bookingStatus", p.amount_cents as "amountCents", p.status as "paymentStatus",
           p.failure_reason as "failureReason", p.checkout_url as "checkoutUrl", p.expires_at as "expiresAt"
      from public.payments p join public.bookings b on b.id = p.booking_id
     where p.checkout_session_id = ${sessionId} and b.reference = ${reference}`;
  if (!row) return null;
  const { checkoutUrl, expiresAt, ...rest } = row;
  const usable = (row.paymentStatus === "open" || row.paymentStatus === "failed") && (!expiresAt || expiresAt.getTime() > Date.now());
  return { ...rest, resumeUrl: usable ? checkoutUrl : null };
}
