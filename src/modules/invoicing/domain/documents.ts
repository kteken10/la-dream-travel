/**
 * Documents comptables (docs/04-facturation.md) : libellés et rapprochement, sans accès aux données.
 * Un montant d'avoir est stocké positif ; c'est son type qui le rend négatif à la lecture.
 */
export type DocumentKind = "invoice" | "credit_note";
export type DocumentCause = "payment" | "agent_decision" | "refund" | "correction" | "backfill";

export const documentKindLabels: Record<DocumentKind, string> = { invoice: "Facture", credit_note: "Avoir" };

export const documentCauseLabels: Record<DocumentCause, string> = {
  payment: "Paiement reçu",
  agent_decision: "Décision d'un agent",
  refund: "Remboursement",
  correction: "Correction de facturation",
  backfill: "Reprise de l'existant",
};

/** Montant signé, tel qu'il pèse dans le facturé net. */
export const signedTotal = (d: { kind: DocumentKind; totalCents: number }) => (d.kind === "credit_note" ? -d.totalCents : d.totalCents);

export type Ledger = { collectedCents: number; refundedCents: number; invoicedCents: number; creditedCents: number };

export type ReconciliationState = "balanced" | "to_check" | "awaiting_decision" | "nothing";

export type Reconciliation = {
  netCollectedCents: number;
  netInvoicedCents: number;
  /** Encaissé net − facturé net : positif, de l'argent reçu n'est pas facturé ; négatif, du facturé n'est plus encaissé. */
  gapCents: number;
  state: ReconciliationState;
};

/**
 * Rapprochement d'une réservation (R-FACT-5) : encaissé − remboursé = facturé − avoirs.
 * Un écart sur une réservation « À vérifier » est attendu : il disparaît avec la décision de l'agent.
 */
export function reconcile(ledger: Ledger, bookingStatus: string): Reconciliation {
  const netCollectedCents = ledger.collectedCents - ledger.refundedCents;
  const netInvoicedCents = ledger.invoicedCents - ledger.creditedCents;
  const gapCents = netCollectedCents - netInvoicedCents;
  const state: ReconciliationState =
    netCollectedCents === 0 && netInvoicedCents === 0
      ? "nothing"
      : gapCents === 0
        ? "balanced"
        : bookingStatus === "needs_review"
          ? "awaiting_decision"
          : "to_check";
  return { netCollectedCents, netInvoicedCents, gapCents, state };
}

/** Empreinte abrégée pour l'affichage : assez pour comparer à l'œil, le détail reste disponible. */
export const shortHash = (hash: string | null) => (hash ? `${hash.slice(0, 10)}…${hash.slice(-6)}` : null);

export const isDocumentNumber = (v: string) => /^(F|AV)-\d{4}-\d{6}$/.test(v);
