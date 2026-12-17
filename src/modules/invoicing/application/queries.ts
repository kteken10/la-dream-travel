import "server-only";
import type { CurrentUser } from "@/modules/auth";
import { db, withSystem, withUser, type Sql } from "@/shared/db";
import { reconcile, type DocumentCause, type DocumentKind, type Ledger, type Reconciliation } from "../domain/documents";

/**
 * Lectures de la facturation. Les documents se lisent sous la RLS (`withUser`) ; la vérification de la
 * chaîne, réservée au serveur, ne s'exécute qu'après le contrôle du rôle par l'appelant.
 */
const sessionOf = (user: CurrentUser) => ({ id: user.id, email: user.email });
const PAGE_SIZE = 25;

export type DocumentListItem = {
  id: string;
  kind: DocumentKind;
  displayNumber: string;
  issuedAt: Date;
  cause: DocumentCause;
  totalCents: number;
  billToName: string | null;
  bookingReference: string;
  correctsNumber: string | null;
  replacedBy: string | null;
};

export const documentFilters = {
  all: { label: "Tous", kind: null },
  invoices: { label: "Factures", kind: "invoice" },
  credit_notes: { label: "Avoirs", kind: "credit_note" },
} as const;
export type DocumentFilter = keyof typeof documentFilters;
export const isDocumentFilter = (v: unknown): v is DocumentFilter => typeof v === "string" && v in documentFilters;

export async function listDocuments(user: CurrentUser, { filter, page }: { filter: DocumentFilter; page: number }) {
  const kind = documentFilters[filter].kind;
  return withUser(sessionOf(user), async (tx) => {
    const rows = await tx<(DocumentListItem & { total: number })[]>`
      select i.id, i.kind, i.display_number as "displayNumber", i.issued_at as "issuedAt", i.cause,
             i.total_cents as "totalCents", i.bill_to ->> 'name' as "billToName", b.reference as "bookingReference",
             c.display_number as "correctsNumber", r.display_number as "replacedBy", count(*) over ()::int as total
        from public.invoices i
        join public.bookings b on b.id = i.booking_id
        left join public.invoices c on c.id = i.corrects_invoice_id
        left join public.invoices r on r.replaces_invoice_id = i.id
       where ${kind ? tx`i.kind = ${kind}` : tx`true`}
       order by i.issued_at desc, i.series, i.number desc
       limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`;
    const [totals] = await tx<{ all: number; invoices: number; credit_notes: number; invoicedCents: number; creditedCents: number }[]>`
      select count(*)::int as "all",
             count(*) filter (where kind = 'invoice')::int as invoices,
             count(*) filter (where kind = 'credit_note')::int as credit_notes,
             coalesce(sum(total_cents) filter (where kind = 'invoice'), 0)::int as "invoicedCents",
             coalesce(sum(total_cents) filter (where kind = 'credit_note'), 0)::int as "creditedCents"
        from public.invoices`;
    return { items: rows.map(({ total, ...r }) => r), total: rows[0]?.total ?? 0, pageSize: PAGE_SIZE, totals: totals! };
  });
}

/* ------------------------------------------------------------------ Document */

export type DocumentDetail = {
  id: string;
  kind: DocumentKind;
  displayNumber: string;
  series: string;
  year: number;
  issuedAt: Date;
  issuedByName: string | null;
  cause: DocumentCause;
  reason: string | null;
  seller: { name: string; activity?: string; notice?: string };
  billTo: { name?: string; email?: string; organization?: string };
  currency: string;
  totalCents: number;
  prevHash: string | null;
  hash: string;
  booking: { reference: string; status: string; channel: string };
  lines: { position: number; label: string; quantity: number; unitAmountCents: number; totalCents: number }[];
  corrects: { displayNumber: string; totalCents: number } | null;
  replaces: string | null;
  replacedBy: string | null;
  creditNotes: { displayNumber: string; totalCents: number; issuedAt: Date; reason: string | null; cause: DocumentCause }[];
  refund: { amountCents: number; providerRefundId: string | null; reason: string } | null;
};

