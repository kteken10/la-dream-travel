import Stripe from "stripe";
import { afterAll, describe, expect, it } from "vitest";
import { handleStripeWebhook } from "@/modules/payments/application/stripe-webhook";
import { bookingStatus, createBooking, openCheckout, sql } from "../support/test-db";

/**
 * Point d'entrée des notifications Stripe (route /api/webhooks/stripe), avec une vraie vérification de signature
 * par le SDK Stripe. Aucun appel réseau : la clé ne sert qu'à construire le client.
 */
afterAll(() => sql.end());

const stripe = new Stripe("sk_test_signature_only");
const webhookSecret = "whsec_integration_test_secret";
const uid = () => Math.random().toString(36).slice(2, 10);

function paymentSucceeded(booking: { id: string; reference: string }, amount: number) {
  const id = `evt_${uid()}`;
  const payload = JSON.stringify({
    id,
    object: "event",
    type: "payment_intent.succeeded",
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        id: `pi_${uid()}`,
        object: "payment_intent",
        amount,
        amount_received: amount,
        currency: "eur",
        metadata: { booking_id: booking.id, booking_reference: booking.reference },
      },
    },
  });
  return { id, payload };
}

const sign = (payload: string, secret = webhookSecret) => stripe.webhooks.generateTestHeaderString({ payload, secret });
const recorded = async (eventId: string) =>
  (await sql<{ n: number }[]>`select count(*)::int as n from public.payment_events where provider_event_id = ${eventId}`)[0]!.n;

describe("notification Stripe : signature", () => {
  it("refuse (400) une notification non signée, signée avec un autre secret ou modifiée, sans rien enregistrer", async () => {
    const b = await createBooking({ amountCents: 30_000 });
    await openCheckout(b.id, `cs_${uid()}`);
    const { id, payload } = paymentSucceeded(b, 30_000);

    const attempts = [
      await handleStripeWebhook(payload, null, { stripe, webhookSecret, sql }),
      await handleStripeWebhook(payload, sign(payload, "whsec_un_autre_secret"), { stripe, webhookSecret, sql }),
      await handleStripeWebhook(payload.replace('"amount":30000', '"amount":1'), sign(payload), { stripe, webhookSecret, sql }),
    ];
    expect(attempts.map((r) => r.status)).toEqual([400, 400, 400]);
    expect(await recorded(id)).toBe(0);
    expect((await bookingStatus(b.id)).status).toBe("pending_payment");
  });

  it("applique une notification correctement signée, une seule fois", async () => {
    const b = await createBooking({ amountCents: 30_000 });
    await openCheckout(b.id, `cs_${uid()}`);
    const { id, payload } = paymentSucceeded(b, 30_000);
    const paid: string[] = [];
    const deps = { stripe, webhookSecret, sql, onPaid: (bookingId: string) => paid.push(bookingId) };

    const first = await handleStripeWebhook(payload, sign(payload), deps);
    expect(first).toEqual({ status: 200, body: { received: true, outcome: "processed", duplicate: false } });
    expect((await bookingStatus(b.id)).status).toBe("paid");

    const again = await handleStripeWebhook(payload, sign(payload), deps);
    // Le doublon renvoie le résultat de la première réception, marqué comme doublon, sans rien réappliquer.
    expect(again.body).toEqual({ received: true, outcome: "processed", duplicate: true });
    expect(await recorded(id)).toBe(1);
    // L'émission du billet n'est déclenchée qu'une fois.
    expect(paid).toEqual([b.id]);
  });
});
