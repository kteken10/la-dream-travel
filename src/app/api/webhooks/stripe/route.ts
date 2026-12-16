import { after } from "next/server";
import { fulfillBooking } from "@/modules/booking";
import { handleStripeWebhook, stripeClient } from "@/modules/payments";
import { serverEnv } from "@/shared/env";

/**
 * Notifications Stripe (mode test). Seule source de vérité d'un paiement (R-PAY-1) :
 * la page de retour du client ne confirme jamais rien.
 * En local : `stripe listen --forward-to localhost:3000/api/webhooks/stripe`.
 */
export async function POST(request: Request) {
  const env = serverEnv();
  if (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET) {
    return Response.json({ error: "Stripe n'est pas configuré sur cet environnement" }, { status: 503 });
  }
  const result = await handleStripeWebhook(await request.text(), request.headers.get("stripe-signature"), {
    stripe: stripeClient(),
    webhookSecret: env.STRIPE_WEBHOOK_SECRET,
    // Le billet est émis après la réponse à Stripe : un fournisseur lent ne retarde pas l'accusé de réception.
    onPaid: (bookingId) => after(() => fulfillBooking(bookingId).then(() => undefined, (e) => console.error("[émission]", e))),
  });
  return Response.json(result.body, { status: result.status });
}