export async function loadDocument(user: CurrentUser, displayNumber: string): Promise<DocumentDetail | null> {
  return withUser(sessionOf(user), async (tx) => {
    const [doc] = await tx<(Omit<DocumentDetail, "lines" | "creditNotes" | "corrects" | "booking" | "refund"> & {
      bookingId: string; correctsId: string | null; refundId: string | null;
    })[]>`
      select i.id, i.kind, i.display_number as "displayNumber", i.series, i.year, i.issued_at as "issuedAt",
             p.full_name as "issuedByName", i.cause, i.reason, i.seller, i.bill_to as "billTo", i.currency,
             i.total_cents as "totalCents", i.prev_hash as "prevHash", i.hash, i.booking_id as "bookingId",
             i.corrects_invoice_id as "correctsId", i.refund_id as "refundId",
             (select o.display_number from public.invoices o where o.id = i.replaces_invoice_id) as replaces,
             (select o.display_number from public.invoices o where o.replaces_invoice_id = i.id) as "replacedBy"
        from public.invoices i left join public.profiles p on p.id = i.issued_by
       where i.display_number = ${displayNumber}`;
    if (!doc) return null;
    const [booking] = await tx<DocumentDetail["booking"][]>`select reference, status, channel from public.bookings where id = ${doc.bookingId}`;
    const lines = await tx<DocumentDetail["lines"]>`
      select position, label, quantity, unit_amount_cents as "unitAmountCents", total_cents as "totalCents"
        from public.invoice_lines where invoice_id = ${doc.id} order by position`;
    const [corrects] = doc.correctsId
      ? await tx<{ displayNumber: string; totalCents: number }[]>`
          select display_number as "displayNumber", total_cents as "totalCents" from public.invoices where id = ${doc.correctsId}`
      : [];
    const creditNotes = await tx<DocumentDetail["creditNotes"]>`
      select display_number as "displayNumber", total_cents as "totalCents", issued_at as "issuedAt", reason, cause
        from public.invoices where corrects_invoice_id = ${doc.id} order by issued_at`;
    const [refund] = doc.refundId
      ? await tx<NonNullable<DocumentDetail["refund"]>[]>`
          select amount_cents as "amountCents", provider_refund_id as "providerRefundId", reason from public.refunds where id = ${doc.refundId}`
      : [];
    const { bookingId, correctsId, refundId, ...rest } = doc;
    void bookingId; void correctsId; void refundId;
    return { ...rest, booking: booking!, lines, corrects: corrects ?? null, creditNotes, refund: refund ?? null };
  });
}

/* ------------------------------------------------------------------ Intégrité des chaînes */

export type ChainStatus = { series: "F" | "AV"; year: number; documents: number; valid: boolean; firstInvalid: string | null; problem: string | null };

/** Recalcule toutes les chaînes existantes. L'appelant a vérifié la permission `invoices.verify`. */
export async function verifyChains(sql: Sql = db()): Promise<ChainStatus[]> {
  return withSystem({ type: "system", reason: "Vérification des chaînes de documents" }, async (tx) => {
    const counters = await tx<{ series: "F" | "AV"; year: number }[]>`select series, year from public.document_counters order by year desc, series desc`;
    const out: ChainStatus[] = [];
    for (const c of counters) {
      const [row] = await tx<{ documents: number; valid: boolean; first_invalid: string | null; problem: string | null }[]>`
        select * from app.verify_invoice_chain(${c.series}, ${c.year})`;
      out.push({ series: c.series, year: c.year, documents: row!.documents, valid: row!.valid, firstInvalid: row!.first_invalid, problem: row!.problem });
    }
    return out;
  }, sql);
}

/* ------------------------------------------------------------------ Facturation d'une réservation */

export type BookingInvoicing = {
  documents: { id: string; kind: DocumentKind; displayNumber: string; issuedAt: Date; totalCents: number; cause: DocumentCause; reason: string | null; replacedBy: string | null }[];
  refunds: { id: string; paymentId: string; amountCents: number; reason: string; status: "pending" | "succeeded" | "failed"; failureReason: string | null; providerRefundId: string | null; createdAt: Date; creditNote: string | null }[];
  ledger: Ledger;
  reconciliation: Reconciliation;
  /** Facture en vigueur et ce qui peut encore être crédité. */
  current: { id: string; displayNumber: string; creditableCents: number; credited: boolean; replaced: boolean } | null;
};

