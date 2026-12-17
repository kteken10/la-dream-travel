import "server-only";
import { randomUUID } from "node:crypto";
import type Stripe from "stripe";
import { bookingStatusMeta, type BookingStatus } from "@/modules/booking/domain/status";
import { db, withSystem, type Actor } from "@/shared/db";
import { isStripeConfigured, serverEnv } from "@/shared/env";
import { formatMoney } from "@/shared/money";
import type { PaymentEvent } from "../domain/gateway";
import { createSimulatorGateway } from "../infrastructure/simulator-gateway";
import { stripeClient } from "../infrastructure/stripe-gateway";
import { applyPaymentEvent, startPayment } from "./payments";
import { simulatePayment } from "./simulator";
import { handleStripeWebhook } from "./stripe-webhook";

/**
 * Laboratoire de paiement : rejoue les six scénarios de l'exercice 2 sur des réservations créées pour l'occasion,
 * puis VÉRIFIE le résultat en base (statut, nombre de réceptions, rattachement).
 *
 *  - Avec une clé Stripe de test : de vraies opérations Stripe (PaymentIntents confirmés côté serveur avec les
 *    moyens de paiement de test), qui produisent de vraies notifications signées reçues par le webhook.
 *  - Sans Stripe : le simulateur, présenté comme tel, dont les notifications passent par la même fonction SQL.
 */
export type LabScenarioKey = "paid" | "failed" | "duplicate" | "mismatch" | "orphan" | "browser_closed";

export const labScenarios: { key: LabScenarioKey; n: number; title: string; does: string; expected: string }[] = [
  {
    key: "paid",
    n: 1,
    title: "Paiement confirmé",
    does: "Crée une réservation de 450 € et la paie avec une carte acceptée.",
    expected: "La notification de paiement réussi fait passer la réservation « Payée ».",
  },
  {
    key: "failed",
    n: 2,
    title: "Paiement échoué",
    does: "Paie avec une carte refusée pour fonds insuffisants.",
    expected: "« Paiement échoué », avec le motif du refus. Un nouvel essai reste possible.",
  },
  {
    key: "duplicate",
    n: 3,
    title: "Notification reçue plusieurs fois",
    does: "Paie, puis fait parvenir deux fois de plus la même notification de paiement réussi.",
    expected: "Traitée une seule fois : « Payée », trois réceptions comptées, un seul passage à « Payée » dans l'historique.",
  },
  {
    key: "mismatch",
    n: 4,
    title: "Montant différent",
    does: "Encaisse 400 € pour une réservation de 450 €.",
    expected: "« À vérifier », avec l'écart. La réservation n'est jamais marquée « Payée ».",
  },
  {
    key: "orphan",
    n: 5,
    title: "Réservation inexistante",
    does: "Envoie un paiement pour la référence RES-999999, qui n'existe pas.",
    expected: "Notification conservée « Sans réservation » pour vérification ; aucune réservation modifiée.",
  },
  {
    key: "browser_closed",
    n: 6,
    title: "Navigateur fermé avant la confirmation",
    does: "Paie sans qu'aucune page de retour ne soit jamais affichée, comme un client qui ferme l'onglet.",
    expected: "La notification suffit : la réservation passe « Payée » sans retour du navigateur.",
  },
];

export const isLabScenario = (v: unknown): v is LabScenarioKey => labScenarios.some((s) => s.key === v);

export type LabRun = {
  key: LabScenarioKey;
  mode: "stripe" | "simulator";
  reference: string | null;
  steps: string[];
  /** Vérification automatique du résultat attendu. */
  passed: boolean;
  verdict: string;
};

const LAB_AMOUNT = 45_000;
const ORPHAN_REFERENCE = "RES-999999";
const NOTIFICATION_WAIT_MS = 20_000;

export async function runLabScenario(key: LabScenarioKey, actor: Extract<Actor, { type: "user" }>): Promise<LabRun> {
  const mode = isStripeConfigured() ? "stripe" : "simulator";
  const scenario = labScenarios.find((s) => s.key === key)!;
  const steps: string[] = [];

  if (key === "orphan") {
    const eventId = mode === "stripe" ? await stripeOrphan(steps) : await simulatorOrphan(steps);
    return verifyOrphan(key, mode, steps, eventId);
  }

  const booking = await createLabBooking(scenario.n, scenario.title, actor);
  steps.push(`Réservation ${booking.reference} créée : ${formatEuros(LAB_AMOUNT)}, en attente de paiement.`);
  if (mode === "stripe") await runWithStripe(key, booking, steps);
  else await runWithSimulator(key, booking, actor, steps);
  return verify(key, mode, booking, steps);
}

