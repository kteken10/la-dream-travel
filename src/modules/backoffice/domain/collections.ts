import type { BookingStatus } from "@/modules/booking/domain/status";

/**
 * Indicateurs d'encaissement du tableau de bord (exercice 2). Définitions, en centimes :
 *
 *  - périmètre : toutes les réservations sauf les brouillons, les abandonnées et les expirées
 *    (aucune vente n'a eu lieu) ;
 *  - dû d'une réservation = montant − remboursé ;
 *  - encaissé d'une réservation = reçu − remboursé (l'argent réellement conservé) ;
 *  - total = Σ dû ; encaissé = Σ encaissé ;
 *  - reste à encaisser = Σ (dû − encaissé) des réservations qui attendent encore de l'argent :
 *    en attente, paiement échoué, ou à vérifier avec un paiement inférieur au montant attendu ;
 *  - trop-perçu = Σ (encaissé − dû) quand un client a payé plus que prévu (à rembourser).
 *
 * Sans écart de paiement, total = encaissé + reste à encaisser.
 */
export type CollectionRow = {
  status: BookingStatus;
  amountCents: number;
  receivedCents: number;
  refundedCents: number;
};

export type CollectionSummary = {
  bookingCount: number;
  totalCents: number;
  collectedCents: number;
  remainingCents: number;
  awaitingCount: number;
  overpaidCents: number;
  /** Part encaissée du total, entre 0 et 1. */
  collectedShare: number;
};

const OUT_OF_SCOPE: ReadonlySet<BookingStatus> = new Set(["draft", "cancelled", "expired"]);
const AWAITING_MONEY: ReadonlySet<BookingStatus> = new Set(["pending_payment", "payment_failed", "needs_review"]);

export function summarizeCollections(rows: readonly CollectionRow[]): CollectionSummary {
  let bookingCount = 0;
  let totalCents = 0;
  let collectedCents = 0;
  let remainingCents = 0;
  let awaitingCount = 0;
  let overpaidCents = 0;

  for (const row of rows) {
    if (OUT_OF_SCOPE.has(row.status)) continue;
    const due = row.amountCents - row.refundedCents;
    const kept = row.receivedCents - row.refundedCents;
    bookingCount += 1;
    totalCents += due;
    collectedCents += kept;
    if (AWAITING_MONEY.has(row.status) && kept < due) {
      remainingCents += due - kept;
      awaitingCount += 1;
    }
    if (kept > due) overpaidCents += kept - due;
  }

  const collectedShare = totalCents > 0 ? Math.min(Math.max(collectedCents / totalCents, 0), 1) : 0;
  return { bookingCount, totalCents, collectedCents, remainingCents, awaitingCount, overpaidCents, collectedShare };
}