export async function loadBookingInvoicing(user: CurrentUser, bookingId: string, bookingStatus: string): Promise<BookingInvoicing> {
  return withUser(sessionOf(user), async (tx) => {
    const documents = await tx<BookingInvoicing["documents"]>`
      select i.id, i.kind, i.display_number as "displayNumber", i.issued_at as "issuedAt", i.total_cents as "totalCents", i.cause, i.reason,
             (select r.display_number from public.invoices r where r.replaces_invoice_id = i.id) as "replacedBy"
        from public.invoices i where i.booking_id = ${bookingId} order by i.issued_at, i.series desc`;
    const refunds = await tx<BookingInvoicing["refunds"]>`
      select r.id, r.payment_id as "paymentId", r.amount_cents as "amountCents", r.reason, r.status, r.failure_reason as "failureReason",
             r.provider_refund_id as "providerRefundId", r.created_at as "createdAt",
             (select i.display_number from public.invoices i where i.refund_id = r.id) as "creditNote"
        from public.refunds r where r.booking_id = ${bookingId} order by r.created_at desc`;
    const [ledger] = await tx<Ledger[]>`
      select
        coalesce((select sum(p.amount_received_cents) from public.payments p
                   where p.booking_id = ${bookingId} and p.status in ('succeeded', 'partially_refunded', 'refunded')), 0)::int as "collectedCents",
        coalesce((select sum(p.refunded_cents) from public.payments p where p.booking_id = ${bookingId}), 0)::int as "refundedCents",
        coalesce((select sum(i.total_cents) from public.invoices i where i.booking_id = ${bookingId} and i.kind = 'invoice'), 0)::int as "invoicedCents",
        coalesce((select sum(i.total_cents) from public.invoices i where i.booking_id = ${bookingId} and i.kind = 'credit_note'), 0)::int as "creditedCents"`;

    const live = documents.filter((d) => d.kind === "invoice" && !d.replacedBy).at(-1);
    const creditedOnLive = live
      ? (await tx<{ sum: number }[]>`select coalesce(sum(total_cents), 0)::int as sum from public.invoices where corrects_invoice_id = ${live.id}`)[0]!.sum
      : 0;
    return {
      documents,
      refunds,
      ledger: ledger!,
      reconciliation: reconcile(ledger!, bookingStatus),
      current: live
        ? { id: live.id, displayNumber: live.displayNumber, creditableCents: live.totalCents - creditedOnLive, credited: creditedOnLive > 0, replaced: false }
        : null,
    };
  });
}

/** Réservations dont l'encaissé net diffère du facturé net, hors décisions en attente (docs/04-facturation.md). */
export async function listReconciliationGaps(user: CurrentUser) {
  return withUser(sessionOf(user), (tx) => tx<{ reference: string; status: string; netCollectedCents: number; netInvoicedCents: number }[]>`
    select b.reference, b.status, l.collected - l.refunded as "netCollectedCents", l.invoiced - l.credited as "netInvoicedCents"
      from public.bookings b
      cross join lateral (
        select coalesce((select sum(p.amount_received_cents) from public.payments p
                          where p.booking_id = b.id and p.status in ('succeeded', 'partially_refunded', 'refunded')), 0)::int as collected,
               coalesce((select sum(p.refunded_cents) from public.payments p where p.booking_id = b.id), 0)::int as refunded,
               coalesce((select sum(i.total_cents) from public.invoices i where i.booking_id = b.id and i.kind = 'invoice'), 0)::int as invoiced,
               coalesce((select sum(i.total_cents) from public.invoices i where i.booking_id = b.id and i.kind = 'credit_note'), 0)::int as credited
      ) l
     where b.status <> 'needs_review' and (l.collected - l.refunded) <> (l.invoiced - l.credited)
     order by b.updated_at desc
     limit 20`);
}