/* ------------------------------------------------------------------ Réservation de test */

type LabBooking = { id: string; reference: string };

async function createLabBooking(n: number, title: string, actor: Actor): Promise<LabBooking> {
  return withSystem({ ...actor, reason: `Laboratoire de paiement, scénario ${n}` }, async (tx) => {
    const [row] = await tx<LabBooking[]>`
      insert into public.bookings (channel, customer_name, description, status, amount_cents)
      values ('agency', ${`Laboratoire · scénario ${n}`}, ${`Scénario ${n} du laboratoire de paiement : ${title}`}, 'pending_payment', ${LAB_AMOUNT})
      returning id, reference`;
    return row!;
  });
}

/* ------------------------------------------------------------------ Simulateur */

async function runWithSimulator(key: LabScenarioKey, booking: LabBooking, actor: Actor, steps: string[]) {
  const appUrl = serverEnv().APP_URL;
  await startPayment(
    {
      bookingId: booking.id,
      reference: booking.reference,
      customerEmail: null,
      description: `Réservation ${booking.reference}`,
      successUrl: `${appUrl}/paiement/retour?ref=${booking.reference}`,
      cancelUrl: `${appUrl}/paiement/retour?ref=${booking.reference}&annule=1`,
      actor: { ...actor, reason: "Laboratoire de paiement" },
    },
    createSimulatorGateway(),
  );
  const [payment] = await db()<{ sessionId: string; paymentId: string }[]>`
    select checkout_session_id as "sessionId", id as "paymentId" from public.payments
     where booking_id = ${booking.id} and status = 'open' order by attempt desc limit 1`;
  steps.push("Session de paiement ouverte (simulateur).");

  if (key === "paid" || key === "browser_closed") {
    const { result } = await simulatePayment(payment!.sessionId, "succeeded");
    steps.push(
      key === "browser_closed"
        ? "Paiement accepté ; aucune page de retour n'est affichée."
        : "Paiement accepté par la carte.",
      `Notification « paiement réussi » : ${result.detail}.`,
    );
    return;
  }
  if (key === "failed") {
    const { result } = await simulatePayment(payment!.sessionId, "failed");
    steps.push(`Notification « paiement refusé » : ${result.detail}.`);
    return;
  }

  const event = (type: string, amountCents: number, eventId = `sim_evt_${randomUUID()}`): PaymentEvent => ({
    provider: "simulator",
    eventId,
    type,
    bookingId: booking.id,
    bookingReference: booking.reference,
    sessionId: payment!.sessionId,
    paymentIntentId: `sim_pi_${payment!.paymentId.replaceAll("-", "")}`,
    amountCents,
    currency: "eur",
    failureReason: null,
    payload: { simulated: true, lab: key },
  });

  if (key === "duplicate") {
    await applyPaymentEvent(event("checkout.session.completed", LAB_AMOUNT));
    const succeeded = event("payment_intent.succeeded", LAB_AMOUNT);
    for (let delivery = 1; delivery <= 3; delivery++) {
      const r = await applyPaymentEvent(succeeded);
      steps.push(`Réception n° ${delivery} de la notification ${succeeded.eventId.slice(0, 16)}… : ${r.duplicate ? "déjà connue, rien n'est rejoué" : r.detail}.`);
    }
    return;
  }

  if (key === "mismatch") {
    const r = await applyPaymentEvent(event("payment_intent.succeeded", 40_000));
    steps.push(`Notification « paiement réussi » de ${formatEuros(40_000)} : ${r.detail}.`);
  }
}

async function simulatorOrphan(steps: string[]): Promise<string> {
  const eventId = `sim_evt_${randomUUID()}`;
  const r = await applyPaymentEvent({
    provider: "simulator",
    eventId,
    type: "payment_intent.succeeded",
    bookingId: null,
    bookingReference: ORPHAN_REFERENCE,
    sessionId: null,
    paymentIntentId: `sim_pi_${randomUUID().replaceAll("-", "")}`,
    amountCents: LAB_AMOUNT,
    currency: "eur",
    failureReason: null,
    payload: { simulated: true, lab: "orphan" },
  });
  steps.push(`Notification « paiement réussi » de ${formatEuros(LAB_AMOUNT)} pour ${ORPHAN_REFERENCE} (simulateur) : ${r.detail}.`);
  return eventId;
}

