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
});
