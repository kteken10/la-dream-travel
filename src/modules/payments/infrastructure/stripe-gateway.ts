import "server-only";
import Stripe from "stripe";
import { serverEnv } from "@/shared/env";
import { asUuid, translateDecline, type PaymentEvent, type PaymentGateway } from "../domain/gateway";

let client: Stripe | undefined;

/** Client Stripe (clé de test uniquement : une clé live est refusée par la validation de l'environnement). */
export function stripeClient(): Stripe {
  const key = serverEnv().STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY absente");
  client ??= new Stripe(key, { maxNetworkRetries: 2, timeout: 10_000 });
  return client;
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
  };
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
  return { ...base, bookingId: null, bookingReference: null, sessionId: null, paymentIntentId: null, amountCents: null, currency: null, failureReason: null };
}
