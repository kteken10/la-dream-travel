/**
 * Port de paiement. Deux adaptateurs :
 *  - Stripe, en mode test (clé sk_test_ obligatoire) ;
 *  - le simulateur intégré, utilisé uniquement quand Stripe n'est pas configuré, et présenté comme tel.
 */
export type GatewayId = "stripe" | "simulator";

export type CheckoutRequest = {
  bookingId: string;
  reference: string;
  amountCents: number;
  currency: "EUR";
  description: string;
  customerEmail: string | null;
  idempotencyKey: string;
  successUrl: string;
  cancelUrl: string;
};

export type CheckoutSession = { sessionId: string; url: string; expiresAt: Date };

export type RefundRequest = {
  refundId: string;
  bookingId: string;
  paymentIntentId: string;
  amountCents: number;
  /** Rejouer la même demande avec la même clé ne rembourse jamais deux fois. */
  idempotencyKey: string;
};

/** « pending » : le prestataire n'a pas encore conclu ; sa notification le fera. */
export type RefundOutcome =
  | { status: "succeeded"; providerRefundId: string }
  | { status: "pending"; providerRefundId: string }
  | { status: "failed"; providerRefundId: string | null; reason: string };

export interface PaymentGateway {
  readonly id: GatewayId;
  readonly label: string;
  createCheckout(request: CheckoutRequest): Promise<CheckoutSession>;
  /** Ferme une session remplacée par une nouvelle tentative (aucun double paiement possible). */
  expireCheckout(sessionId: string): Promise<void>;
  refund(request: RefundRequest): Promise<RefundOutcome>;
}

/** Notification normalisée, quel que soit le prestataire : c'est ce que la base applique. */
export type PaymentEvent = {
  provider: GatewayId;
  eventId: string;
  type: string;
  bookingId: string | null;
  bookingReference: string | null;
  sessionId: string | null;
  paymentIntentId: string | null;
  amountCents: number | null;
  currency: string | null;
  failureReason: string | null;
  payload: unknown;
};

export type PaymentEventResult = {
  outcome: "processed" | "orphan" | "mismatch" | "stale" | "ignored" | "failed";
  detail: string;
  bookingId: string | null;
  bookingReference: string | null;
  bookingStatus: string | null;
  duplicate: boolean;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Une métadonnée mal formée ne doit jamais faire échouer le traitement : elle est simplement ignorée. */
export const asUuid = (value: unknown) => (typeof value === "string" && UUID.test(value) ? value : null);

/** Raisons de refus de Stripe, traduites pour le client et l'agent. */
const declineReasons: Record<string, string> = {
  insufficient_funds: "Carte refusée : fonds insuffisants",
  generic_decline: "Carte refusée par la banque",
  card_declined: "Carte refusée par la banque",
  lost_card: "Carte refusée : carte déclarée perdue",
  stolen_card: "Carte refusée : carte déclarée volée",
  expired_card: "Carte expirée",
  incorrect_cvc: "Code de sécurité (CVC) incorrect",
  incorrect_number: "Numéro de carte incorrect",
  processing_error: "Erreur de traitement chez la banque",
  authentication_required: "Authentification 3-D Secure requise",
  payment_intent_authentication_failure: "Authentification 3-D Secure échouée",
  card_velocity_exceeded: "Plafond de la carte atteint",
};

export function translateDecline(error: { code?: string | null; decline_code?: string | null; message?: string | null } | null | undefined): string | null {
  if (!error) return null;
  return (
    (error.decline_code && declineReasons[error.decline_code]) ||
    (error.code && declineReasons[error.code]) ||
    `Paiement refusé${error.decline_code || error.code ? ` (${error.decline_code ?? error.code})` : ""}`
  );
}
