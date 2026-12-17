import "server-only";
import Stripe from "stripe";
import { serverEnv } from "@/shared/env";
import { asUuid, translateDecline, type PaymentEvent, type PaymentGateway, type RefundOutcome } from "../domain/gateway";

let client: Stripe | undefined;

/** Client Stripe (clé de test uniquement : une clé live est refusée par la validation de l'environnement). */
export function stripeClient(): Stripe {
  const key = serverEnv().STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY absente");
  client ??= new Stripe(key, { maxNetworkRetries: 2, timeout: 10_000 });
  return client;
}

/** Couleur principale de la charte (bouton de paiement). */
const BRAND_BUTTON = "#0f2454";

/**
 * Marque L.A Dream Travel sur la page de paiement Stripe, quels que soient les réglages du compte Stripe utilisé.
 * Le logo n'est envoyé que si l'application est servie en HTTPS : Stripe doit pouvoir le télécharger.
 */
export function checkoutBranding(appUrl: string): Stripe.Checkout.SessionCreateParams.BrandingSettings {
  return {
    display_name: "L.A Dream Travel",
    background_color: "#ffffff",
    button_color: BRAND_BUTTON,
    border_style: "rounded",
    font_family: "be_vietnam_pro",
    ...(appUrl.startsWith("https://") ? { logo: { type: "url" as const, url: new URL("/brand/stripe-logo.png", appUrl).toString() } } : {}),
  };
}

export function createStripeGateway(stripe: Stripe = stripeClient()): PaymentGateway {
  return {
    id: "stripe",
    label: "Stripe (mode test)",
    async createCheckout(r) {
      const metadata = { booking_id: r.bookingId, booking_reference: r.reference };
      const session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          locale: "fr",
          branding_settings: checkoutBranding(serverEnv().APP_URL),
          customer_email: r.customerEmail ?? undefined,
          client_reference_id: r.bookingId,
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: r.currency.toLowerCase(),
                unit_amount: r.amountCents,
                product_data: { name: `Réservation ${r.reference}`, description: r.description },
              },
            },
          ],
          metadata,
          payment_intent_data: { metadata, description: `Réservation ${r.reference}` },
          success_url: r.successUrl,
          cancel_url: r.cancelUrl,
          expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
        },
        { idempotencyKey: r.idempotencyKey },
      );
      if (!session.url) throw new Error("Session Stripe sans URL");
      return { sessionId: session.id, url: session.url, expiresAt: new Date(session.expires_at * 1000) };
    },
    async expireCheckout(sessionId) {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session.status === "open") await stripe.checkout.sessions.expire(sessionId);
    },
    async refund(r) {
      const refund = await stripe.refunds.create(
        {
          payment_intent: r.paymentIntentId,
          amount: r.amountCents,
          metadata: { refund_id: r.refundId, booking_id: r.bookingId },
        },
        { idempotencyKey: r.idempotencyKey },
      );
      return refundOutcome(refund);
    },
  };
}

/** Statut d'un remboursement Stripe, tel que la base l'applique. */
export function refundOutcome(refund: Stripe.Refund): RefundOutcome {
  if (refund.status === "succeeded") return { status: "succeeded", providerRefundId: refund.id };
  if (refund.status === "failed" || refund.status === "canceled") {
    return { status: "failed", providerRefundId: refund.id, reason: refund.failure_reason ? `Refusé par Stripe (${refund.failure_reason})` : "Refusé par Stripe" };
  }
  return { status: "pending", providerRefundId: refund.id };
}

const paymentIntentId = (value: string | Stripe.PaymentIntent | null) => (typeof value === "string" ? value : value?.id ?? null);

/** Traduit un évènement Stripe (déjà authentifié par sa signature) en notification normalisée. */
export function fromStripeEvent(event: Stripe.Event): PaymentEvent {
  const base = { provider: "stripe" as const, eventId: event.id, type: event.type, payload: event };
  const object = event.data.object as unknown;
  if (event.type.startsWith("checkout.session.")) {
    const s = object as Stripe.Checkout.Session;
    return {
      ...base,
      bookingId: asUuid(s.metadata?.booking_id ?? s.client_reference_id),
      bookingReference: s.metadata?.booking_reference ?? null,
      sessionId: s.id,
      paymentIntentId: paymentIntentId(s.payment_intent),
      amountCents: s.amount_total ?? null,
      currency: s.currency ?? null,
      failureReason: null,
    };
  }
  if (event.type.startsWith("payment_intent.")) {
    const pi = object as Stripe.PaymentIntent;
    return {
      ...base,
      bookingId: asUuid(pi.metadata?.booking_id),
      bookingReference: pi.metadata?.booking_reference ?? null,
      sessionId: null,
      paymentIntentId: pi.id,
      amountCents: event.type === "payment_intent.succeeded" ? pi.amount_received : pi.amount,
      currency: pi.currency,
      failureReason: event.type === "payment_intent.payment_failed" ? translateDecline(pi.last_payment_error) : null,
    };
  }
  if (event.type.startsWith("refund.")) {
    const refund = object as Stripe.Refund;
    return {
      ...base,
      bookingId: asUuid(refund.metadata?.booking_id),
      bookingReference: null,
      sessionId: null,
      paymentIntentId: paymentIntentId(refund.payment_intent),
      amountCents: refund.amount,
      currency: refund.currency,
      failureReason: null,
    };
  }
  return { ...base, bookingId: null, bookingReference: null, sessionId: null, paymentIntentId: null, amountCents: null, currency: null, failureReason: null };
}
