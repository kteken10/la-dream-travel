import { describe, expect, it } from "vitest";
import { isDocumentNumber, reconcile, shortHash, signedTotal } from "./documents";

const ledger = (collected: number, refunded: number, invoiced: number, credited: number) => ({
  collectedCents: collected,
  refundedCents: refunded,
  invoicedCents: invoiced,
  creditedCents: credited,
});

describe("rapprochement", () => {
  it("équilibre un paiement facturé puis remboursé en partie avec son avoir", () => {
    expect(reconcile(ledger(49_500, 10_000, 49_500, 10_000), "partially_refunded")).toEqual({
      netCollectedCents: 39_500,
      netInvoicedCents: 39_500,
      gapCents: 0,
      state: "balanced",
    });
  });

  it("signale un encaissement non facturé", () => {
    expect(reconcile(ledger(45_000, 0, 0, 0), "paid")).toMatchObject({ gapCents: 45_000, state: "to_check" });
  });

  it("attend la décision de l'agent sur une réservation à vérifier", () => {
    expect(reconcile(ledger(40_000, 0, 0, 0), "needs_review").state).toBe("awaiting_decision");
  });

  it("ne dit rien d'une réservation sans argent ni document", () => {
    expect(reconcile(ledger(0, 0, 0, 0), "pending_payment").state).toBe("nothing");
  });

  it("compte une facture corrigée (avoir total + remplacement) une seule fois", () => {
    expect(reconcile(ledger(33_000, 0, 66_000, 33_000), "paid").state).toBe("balanced");
  });
});

describe("documents", () => {
  it("rend un avoir négatif dans le facturé net", () => {
    expect(signedTotal({ kind: "credit_note", totalCents: 1_000 })).toBe(-1_000);
    expect(signedTotal({ kind: "invoice", totalCents: 1_000 })).toBe(1_000);
  });

  it("reconnaît les numéros des deux séries, et rien d'autre", () => {
    expect(isDocumentNumber("F-2026-000042")).toBe(true);
    expect(isDocumentNumber("AV-2026-000003")).toBe(true);
    expect(isDocumentNumber("F-2026-42")).toBe(false);
    expect(isDocumentNumber("X-2026-000001")).toBe(false);
  });

  it("abrège une empreinte sans la confondre avec une autre", () => {
    expect(shortHash("0123456789abcdef0123456789abcdef")).toBe("0123456789…abcdef");
    expect(shortHash(null)).toBeNull();
  });
});
