import postgres from "postgres";

/** Base dédiée aux tests d'intégration, recréée à chaque exécution (tests/support/integration-setup.ts). */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? `postgres://postgres@127.0.0.1:${process.env.LOCAL_PG_PORT ?? "54329"}/travel_test`;

export const sql = postgres(TEST_DATABASE_URL, { max: 6, onnotice: () => {}, transform: { undefined: null } });

let counter = 0;

/** Réservation de test, insérée directement (comme le ferait l'agence). */
export async function createBooking(opts: { amountCents: number; channel?: "b2c" | "agency"; status?: string; email?: string } ) {
  counter += 1;
  const [row] = await sql<{ id: string; reference: string }[]>`
    insert into public.bookings (channel, customer_name, customer_email, status, amount_cents, expires_at)
    values (${opts.channel ?? "agency"}, ${`Client test ${counter}`}, ${opts.email ?? null}, ${opts.status ?? "pending_payment"},
            ${opts.amountCents}, now() + interval '2 hours')
    returning id, reference`;
  return row!;
}

export type EventInput = {
  provider?: "stripe" | "simulator";
  eventId: string;
  type: string;
  bookingId?: string | null;
  reference?: string | null;
  sessionId?: string | null;
  paymentIntentId?: string | null;
  amountCents?: number | null;
  currency?: string | null;
  failureReason?: string | null;
};

export async function applyEvent(e: EventInput) {
  const [row] = await sql<{ outcome: string; detail: string; booking_id: string | null; booking_status: string | null; duplicate: boolean }[]>`
    select * from app.apply_payment_event(
      ${e.provider ?? "stripe"}, ${e.eventId}, ${e.type}, ${sql.json({ id: e.eventId, type: e.type })},
      ${e.bookingId ?? null}::uuid, ${e.reference ?? null}, ${e.sessionId ?? null}, ${e.paymentIntentId ?? null},
      ${e.amountCents ?? null}, ${e.currency ?? "eur"}, ${e.failureReason ?? null})`;
  return row!;
}

/** Ouvre une tentative puis simule la création de la session chez le prestataire. */
export async function openCheckout(bookingId: string, sessionId: string) {
  const [attempt] = await sql<{ payment_id: string; reused: boolean; superseded_session_id: string | null }[]>`
    select * from app.begin_payment_attempt(${bookingId}, 'stripe')`;
  await sql`
    update public.payments set status = 'open', checkout_session_id = ${sessionId},
           checkout_url = ${`https://checkout.stripe.test/${sessionId}`}, expires_at = now() + interval '30 minutes'
     where id = ${attempt!.payment_id}`;
  return attempt!;
}

export async function bookingStatus(id: string) {
  const [row] = await sql<{ status: string; review_reason: string | null }[]>`select status, review_reason from public.bookings where id = ${id}`;
  return row!;
}
