import { afterAll, describe, expect, it } from "vitest";
import { applyEvent, bookingStatus, createBooking, openCheckout, sql } from "../support/test-db";

/**
 * Scénarios imposés par l'exercice 2, rejoués contre la vraie fonction SQL `app.apply_payment_event`
 * (docs/03-reservations-et-paiements.md). Chaque test crée sa propre réservation.
 */
afterAll(() => sql.end());

const uid = () => Math.random().toString(36).slice(2, 10);

describe("1. paiement confirmé", () => {
  it("passe la réservation à « Payée », une seule fois, et publie booking.paid", async () => {
    const b = await createBooking({ amountCents: 45_000 });
    await openCheckout(b.id, `cs_${uid()}`);
    const r = await applyEvent({ eventId: `evt_${uid()}`, type: "payment_intent.succeeded", bookingId: b.id, reference: b.reference, paymentIntentId: `pi_${uid()}`, amountCents: 45_000 });
    expect(r).toMatchObject({ outcome: "processed", booking_status: "paid", duplicate: false });
    const [payment] = await sql`select status, amount_received_cents from public.payments where booking_id = ${b.id}`;
    expect(payment).toMatchObject({ status: "succeeded", amount_received_cents: 45_000 });
    const events = await sql`select type from public.domain_events where aggregate_id = ${b.id}`;
    expect(events.map((e) => e.type)).toEqual(["booking.paid"]);
    const history = await sql`select actor_type, from_status, to_status from public.audit_logs where entity_id = ${b.id} and action = 'booking.status_changed'`;
    expect(history).toContainEqual({ actor_type: "provider", from_status: "pending_payment", to_status: "paid" });
  });
});

describe("2. paiement échoué", () => {
  it("passe « Paiement échoué » avec la raison, puis « Payée » après une nouvelle tentative réussie", async () => {
    const b = await createBooking({ amountCents: 32_000 });
    const session = `cs_${uid()}`;
    const pi = `pi_${uid()}`;
    await openCheckout(b.id, session);
    const failed = await applyEvent({ eventId: `evt_${uid()}`, type: "payment_intent.payment_failed", bookingId: b.id, paymentIntentId: pi, amountCents: 32_000, failureReason: "Carte refusée (fonds insuffisants)" });
    expect(failed).toMatchObject({ outcome: "processed", booking_status: "payment_failed" });
    const [payment] = await sql`select status, failure_reason from public.payments where booking_id = ${b.id}`;
    expect(payment).toMatchObject({ status: "failed", failure_reason: "Carte refusée (fonds insuffisants)" });
    const ok = await applyEvent({ eventId: `evt_${uid()}`, type: "payment_intent.succeeded", bookingId: b.id, paymentIntentId: pi, amountCents: 32_000 });
    expect(ok.booking_status).toBe("paid");
  });
});

describe("3. notification reçue plusieurs fois", () => {
  it("n'applique que la première réception et compte les suivantes", async () => {
    const b = await createBooking({ amountCents: 45_000 });
    await openCheckout(b.id, `cs_${uid()}`);
    const event = { eventId: `evt_${uid()}`, type: "payment_intent.succeeded", bookingId: b.id, paymentIntentId: `pi_${uid()}`, amountCents: 45_000 };
    const first = await applyEvent(event);
    const second = await applyEvent(event);
    const third = await applyEvent(event);
    expect(first.duplicate).toBe(false);
    expect([second.duplicate, third.duplicate]).toEqual([true, true]);
    expect(third.detail).toMatch(/3 réceptions/);
    const [stored] = await sql`select delivery_count, outcome from public.payment_events where provider_event_id = ${event.eventId}`;
    expect(stored).toMatchObject({ delivery_count: 3, outcome: "processed" });
    const paidEvents = await sql`select 1 from public.domain_events where aggregate_id = ${b.id} and type = 'booking.paid'`;
    expect(paidEvents).toHaveLength(1);
    const duplicates = await sql`select 1 from public.audit_logs where entity_id = ${b.id} and action = 'payment_event.duplicate'`;
    expect(duplicates).toHaveLength(2);
  });
});

describe("4. montant différent de celui attendu", () => {
  it("met la réservation « À vérifier » avec l'écart, sans la confirmer", async () => {
    const b = await createBooking({ amountCents: 78_000 });
    const r = await applyEvent({ eventId: `evt_${uid()}`, type: "payment_intent.succeeded", reference: b.reference, paymentIntentId: `pi_${uid()}`, amountCents: 70_000 });
    expect(r).toMatchObject({ outcome: "mismatch", booking_status: "needs_review" });
    expect((await bookingStatus(b.id)).review_reason).toBe("Montant reçu 700,00\u00a0€, attendu 780,00\u00a0€");
    // L'argent reçu est quand même enregistré, comme paiement externe
    const [payment] = await sql`select source, status, amount_received_cents from public.payments where booking_id = ${b.id}`;
    expect(payment).toMatchObject({ source: "external", status: "succeeded", amount_received_cents: 70_000 });
    expect(await sql`select 1 from public.domain_events where aggregate_id = ${b.id}`).toHaveLength(0);
  });

  it("traite une devise inattendue comme un écart", async () => {
    const b = await createBooking({ amountCents: 10_000 });
    const r = await applyEvent({ eventId: `evt_${uid()}`, type: "payment_intent.succeeded", bookingId: b.id, paymentIntentId: `pi_${uid()}`, amountCents: 10_000, currency: "usd" });
    expect(r.outcome).toBe("mismatch");
  });
});

