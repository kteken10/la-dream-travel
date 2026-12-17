import { describe, expect, it } from "vitest";
import { summarizeCollections, type CollectionRow } from "./collections";

const pending = (amountCents: number): CollectionRow => ({ status: "pending_payment", amountCents, receivedCents: 0, refundedCents: 0 });

describe("summarizeCollections", () => {
  it("donne les montants de l'énoncé : 1 550 € dus, rien d'encaissé", () => {
    const s = summarizeCollections([pending(45_000), pending(78_000), pending(32_000)]);
    expect(s).toMatchObject({ bookingCount: 3, totalCents: 155_000, collectedCents: 0, remainingCents: 155_000, awaitingCount: 3 });
    expect(s.collectedShare).toBe(0);
  });

  it("déplace le montant de « reste à encaisser » vers « encaissé » quand une réservation est payée", () => {
    const s = summarizeCollections([
      { status: "confirmed", amountCents: 45_000, receivedCents: 45_000, refundedCents: 0 },
      pending(78_000),
      pending(32_000),
    ]);
    expect(s).toMatchObject({ totalCents: 155_000, collectedCents: 45_000, remainingCents: 110_000, awaitingCount: 2 });
    expect(s.totalCents).toBe(s.collectedCents + s.remainingCents);
  });

  it("ignore les brouillons, les réservations abandonnées et expirées", () => {
    const s = summarizeCollections([
      { status: "draft", amountCents: 10_000, receivedCents: 0, refundedCents: 0 },
      { status: "cancelled", amountCents: 10_000, receivedCents: 0, refundedCents: 0 },
      { status: "expired", amountCents: 10_000, receivedCents: 0, refundedCents: 0 },
      pending(32_000),
    ]);
    expect(s).toMatchObject({ bookingCount: 1, totalCents: 32_000 });
  });

  it("compte un paiement insuffisant comme encaissé et laisse l'écart à encaisser", () => {
    const s = summarizeCollections([{ status: "needs_review", amountCents: 45_000, receivedCents: 40_000, refundedCents: 0 }]);
    expect(s).toMatchObject({ collectedCents: 40_000, remainingCents: 5_000, overpaidCents: 0 });
  });

  it("isole un trop-perçu, sans rien laisser à encaisser", () => {
    const s = summarizeCollections([{ status: "needs_review", amountCents: 45_000, receivedCents: 50_000, refundedCents: 0 }]);
    expect(s).toMatchObject({ collectedCents: 50_000, remainingCents: 0, overpaidCents: 5_000 });
    expect(s.collectedShare).toBe(1);
  });

  it("retire les remboursements du total comme de l'encaissé", () => {
    const s = summarizeCollections([
      { status: "refunded", amountCents: 45_000, receivedCents: 45_000, refundedCents: 45_000 },
      { status: "partially_refunded", amountCents: 78_000, receivedCents: 78_000, refundedCents: 8_000 },
    ]);
    expect(s).toMatchObject({ totalCents: 70_000, collectedCents: 70_000, remainingCents: 0 });
  });

  it("ne divise pas par zéro sans réservation", () => {
    expect(summarizeCollections([])).toMatchObject({ totalCents: 0, collectedShare: 0 });
  });
});
