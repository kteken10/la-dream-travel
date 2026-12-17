import "server-only";
import type { CurrentUser } from "@/modules/auth";
import type { BookingStatus } from "@/modules/booking/domain/status";
import { cityName } from "@/modules/flights/domain/airports";
import { withUser, type Tx } from "@/shared/db";
import { summarizeCollections, type CollectionRow, type CollectionSummary } from "../domain/collections";

/**
 * Lectures du back-office. Toutes passent par `withUser` : la RLS de la base vérifie, en plus du serveur,
 * que le compte appartient bien au personnel de l'agence.
 */

const sessionOf = (user: CurrentUser) => ({ id: user.id, email: user.email });

/** Filtres de la liste des réservations, regroupés comme un agent les pense. */
export const bookingFilters = {
  all: { label: "Toutes", statuses: null },
  awaiting: { label: "En attente", statuses: ["pending_payment", "payment_failed"] },
  paid: { label: "Payées", statuses: ["paid", "confirmed"] },
  review: { label: "À vérifier", statuses: ["needs_review"] },
  refunded: { label: "Remboursées", statuses: ["partially_refunded", "refunded"] },
  closed: { label: "Clôturées", statuses: ["expired", "cancelled"] },
} as const satisfies Record<string, { label: string; statuses: readonly BookingStatus[] | null }>;
export type BookingFilter = keyof typeof bookingFilters;
export const isBookingFilter = (v: unknown): v is BookingFilter => typeof v === "string" && v in bookingFilters;

/* ------------------------------------------------------------------ Tableau de bord */

export type ActivityItem = {
  id: number;
  occurredAt: Date;
  actorType: string;
  actorName: string | null;
  action: string;
  entityType: string;
  reference: string | null;
  fromStatus: string | null;
  toStatus: string | null;
  severity: "info" | "warning" | "error";
  data: Record<string, unknown>;
};

export type DashboardData = {
  collections: CollectionSummary;
  byStatus: { status: BookingStatus; count: number; amountCents: number }[];
  review: { reference: string; customerName: string | null; reason: string | null; amountCents: number; updatedAt: Date }[];
  events: { orphan: number; mismatch: number; duplicates: number };
  activity: ActivityItem[];
};

export async function loadDashboard(user: CurrentUser): Promise<DashboardData> {
  return withUser(sessionOf(user), async (tx) => {
    const money = await tx<CollectionRow[]>`
      select b.status, b.amount_cents as "amountCents",
             coalesce(sum(coalesce(p.amount_received_cents, p.amount_cents))
                        filter (where p.status in ('succeeded', 'partially_refunded', 'refunded')), 0)::int as "receivedCents",
             coalesce(sum(p.refunded_cents), 0)::int as "refundedCents"
        from public.bookings b
        left join public.payments p on p.booking_id = b.id
       group by b.id`;
    const byStatus = await tx<DashboardData["byStatus"]>`
      select status, count(*)::int as count, sum(amount_cents)::float8 as "amountCents"
        from public.bookings where status <> 'draft'
       group by status order by count(*) desc`;
    const review = await tx<DashboardData["review"]>`
      select reference, customer_name as "customerName", review_reason as reason, amount_cents as "amountCents", updated_at as "updatedAt"
        from public.bookings where status = 'needs_review'
       order by updated_at desc limit 5`;
    const [events] = await tx<DashboardData["events"][]>`
      select count(*) filter (where outcome = 'orphan')::int as orphan,
             count(*) filter (where outcome = 'mismatch')::int as mismatch,
             coalesce(sum(delivery_count - 1), 0)::int as duplicates
        from public.payment_events`;
    return {
      collections: summarizeCollections(money),
      byStatus,
      review,
      events: events!,
      activity: await recentActivity(tx, 8),
    };
  });
}

async function recentActivity(tx: Tx, limit: number): Promise<ActivityItem[]> {
  return tx<ActivityItem[]>`
    select a.id::int, a.occurred_at as "occurredAt", a.actor_type as "actorType", p.full_name as "actorName",
           a.action, a.entity_type as "entityType",
           coalesce(a.entity_label, b.reference) as reference,
           a.from_status as "fromStatus", a.to_status as "toStatus", a.severity, a.data
      from public.audit_logs a
      left join public.profiles p on p.id = a.actor_id
      left join public.payments pay on a.entity_type = 'payment' and pay.id = a.entity_id
      left join public.bookings b on b.id = pay.booking_id
     order by a.occurred_at desc, a.id desc
     limit ${limit}`;
}

/* ------------------------------------------------------------------ Liste des réservations */

export type BookingListItem = {
  reference: string;
  channel: "b2c" | "b2b" | "agency";
  customerName: string | null;
  customerEmail: string | null;
  description: string | null;
  route: string | null;
  status: BookingStatus;
  amountCents: number;
  collectedCents: number;
  updatedAt: Date;
};

