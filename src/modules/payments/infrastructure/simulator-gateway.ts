import { randomUUID } from "node:crypto";
import type { PaymentGateway } from "../domain/gateway";

/**
 * Simulateur de paiement : utilisé seulement quand aucune clé Stripe de test n'est configurée,
 * pour que le parcours reste démontrable. Aucune banque n'est contactée ; la page de paiement le dit.
 * Ses notifications passent par la MÊME fonction SQL que celles de Stripe.
 */
export function createSimulatorGateway(): PaymentGateway {
  return {
    id: "simulator",
    label: "Simulateur de paiement",
    async createCheckout() {
      const sessionId = `sim_cs_${randomUUID()}`;
      return { sessionId, url: `/paiement-simule/${sessionId}`, expiresAt: new Date(Date.now() + 30 * 60_000) };
    },
    async expireCheckout() {},
    async refund(r) {
      // Même clé, même identifiant : une demande rejouée désigne le même remboursement.
      return { status: "succeeded", providerRefundId: `sim_re_${r.refundId.replaceAll("-", "")}` };
    },
  };
}
