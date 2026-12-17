import "server-only";
import type { CurrentUser } from "@/modules/auth";
import type { ActivityItem } from "@/modules/backoffice/application/queries";
import type { OfferSnapshot } from "@/modules/booking";
import { withUser } from "@/shared/db";
import type { RequestFilter, TravelRequestStatus } from "../domain/requests";

/**
 * Lectures de l'espace entreprise, TOUTES sous la session de l'utilisateur (`withUser`) :
 * c'est la RLS qui borne chaque requête à son entreprise, et à ses propres demandes pour un collaborateur.
 * Aucune condition « org_id = … » n'est nécessaire ici pour l'isolation ; celles qui figurent servent le filtre affiché.
 */
const sessionOf = (user: CurrentUser) => ({ id: user.id, email: user.email });

export type RequestListItem = {
  id: string;
  reference: string;
  status: TravelRequestStatus;
  requesterId: string;
  requesterName: string;
  travelerName: string;
  route: { origin: string; destination: string; departureDate: string; returnDate: string | null };
  totalCents: number;
  previousTotalCents: number | null;
  createdAt: Date;
  updatedAt: Date;
};

const listColumns = (tx: Parameters<Parameters<typeof withUser>[1]>[0]) => tx`
  t.id, t.reference, t.status, t.requester_id as "requesterId", p.full_name as "requesterName",
  (t.traveler ->> 'givenName') || ' ' || (t.traveler ->> 'familyName') as "travelerName",
  jsonb_build_object('origin', t.offer_snapshot #>> '{query,origin}', 'destination', t.offer_snapshot #>> '{query,destination}',
                     'departureDate', t.offer_snapshot #>> '{query,departureDate}', 'returnDate', t.offer_snapshot #>> '{query,returnDate}') as route,
  t.total_cents as "totalCents", t.previous_total_cents as "previousTotalCents", t.created_at as "createdAt", t.updated_at as "updatedAt"`;

export async function listRequests(user: CurrentUser, filter: RequestFilter) {
  return withUser(sessionOf(user), async (tx) => {
    const where =
      filter === "mine"
        ? tx`t.requester_id = ${user.id}`
        : filter === "to_decide"
          ? tx`t.status = 'pending_approval' and t.requester_id <> ${user.id}`
          : tx`true`;
    const items = await tx<RequestListItem[]>`
      select ${listColumns(tx)}
        from public.travel_requests t join public.profiles p on p.id = t.requester_id
       where ${where}
       order by t.created_at desc
       limit 100`;
    const [counts] = await tx<Record<RequestFilter, number>[]>`
      select count(*) filter (where status = 'pending_approval' and requester_id <> ${user.id})::int as to_decide,
             count(*) filter (where requester_id = ${user.id})::int as mine,
             count(*)::int as "all"
        from public.travel_requests`;
    return { items, counts: counts! };
  });
}

export type RequestDetail = RequestListItem & {
  traveler: { title: "mr" | "ms" | "mrs"; givenName: string; familyName: string; bornOn: string };
  justification: string;
  offerSnapshot: OfferSnapshot;
  providerAmountCents: number;
  marginCents: number;
  decidedByName: string | null;
  decidedAt: Date | null;
  decisionComment: string | null;
  booking: { id: string; reference: string; status: string } | null;
  invoiceNumber: string | null;
  history: ActivityItem[];
};

/** Une demande invisible pour l'utilisateur (autre entreprise, collègue) renvoie null : la page répond 404. */
export async function loadRequest(user: CurrentUser, reference: string): Promise<RequestDetail | null> {
  return withUser(sessionOf(user), async (tx) => {
    const [row] = await tx<(Omit<RequestDetail, "booking" | "invoiceNumber" | "history"> & { bookingId: string | null })[]>`
      select ${listColumns(tx)}, t.traveler, t.justification, t.offer_snapshot as "offerSnapshot",
             t.provider_amount_cents as "providerAmountCents", t.margin_cents as "marginCents",
             d.full_name as "decidedByName", t.decided_at as "decidedAt", t.decision_comment as "decisionComment",
             t.booking_id as "bookingId"
        from public.travel_requests t
        join public.profiles p on p.id = t.requester_id
        left join public.profiles d on d.id = t.decided_by
       where t.reference = ${reference}`;
    if (!row) return null;
    const { bookingId, ...request } = row;
    // La réservation et la facture ne sont lisibles que par les encadrants (RLS) : absentes sinon.
    const [booking] = bookingId
      ? await tx<{ id: string; reference: string; status: string }[]>`select id, reference, status from public.bookings where id = ${bookingId}`
      : [];
    const [invoice] = bookingId
      ? await tx<{ displayNumber: string }[]>`
          select display_number as "displayNumber" from public.invoices
           where booking_id = ${bookingId} and kind = 'invoice'
             and not exists (select 1 from public.invoices r where r.replaces_invoice_id = invoices.id)`
      : [];
    const history = await tx<ActivityItem[]>`
      select a.id::int, a.occurred_at as "occurredAt", a.actor_type as "actorType", p.full_name as "actorName",
             a.action, a.entity_type as "entityType", ${request.reference}::text as reference,
             a.from_status as "fromStatus", a.to_status as "toStatus", a.severity, a.data
        from public.audit_logs a left join public.profiles p on p.id = a.actor_id
       where a.entity_type = 'travel_request' and a.entity_id = ${request.id}
       order by a.occurred_at desc, a.id desc`;
    return { ...request, booking: booking ?? null, invoiceNumber: invoice?.displayNumber ?? null, history };
  });
}