/* ------------------------------------------------------------------ Stripe (mode test) */

const PM_ACCEPTED = "pm_card_visa";
const PM_INSUFFICIENT_FUNDS = "pm_card_visa_chargeDeclinedInsufficientFunds";

/** Paiement confirmé côté serveur : Stripe envoie ensuite la notification au webhook, comme pour un paiement réel. */
async function stripePayment(
  stripe: Stripe,
  { amountCents, paymentMethod, metadata, idempotencyKey }: { amountCents: number; paymentMethod: string; metadata: Record<string, string>; idempotencyKey: string },
): Promise<{ id: string; declined: string | null }> {
  try {
    const pi = await stripe.paymentIntents.create(
      {
        amount: amountCents,
        currency: "eur",
        payment_method: paymentMethod,
        // Aucun moyen de paiement à redirection : la confirmation côté serveur n'a pas besoin de return_url.
        automatic_payment_methods: { enabled: true, allow_redirects: "never" },
        confirm: true,
        description: `Laboratoire de paiement L.A Dream Travel (${metadata.lab_scenario})`,
        metadata,
      },
      { idempotencyKey },
    );
    return { id: pi.id, declined: null };
  } catch (error) {
    const e = error as Stripe.errors.StripeError;
    if (e.type === "StripeCardError" && e.payment_intent?.id) return { id: e.payment_intent.id, declined: e.decline_code ?? e.code ?? "card_declined" };
    throw error;
  }
}

/** Attend que le webhook ait reçu et traité la notification Stripe (elle arrive de façon asynchrone). */
async function waitForNotification(paymentIntentId: string, type: string): Promise<{ eventId: string; outcome: string; detail: string | null } | null> {
  const deadline = Date.now() + NOTIFICATION_WAIT_MS;
  while (Date.now() < deadline) {
    const [row] = await db()<{ eventId: string; outcome: string; detail: string | null }[]>`
      select provider_event_id as "eventId", outcome, detail from public.payment_events
       where provider = 'stripe' and payment_intent_id = ${paymentIntentId} and type = ${type}
       order by id desc limit 1`;
    if (row) return row;
    await new Promise((resolve) => setTimeout(resolve, 600));
  }
  return null;
}

const NO_WEBHOOK =
  "La notification Stripe n'est pas arrivée dans les 20 secondes. Vérifiez que le webhook est branché (en local : stripe listen --forward-to localhost:3100/api/webhooks/stripe).";

async function runWithStripe(key: LabScenarioKey, booking: LabBooking, steps: string[]) {
  const stripe = stripeClient();
  const metadata = { booking_id: booking.id, booking_reference: booking.reference, lab_scenario: key };
  const amountCents = key === "mismatch" ? 40_000 : LAB_AMOUNT;
  const paymentMethod = key === "failed" ? PM_INSUFFICIENT_FUNDS : PM_ACCEPTED;
  const pi = await stripePayment(stripe, { amountCents, paymentMethod, metadata, idempotencyKey: `lab:${booking.id}` });
  steps.push(
    pi.declined
      ? `Stripe : PaymentIntent ${pi.id} refusé par la banque de test (${pi.declined}).`
      : `Stripe : PaymentIntent ${pi.id} confirmé pour ${formatEuros(amountCents)}${key === "browser_closed" ? ", sans aucune page de retour" : ""}.`,
  );

  const type = key === "failed" ? "payment_intent.payment_failed" : "payment_intent.succeeded";
  const notification = await waitForNotification(pi.id, type);
  if (!notification) {
    steps.push(NO_WEBHOOK);
    return;
  }
  steps.push(`Notification Stripe ${notification.eventId} reçue par le webhook : ${notification.detail ?? notification.outcome}.`);

  if (key === "duplicate") {
    // Rejeu de la VRAIE notification déjà reçue : même identifiant, même contenu, signée avec le secret du webhook,
    // et passée par le même traitement que la route (vérification de signature comprise).
    const webhookSecret = serverEnv().STRIPE_WEBHOOK_SECRET!;
    const event = await stripe.events.retrieve(notification.eventId);
    const payload = JSON.stringify(event);
    for (let delivery = 2; delivery <= 3; delivery++) {
      const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret });
      const response = await handleStripeWebhook(payload, signature, { stripe, webhookSecret });
      steps.push(`Réception n° ${delivery} de ${event.id} : réponse ${response.status}, ${response.body.duplicate ? "déjà connue, rien n'est rejoué" : "traitée"}.`);
    }
  }
}

