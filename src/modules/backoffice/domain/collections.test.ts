import { describe, expect, it } from "vitest";
import { breakdownByStatus, summarizeCollections, type CollectionRow } from "./collections";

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

  it("ne garde pas dans le total l'écart d'un paiement insuffisant remboursé (plus rien n'est réclamé)", () => {
    // RES-019 : 400 € reçus pour 450 €, les 400 € remboursés → réservation « Remboursée ».
    const s = summarizeCollections([{ status: "refunded", amountCents: 45_000, receivedCents: 40_000, refundedCents: 40_000 }]);
    expect(s).toMatchObject({ totalCents: 0, collectedCents: 0, remainingCents: 0, overpaidCents: 0 });
  });

  it("signale un double paiement sur une réservation déjà payée comme trop-perçu", () => {
    const s = summarizeCollections([{ status: "confirmed", amountCents: 45_000, receivedCents: 90_000, refundedCents: 0 }]);
    expect(s).toMatchObject({ totalCents: 45_000, collectedCents: 90_000, overpaidCents: 45_000 });
  });
});

/** Toutes les combinaisons plausibles : le tableau de bord doit rester équilibré, quoi qu'il arrive. */
describe("équilibre du tableau de bord", () => {
  const statuses = ["pending_payment", "payment_failed", "needs_review", "paid", "confirmed", "partially_refunded", "refunded", "cancelled", "expired", "draft"] as const;
  const amounts = [45_000, 32_000];
  const received = (a: number) => [0, a - 5_000, a, a + 5_000, 2 * a];
  const rows: CollectionRow[] = [];
  for (const status of statuses)
    for (const amountCents of amounts)
      for (const receivedCents of received(amountCents))
        for (const refundedCents of [0, Math.min(10_000, receivedCents), receivedCents]) rows.push({ status, amountCents, receivedCents, refundedCents });

  it.each(rows.map((r) => [r]))("total = encaissé + reste − trop-perçu (%o)", (row) => {
    const s = summarizeCollections([row, pending(78_000)]);
    expect(s.totalCents).toBe(s.collectedCents + s.remainingCents - s.overpaidCents);
  });

  it("les lignes du périmètre totalisent exactement le montant total, et le nombre de réservations", () => {
    const s = summarizeCollections(rows);
    const lines = breakdownByStatus(rows).filter((l) => l.inScope);
    expect(lines.reduce((sum, l) => sum + l.amountCents, 0)).toBe(s.totalCents);
    expect(lines.reduce((sum, l) => sum + l.count, 0)).toBe(s.bookingCount);
    expect(breakdownByStatus(rows).some((l) => l.status === "draft")).toBe(false);
  });
});