export type BookingList = { items: BookingListItem[]; total: number; counts: Record<BookingFilter, number> };

const PAGE_SIZE = 20;

export async function listBookings(
  user: CurrentUser,
  { filter, query, page }: { filter: BookingFilter; query: string; page: number },
): Promise<BookingList> {
  const statuses = bookingFilters[filter].statuses;
  const q = query.trim().slice(0, 80);
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return withUser(sessionOf(user), async (tx) => {
    const search = () => (q ? tx`and (b.reference ilike ${like} or b.customer_name ilike ${like} or b.customer_email ilike ${like})` : tx``);
    const rows = await tx<(Omit<BookingListItem, "route"> & { origin: string | null; destination: string | null; total: number })[]>`
      select b.reference, b.channel, b.customer_name as "customerName", b.customer_email as "customerEmail",
             b.description, b.status, b.amount_cents as "amountCents", b.updated_at as "updatedAt",
             b.offer_snapshot #>> '{itinerary,slices,0,origin}' as origin,
             b.offer_snapshot #>> '{itinerary,slices,0,destination}' as destination,
             coalesce((select sum(coalesce(p.amount_received_cents, p.amount_cents) - p.refunded_cents)
                         from public.payments p
                        where p.booking_id = b.id and p.status in ('succeeded', 'partially_refunded', 'refunded')), 0)::int as "collectedCents",
             count(*) over ()::int as total
        from public.bookings b
       where b.status <> 'draft'
         ${statuses ? tx`and b.status = any(${statuses as unknown as string[]})` : tx``}
         ${search()}
       order by b.created_at desc, b.reference desc
       limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`;
    const [counts] = await tx<Record<BookingFilter, number>[]>`
      select count(*)::int as "all",
             count(*) filter (where status in ('pending_payment', 'payment_failed'))::int as awaiting,
             count(*) filter (where status in ('paid', 'confirmed'))::int as paid,
             count(*) filter (where status = 'needs_review')::int as review,
             count(*) filter (where status in ('partially_refunded', 'refunded'))::int as refunded,
             count(*) filter (where status in ('expired', 'cancelled'))::int as closed
        from public.bookings b where b.status <> 'draft' ${search()}`;
    return {
      items: rows.map(({ origin, destination, total, ...r }) => ({
        ...r,
        route: origin && destination ? `${cityName(origin)} → ${cityName(destination)}` : null,
      })),
      total: rows[0]?.total ?? 0,
      counts: counts!,
    };
  });
}

export const BOOKINGS_PAGE_SIZE = PAGE_SIZE;

/* ------------------------------------------------------------------ Détail d'une réservation */

export type BookingDetail = {
  id: string;
  reference: string;
  channel: "b2c" | "b2b" | "agency";
  status: BookingStatus;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  description: string | null;
  amountCents: number;
  providerAmountCents: number | null;
  marginCents: number | null;
  provider: "duffel" | "demo" | null;
  providerBookingReference: string | null;
  reviewReason: string | null;
  priceAcceptedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  offerSnapshot: unknown;
  passengers: { position: number; type: string; title: string; givenName: string; familyName: string; bornOn: string }[];
  payments: {
    id: string;
    attempt: number;
    provider: string;
    source: string;
    status: string;
    amountCents: number;
    amountReceivedCents: number | null;
    refundedCents: number;
    failureReason: string | null;
    checkoutSessionId: string | null;
    checkoutUrl: string | null;
    paymentIntentId: string | null;
    expiresAt: Date | null;
    createdAt: Date;
  }[];
  events: {
    id: number;
    provider: string;
    providerEventId: string;
    type: string;
    outcome: string;
    detail: string | null;
    amountCents: number | null;
    currency: string | null;
    deliveryCount: number;
    receivedAt: Date;
    lastReceivedAt: Date;
  }[];
  history: ActivityItem[];
};

