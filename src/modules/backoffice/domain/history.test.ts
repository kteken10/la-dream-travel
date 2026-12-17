import { describe, expect, it } from "vitest";
import { formatMoney } from "@/shared/money";
import { describeAudit } from "./history";

describe("describeAudit", () => {
  it("décrit un changement de statut avec son motif", () => {
    expect(
      describeAudit({ action: "booking.status_changed", entityType: "booking", fromStatus: "pending_payment", toStatus: "paid", data: { reason: "Paiement reçu, montant conforme" } }),
    ).toEqual({ title: "En attente de paiement → Payée", detail: "Paiement reçu, montant conforme" });
  });

  it("traduit le motif technique posé par la base pour une notification", () => {
    expect(
      describeAudit({ action: "payment.status_changed", entityType: "payment", fromStatus: "open", toStatus: "succeeded", data: { reason: "Simulator · payment_intent.succeeded" } }).detail,
    ).toBe("Notification du simulateur : paiement réussi");
    expect(
      describeAudit({ action: "payment.status_changed", entityType: "payment", fromStatus: "open", toStatus: "failed", data: { reason: "Stripe · payment_intent.payment_failed" } }).detail,
    ).toBe("Notification Stripe : paiement refusé");
  });

  it("indique combien de fois une notification en double a été reçue", () => {
    const d = describeAudit({ action: "payment_event.duplicate", entityType: "booking", fromStatus: null, toStatus: null, data: { type: "payment_intent.succeeded", delivery_count: 3 } });
    expect(d.title).toBe("Notification reçue en double, ignorée");
    expect(d.detail).toContain("reçue 3 fois");
  });

  it("montre l'écart de prix accepté par le client", () => {
    const d = describeAudit({ action: "booking.price_accepted", entityType: "booking", fromStatus: null, toStatus: null, data: { from_cents: 43_000, to_cents: 49_500 } });
    expect(d.detail).toBe(`${formatMoney(43_000)} → ${formatMoney(49_500)}`);
  });

  it("décrit l'émission d'une facture et d'un avoir avec leur numéro, montant et motif", () => {
    const invoice = describeAudit({ action: "invoice.issued", entityType: "booking", fromStatus: null, toStatus: null, data: { number: "F-2026-000042", total_cents: 49_500, cause: "payment" } });
    expect(invoice).toEqual({ title: "Facture F-2026-000042 émise", detail: formatMoney(49_500) });
    const credit = describeAudit({
      action: "credit_note.issued",
      entityType: "booking",
      fromStatus: null,
      toStatus: null,
      data: { number: "AV-2026-000003", corrects: "F-2026-000042", total_cents: 10_000, reason: "Geste commercial" },
    });
    expect(credit).toEqual({ title: "Avoir AV-2026-000003 émis sur F-2026-000042", detail: `${formatMoney(10_000)} · Geste commercial` });
  });

  it("signale une chaîne de documents rompue", () => {
    const d = describeAudit({
      action: "invoice.chain_verified",
      entityType: "invoice_chain",
      fromStatus: null,
      toStatus: null,
      data: { chains: [{ series: "F", year: 2026, documents: 17, valid: true }, { series: "AV", year: 2026, documents: 2, valid: false }] },
    });
    expect(d.title).toBe("Anomalie détectée dans les factures");
    expect(d.detail).toBe("F-2026 : 17 documents · AV-2026 : 2 documents (chaîne rompue)");
  });

  it("décrit les opérations de l'espace entreprise sans code technique", () => {
    expect(describeAudit({ action: "travel_request.status_changed", entityType: "travel_request", fromStatus: "pending_approval", toStatus: "price_changed", data: { reason: "Prix revérifié : 430,00 € → 495,00 €" } }))
      .toEqual({ title: "Demande : en attente d'approbation → prix modifié", detail: "Prix revérifié : 430,00 € → 495,00 €" });
    expect(describeAudit({
      action: "membership.updated", entityType: "membership", fromStatus: null, toStatus: null,
      data: { from: { role: "manager", limit_cents: 150_000, active: true }, to: { role: "collaborator", limit_cents: null, active: false } },
    })).toEqual({ title: "Accès d'un membre modifié", detail: "Manager, plafond 1\u00a0500,00\u00a0€ → Collaborateur, désactivé" });
  });
});