export type OrgOverview = {
  toDecide: number;
  mine: { total: number; pending: number; approved: number };
  /** Même définition que « Réglé » sur la page des réservations : réservations payées ou confirmées. */
  spending: { settledCents: number; bookings: number } | null;
  recent: RequestListItem[];
};

export async function loadOrgOverview(user: CurrentUser): Promise<OrgOverview> {
  const supervisor = user.orgRole === "manager" || user.orgRole === "org_admin";
  return withUser(sessionOf(user), async (tx) => {
    const [counts] = await tx<{ toDecide: number; total: number; pending: number; approved: number }[]>`
      select count(*) filter (where status = 'pending_approval' and requester_id <> ${user.id})::int as "toDecide",
             count(*) filter (where requester_id = ${user.id})::int as total,
             count(*) filter (where requester_id = ${user.id} and status in ('pending_approval', 'price_changed'))::int as pending,
             count(*) filter (where requester_id = ${user.id} and status in ('approved', 'booked'))::int as approved
        from public.travel_requests`;
    const [spending] = supervisor
      ? await tx<{ settledCents: number; bookings: number }[]>`
          select coalesce(sum(amount_cents), 0)::int as "settledCents", count(*)::int as bookings
            from public.bookings
           where channel = 'b2b' and status in ('paid', 'confirmed')`
      : [];
    const recent = await tx<RequestListItem[]>`
      select ${listColumns(tx)} from public.travel_requests t join public.profiles p on p.id = t.requester_id
       order by t.updated_at desc limit 6`;
    return {
      toDecide: counts!.toDecide,
      mine: { total: counts!.total, pending: counts!.pending, approved: counts!.approved },
      spending: spending ?? null,
      recent,
    };
  });
}

export type MemberItem = {
  membershipId: string;
  userId: string;
  fullName: string;
  email: string;
  role: "org_admin" | "manager" | "collaborator";
  approvalLimitCents: number | null;
  active: boolean;
};

export async function listMembers(user: CurrentUser): Promise<MemberItem[]> {
  return withUser(sessionOf(user), (tx) => tx<MemberItem[]>`
    select m.id as "membershipId", m.user_id as "userId", p.full_name as "fullName", p.email, m.role,
           m.approval_limit_cents as "approvalLimitCents", m.active
      from public.memberships m join public.profiles p on p.id = m.user_id
     order by m.active desc, case m.role when 'org_admin' then 0 when 'manager' then 1 else 2 end, p.full_name`);
}

export type OrgBookingItem = { reference: string; status: string; customerName: string | null; amountCents: number; createdAt: Date; invoiceNumber: string | null; requestReference: string | null };

export async function listOrgBookings(user: CurrentUser): Promise<OrgBookingItem[]> {
  return withUser(sessionOf(user), (tx) => tx<OrgBookingItem[]>`
    select b.reference, b.status, b.customer_name as "customerName", b.amount_cents as "amountCents", b.created_at as "createdAt",
           (select i.display_number from public.invoices i
             where i.booking_id = b.id and i.kind = 'invoice'
               and not exists (select 1 from public.invoices r where r.replaces_invoice_id = i.id)) as "invoiceNumber",
           (select t.reference from public.travel_requests t where t.booking_id = b.id) as "requestReference"
      from public.bookings b
     where b.channel = 'b2b'
     order by b.created_at desc
     limit 100`);
}

/** Réservation de l'entreprise retrouvée après le paiement (retour de Stripe ou du simulateur). */
export async function findRequestByBooking(user: CurrentUser, bookingReference: string): Promise<string | null> {
  return withUser(sessionOf(user), async (tx) => {
    const [row] = await tx<{ reference: string }[]>`
      select t.reference from public.travel_requests t join public.bookings b on b.id = t.booking_id where b.reference = ${bookingReference}`;
    return row?.reference ?? null;
  });
}