async function stripeOrphan(steps: string[]): Promise<string | null> {
  const stripe = stripeClient();
  const pi = await stripePayment(stripe, {
    amountCents: LAB_AMOUNT,
    paymentMethod: PM_ACCEPTED,
    metadata: { booking_reference: ORPHAN_REFERENCE, lab_scenario: "orphan" },
    idempotencyKey: `lab:orphan:${randomUUID()}`,
  });
  steps.push(`Stripe : PaymentIntent ${pi.id} confirmé pour ${formatEuros(LAB_AMOUNT)}, avec la référence ${ORPHAN_REFERENCE}.`);
  const notification = await waitForNotification(pi.id, "payment_intent.succeeded");
  if (!notification) {
    steps.push(NO_WEBHOOK);
    return null;
  }
  steps.push(`Notification Stripe ${notification.eventId} reçue par le webhook : ${notification.detail ?? notification.outcome}.`);
  return notification.eventId;
}

/* ------------------------------------------------------------------ Vérification */

async function verify(key: LabScenarioKey, mode: LabRun["mode"], booking: LabBooking, steps: string[]): Promise<LabRun> {
  const sql = db();
  const [state] = await sql<{ status: BookingStatus; reviewReason: string | null }[]>`
    select status, review_reason as "reviewReason" from public.bookings where id = ${booking.id}`;
  const [events] = await sql<{ maxDeliveries: number; toPaid: number }[]>`
    select coalesce(max(e.delivery_count), 0)::int as "maxDeliveries",
           (select count(*)::int from public.audit_logs a
             where a.entity_type = 'booking' and a.entity_id = ${booking.id} and a.to_status = 'paid') as "toPaid"
      from public.payment_events e where e.booking_id = ${booking.id} and e.type = 'payment_intent.succeeded'`;
  const status = state!.status;
  const expected: Record<Exclude<LabScenarioKey, "orphan">, boolean> = {
    paid: status === "paid",
    browser_closed: status === "paid",
    failed: status === "payment_failed",
    duplicate: status === "paid" && events!.maxDeliveries === 3 && events!.toPaid === 1,
    mismatch: status === "needs_review",
  };
  const passed = expected[key as Exclude<LabScenarioKey, "orphan">];
  const label = statusLabel(status);
  const details =
    key === "duplicate"
      ? ` ; notification reçue ${events!.maxDeliveries} fois, ${events!.toPaid} passage à « Payée »`
      : key === "mismatch" && state!.reviewReason
        ? ` (${state!.reviewReason})`
        : "";
  return {
    key,
    mode,
    reference: booking.reference,
    steps,
    passed,
    verdict: `${passed ? "Conforme" : "Non conforme"} : statut final « ${label} »${details}.`,
  };
}

async function verifyOrphan(key: LabScenarioKey, mode: LabRun["mode"], steps: string[], eventId: string | null): Promise<LabRun> {
  const [row] = eventId
    ? await db()<{ outcome: string; bookingId: string | null }[]>`
        select outcome, booking_id as "bookingId" from public.payment_events where provider_event_id = ${eventId}`
    : [];
  const [existing] = await db()<{ count: number }[]>`select count(*)::int as count from public.bookings where reference = ${ORPHAN_REFERENCE}`;
  const passed = row?.outcome === "orphan" && row.bookingId === null && existing!.count === 0;
  return {
    key,
    mode,
    reference: null,
    steps,
    passed,
    verdict: passed
      ? "Conforme : notification conservée « Sans réservation », aucune réservation créée ni modifiée."
      : `Non conforme : ${row ? `résultat « ${row.outcome} »` : "notification non reçue"}.`,
  };
}

const statusLabel = (s: BookingStatus) => bookingStatusMeta[s].label;
const formatEuros = (cents: number) => formatMoney(cents, { compact: true });
