import "server-only";
import { db, withSystem, type Actor, type Sql } from "@/shared/db";
import { asBusinessError } from "@/shared/db-errors";

/**
 * Décision d'un agent sur une réservation « À vérifier » dont l'encaissé net correspond au montant attendu
 * (paiement reçu après expiration, doublon déjà remboursé…) : la réservation est réglée et facturée,
 * avec le motif de la décision dans l'historique. Tout écart doit d'abord être remboursé.
 */
export async function acceptReview(input: { bookingId: string; reason: string; actor: Extract<Actor, { type: "user" }> }, sql: Sql = db()) {
  const [invoice] = await withSystem(
    { ...input.actor, reason: input.reason },
    (tx) => tx<{ display_number: string }[]>`select display_number from app.accept_review(${input.bookingId}, ${input.reason})`,
    sql,
  ).catch((e) => asBusinessError(e, ["not_in_review", "reason_required", "amount_mismatch", "already_invoiced", "not_invoiceable"]));
  return { invoiceNumber: invoice!.display_number };
}