export async function loadBookingDetail(user: CurrentUser, reference: string): Promise<BookingDetail | null> {
  return withUser(sessionOf(user), async (tx) => {
    const [booking] = await tx<Omit<BookingDetail, "passengers" | "payments" | "events" | "history">[]>`
      select id, reference, channel, status, customer_name as "customerName", customer_email as "customerEmail",
             customer_phone as "customerPhone", description, amount_cents as "amountCents",
             provider_amount_cents as "providerAmountCents", margin_cents as "marginCents", provider,
             provider_booking_reference as "providerBookingReference", review_reason as "reviewReason",
             price_accepted_at as "priceAcceptedAt", created_at as "createdAt", updated_at as "updatedAt",
             offer_snapshot as "offerSnapshot"
        from public.bookings where reference = ${reference}`;
    if (!booking) return null;
    const passengers = await tx<BookingDetail["passengers"]>`
      select position, type, title, given_name as "givenName", family_name as "familyName", born_on::text as "bornOn"
        from public.passengers where booking_id = ${booking.id} order by position`;
    const payments = await tx<BookingDetail["payments"]>`
      select id, attempt, provider, source, status, amount_cents as "amountCents", amount_received_cents as "amountReceivedCents",
             refunded_cents as "refundedCents", failure_reason as "failureReason", checkout_session_id as "checkoutSessionId",
             checkout_url as "checkoutUrl", payment_intent_id as "paymentIntentId", expires_at as "expiresAt", created_at as "createdAt"
        from public.payments where booking_id = ${booking.id} order by attempt desc`;
    const events = await tx<BookingDetail["events"]>`
      select id::int, provider, provider_event_id as "providerEventId", type, outcome, detail, amount_cents as "amountCents",
             currency, delivery_count as "deliveryCount", received_at as "receivedAt", last_received_at as "lastReceivedAt"
        from public.payment_events where booking_id = ${booking.id} order by received_at desc, id desc`;
    const history = await tx<ActivityItem[]>`
      select a.id::int, a.occurred_at as "occurredAt", a.actor_type as "actorType", p.full_name as "actorName",
             a.action, a.entity_type as "entityType", ${booking.reference}::text as reference,
             a.from_status as "fromStatus", a.to_status as "toStatus", a.severity, a.data
        from public.audit_logs a
        left join public.profiles p on p.id = a.actor_id
       where (a.entity_type = 'booking' and a.entity_id = ${booking.id})
          or (a.entity_type = 'payment' and a.entity_id in (select id from public.payments where booking_id = ${booking.id}))
          or (a.entity_type = 'refund' and a.entity_id in (select id from public.refunds where booking_id = ${booking.id}))
       order by a.occurred_at desc, a.id desc`;
    return { ...booking, passengers, payments, events, history };
  });
}

/* ------------------------------------------------------------------ Notifications de paiement */

export type EventListItem = {
  id: number;
  provider: string;
  providerEventId: string;
  type: string;
  outcome: string;
  detail: string | null;
  bookingReference: string | null;
  bookingExists: boolean;
  amountCents: number | null;
  currency: string | null;
  deliveryCount: number;
  receivedAt: Date;
  lastReceivedAt: Date;
};

export const eventFilters = {
  all: { label: "Toutes", outcomes: null },
  attention: { label: "À traiter", outcomes: ["orphan", "mismatch"] },
  duplicates: { label: "Reçues plusieurs fois", outcomes: null },
  processed: { label: "Traitées", outcomes: ["processed", "failed"] },
} as const;
export type EventFilter = keyof typeof eventFilters;
export const isEventFilter = (v: unknown): v is EventFilter => typeof v === "string" && v in eventFilters;

export async function listPaymentEvents(user: CurrentUser, { filter, page }: { filter: EventFilter; page: number }) {
  const outcomes = eventFilters[filter].outcomes;
  return withUser(sessionOf(user), async (tx) => {
    const where = tx`where true
      ${outcomes ? tx`and e.outcome = any(${outcomes as unknown as string[]})` : tx``}
      ${filter === "duplicates" ? tx`and e.delivery_count > 1` : tx``}`;
    const rows = await tx<(EventListItem & { total: number })[]>`
      select e.id::int, e.provider, e.provider_event_id as "providerEventId", e.type, e.outcome, e.detail,
             coalesce(b.reference, e.booking_reference) as "bookingReference", (b.id is not null) as "bookingExists",
             e.amount_cents as "amountCents", e.currency, e.delivery_count as "deliveryCount",
             e.received_at as "receivedAt", e.last_received_at as "lastReceivedAt", count(*) over ()::int as total
        from public.payment_events e
        left join public.bookings b on b.id = e.booking_id
        ${where}
       order by e.last_received_at desc, e.id desc
       limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`;
    const [counts] = await tx<Record<EventFilter, number>[]>`
      select count(*)::int as "all",
             count(*) filter (where outcome in ('orphan', 'mismatch'))::int as attention,
             count(*) filter (where delivery_count > 1)::int as duplicates,
             count(*) filter (where outcome in ('processed', 'failed'))::int as processed
        from public.payment_events`;
    return { items: rows.map(({ total, ...r }) => r), total: rows[0]?.total ?? 0, counts: counts! };
  });
}

/* ------------------------------------------------------------------ Marge */

export async function loadPricing(user: CurrentUser) {
  return withUser(sessionOf(user), async (tx) => {
    const [row] = await tx<{ marginBp: number; fixedCents: number; updatedAt: Date | null; updatedBy: string | null }[]>`
      select s.margin_bp as "marginBp", s.margin_fixed_per_pax_cents as "fixedCents", s.updated_at as "updatedAt", p.full_name as "updatedBy"
        from public.pricing_settings s left join public.profiles p on p.id = s.updated_by
       where s.id = 1`;
    if (!row) throw new Error("Réglage de marge absent (npm run db:migrate)");
    return row;
  });
}