describe("5. réservation inexistante", () => {
  it("enregistre la notification comme orpheline, sans erreur", async () => {
    const eventId = `evt_${uid()}`;
    const r = await applyEvent({ eventId, type: "payment_intent.succeeded", reference: "RES-999", paymentIntentId: `pi_${uid()}`, amountCents: 12_000 });
    expect(r).toMatchObject({ outcome: "orphan", booking_id: null });
    const [stored] = await sql`select outcome, booking_reference, booking_id from public.payment_events where provider_event_id = ${eventId}`;
    expect(stored).toMatchObject({ outcome: "orphan", booking_reference: "RES-999", booking_id: null });
    const [log] = await sql`select severity from public.audit_logs where action = 'payment_event.orphan' and data ->> 'event_id' = ${eventId}`;
    expect(log).toMatchObject({ severity: "warning" });
  });
});

describe("6. navigateur fermé avant la confirmation", () => {
  it("confirme par la notification seule ; une session expirée fait expirer une réservation en ligne", async () => {
    const online = await createBooking({ amountCents: 43_000, channel: "b2c" });
    const session = `cs_${uid()}`;
    await openCheckout(online.id, session);
    const expired = await applyEvent({ eventId: `evt_${uid()}`, type: "checkout.session.expired", bookingId: online.id, sessionId: session });
    expect(expired.booking_status).toBe("expired");

    const agency = await createBooking({ amountCents: 45_000, channel: "agency" });
    const agencySession = `cs_${uid()}`;
    await openCheckout(agency.id, agencySession);
    const kept = await applyEvent({ eventId: `evt_${uid()}`, type: "checkout.session.expired", bookingId: agency.id, sessionId: agencySession });
    expect(kept.booking_status).toBe("pending_payment");
  });
});

describe("7. notifications en retard ou dans le désordre", () => {
  it("n'écrase jamais un paiement réussi par un échec arrivé ensuite", async () => {
    const b = await createBooking({ amountCents: 20_000 });
    const pi = `pi_${uid()}`;
    await openCheckout(b.id, `cs_${uid()}`);
    await applyEvent({ eventId: `evt_${uid()}`, type: "payment_intent.succeeded", bookingId: b.id, paymentIntentId: pi, amountCents: 20_000 });
    const late = await applyEvent({ eventId: `evt_${uid()}`, type: "payment_intent.payment_failed", bookingId: b.id, paymentIntentId: pi, failureReason: "Refus" });
    expect(late).toMatchObject({ outcome: "stale", booking_status: "paid" });
  });
});

describe("8. un seul paiement actif par réservation", () => {
  it("réutilise la session encore ouverte (double clic, retour arrière)", async () => {
    const b = await createBooking({ amountCents: 15_000 });
    const first = await openCheckout(b.id, `cs_${uid()}`);
    const [again] = await sql`select * from app.begin_payment_attempt(${b.id}, 'stripe')`;
    expect(again).toMatchObject({ payment_id: first.payment_id, reused: true });
  });

  it("sérialise deux créations simultanées : une seule tentative est ouverte", async () => {
    const b = await createBooking({ amountCents: 15_000 });
    const results = await Promise.allSettled([
      sql`select * from app.begin_payment_attempt(${b.id}, 'stripe')`,
      sql`select * from app.begin_payment_attempt(${b.id}, 'stripe')`,
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(rejected.reason.hint).toBe("in_progress");
    expect(await sql`select 1 from public.payments where booking_id = ${b.id}`).toHaveLength(1);
  });

  it("met « À vérifier » une réservation encaissée deux fois", async () => {
    const b = await createBooking({ amountCents: 15_000 });
    await openCheckout(b.id, `cs_${uid()}`);
    await applyEvent({ eventId: `evt_${uid()}`, type: "payment_intent.succeeded", bookingId: b.id, paymentIntentId: `pi_${uid()}`, amountCents: 15_000 });
    const second = await applyEvent({ eventId: `evt_${uid()}`, type: "payment_intent.succeeded", bookingId: b.id, paymentIntentId: `pi_${uid()}`, amountCents: 15_000 });
    expect(second).toMatchObject({ outcome: "mismatch", booking_status: "needs_review" });
    expect((await bookingStatus(b.id)).review_reason).toMatch(/Double encaissement/);
  });

  it("refuse de payer une réservation déjà payée ou annulée", async () => {
    const b = await createBooking({ amountCents: 15_000, status: "cancelled" });
    await expect(sql`select * from app.begin_payment_attempt(${b.id}, 'stripe')`).rejects.toMatchObject({ hint: "not_payable" });
  });
});

describe("10. traitement en échec", () => {
  it("n'applique rien à moitié : la notification peut être rejouée ensuite", async () => {
    const b = await createBooking({ amountCents: 9_900 });
    await openCheckout(b.id, `cs_${uid()}`);
    const event = { eventId: `evt_${uid()}`, type: "payment_intent.succeeded", bookingId: b.id, paymentIntentId: `pi_${uid()}`, amountCents: 9_900 };
    // Devise trop longue pour la colonne : l'insertion échoue, toute la transaction est annulée
    await expect(applyEvent({ ...event, currency: "euros" })).rejects.toThrow();
    expect(await sql`select 1 from public.payment_events where provider_event_id = ${event.eventId}`).toHaveLength(0);
    expect((await bookingStatus(b.id)).status).toBe("pending_payment");
    expect((await applyEvent(event)).booking_status).toBe("paid");
  });
});
