import type { BookingStatus } from "@/modules/booking/domain/status";

/**
 * Indicateurs d'encaissement du tableau de bord (exercice 2). Définitions, en centimes :
 *
 *  - périmètre : toutes les réservations sauf les brouillons, les abandonnées et les expirées
 *    (aucune vente n'a eu lieu) ;
 *  - encaissé d'une réservation = reçu − remboursé (l'argent réellement conservé) ;
 *  - dû d'une réservation qui attend encore de l'argent (en attente, paiement échoué, à vérifier)
 *    = montant − remboursé ;
 *  - dû d'une réservation soldée (payée, confirmée, remboursée…) = ce qu'elle a réellement rapporté,
 *    plafonné à montant − remboursé : un écart remboursé n'est plus réclamé, il ne reste donc pas dans le total ;
 *  - total = Σ dû ; encaissé = Σ encaissé ; reste à encaisser = Σ (dû − encaissé) des réservations qui attendent ;
 *  - trop-perçu = Σ (encaissé − dû) quand un client a payé plus que prévu (à rembourser).
 *
 * Le tableau de bord est donc toujours équilibré : total = encaissé + reste à encaisser − trop-perçu.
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

/** Ligne du tableau « par statut ». Pour un statut hors périmètre, le montant est celui des réservations, sans vente. */
export type StatusBreakdown = { status: BookingStatus; count: number; amountCents: number; refundedCents: number; inScope: boolean };

const OUT_OF_SCOPE: ReadonlySet<BookingStatus> = new Set(["draft", "cancelled", "expired"]);
const AWAITING_MONEY: ReadonlySet<BookingStatus> = new Set(["pending_payment", "payment_failed", "needs_review"]);

/** Ce que la réservation doit rapporter, selon les définitions ci-dessus. */
export function dueOf(row: CollectionRow): number {
  const owed = row.amountCents - row.refundedCents;
  if (AWAITING_MONEY.has(row.status)) return owed;
  return Math.max(0, Math.min(row.receivedCents - row.refundedCents, owed));
}

export function summarizeCollections(rows: readonly CollectionRow[]): CollectionSummary {
  let bookingCount = 0;
  let totalCents = 0;
  let collectedCents = 0;
  let remainingCents = 0;
  let awaitingCount = 0;
  let overpaidCents = 0;

  for (const row of rows) {
    if (OUT_OF_SCOPE.has(row.status)) continue;
    const due = dueOf(row);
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

/**
 * Répartition par statut, cohérente avec les indicateurs : les lignes du périmètre totalisent exactement
 * « Montant total des réservations ». Brouillons exclus ; annulées et expirées à part (aucune vente).
 */
export function breakdownByStatus(rows: readonly CollectionRow[]): StatusBreakdown[] {
  const byStatus = new Map<BookingStatus, StatusBreakdown>();
  for (const row of rows) {
    if (row.status === "draft") continue;
    const inScope = !OUT_OF_SCOPE.has(row.status);
    const line = byStatus.get(row.status) ?? { status: row.status, count: 0, amountCents: 0, refundedCents: 0, inScope };
    line.count += 1;
    line.amountCents += inScope ? dueOf(row) : row.amountCents;
    line.refundedCents += row.refundedCents;
    byStatus.set(row.status, line);
  }
  return [...byStatus.values()].sort((a, b) => Number(b.inScope) - Number(a.inScope) || b.count - a.count || b.amountCents - a.amountCents);
}
