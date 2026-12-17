import type { Metadata } from "next";
import { Plane } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { StatTile } from "@/components/admin/stat-tile";
import { BookingStatusBadge } from "@/components/admin/status-badge";
import { CompanyAccessDenied } from "@/components/b2b/company-access-denied";
import { EmptyState, PageHeader, Skeleton } from "@/components/ui/surfaces";
import { can } from "@/modules/access/permissions";
import { requireUser } from "@/modules/auth";
import { listOrgBookings, type OrgBookingItem } from "@/modules/b2b";
import type { BookingStatus } from "@/modules/booking/domain/status";
import { formatTimestamp, pluralize } from "@/shared/format";
import { formatMoney } from "@/shared/money";

export const metadata: Metadata = { title: "Réservations et dépenses" };

export default function CompanyBookingsPage() {
  return (
    <>
      <PageHeader title="Réservations et dépenses" description="Les voyages réglés par l'entreprise, leur facture, et la demande d'origine." />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <Bookings />
      </Suspense>
    </>
  );
}

const SETTLED = ["paid", "confirmed"];

async function Bookings() {
  const user = await requireUser("/entreprise/reservations");
  if (!user.org || !can(user, "org.spending.read")) return <CompanyAccessDenied reason="Les dépenses de l'entreprise sont réservées aux managers et à l'administrateur." />;
  const items = await listOrgBookings(user);
  const settled = items.filter((b) => SETTLED.includes(b.status));
  const spent = settled.reduce((s, b) => s + b.amountCents, 0);
  const awaiting = items.filter((b) => b.status === "pending_payment" || b.status === "payment_failed");

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="Dépenses réglées" value={formatMoney(spent)} note={`${pluralize(settled.length, "voyage")} payé${settled.length > 1 ? "s" : ""}`} />
        <StatTile label="En attente de paiement" value={formatMoney(awaiting.reduce((s, b) => s + b.amountCents, 0))} note={`${awaiting.length} réservation${awaiting.length > 1 ? "s" : ""} approuvée${awaiting.length > 1 ? "s" : ""}`} />
        <StatTile label="Factures émises" value={String(items.filter((b) => b.invoiceNumber).length)} note="Au nom de l'entreprise" />
      </div>
      {items.length ? (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-line bg-surface md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-subtle/60 text-[12.5px] text-ink-3">
                <tr>
                  <th className="px-5 py-3 font-medium">Réservation</th>
                  <th className="px-5 py-3 font-medium">Voyageur</th>
                  <th className="px-5 py-3 font-medium">Statut</th>
                  <th className="px-5 py-3 font-medium">Facture</th>
                  <th className="px-5 py-3 text-right font-medium">Montant</th>
                </tr>
              </thead>
              <tbody>
                {items.map((b) => (
                  <tr key={b.reference} className="border-b border-line last:border-b-0">
                    <td className="px-5 py-3.5">
                      <RequestLink item={b} />
                      <span className="block text-xs text-ink-3">{formatTimestamp(b.createdAt)}</span>
                    </td>
                    <td className="px-5 py-3.5 text-ink-2">{b.customerName ?? "—"}</td>
                    <td className="px-5 py-3.5">
                      <BookingStatusBadge status={b.status as BookingStatus} />
                    </td>
                    <td className="px-5 py-3.5">
                      <InvoiceLink number={b.invoiceNumber} />
                    </td>
                    <td className="tabular px-5 py-3.5 text-right font-semibold text-ink">{formatMoney(b.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="flex flex-col gap-3 md:hidden">
            {items.map((b) => (
              <li key={b.reference} className="flex flex-col gap-2.5 rounded-xl border border-line bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col">
                    <RequestLink item={b} />
                    <span className="text-[13px] text-ink-2">{b.customerName ?? "—"}</span>
                  </div>
                  <span className="tabular font-semibold text-ink">{formatMoney(b.amountCents)}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <BookingStatusBadge status={b.status as BookingStatus} />
                  <InvoiceLink number={b.invoiceNumber} />
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState icon={Plane} title="Aucune réservation" description="Une demande approuvée, puis réglée par un manager, apparaît ici avec sa facture." />
        </div>
      )}
    </>
  );
}

function RequestLink({ item }: { item: OrgBookingItem }) {
  return item.requestReference ? (
    <Link href={`/entreprise/demandes/${item.requestReference}`} className="tabular font-semibold text-ink hover:text-accent">
      {item.reference} <span className="font-normal text-ink-3">· {item.requestReference}</span>
    </Link>
  ) : (
    <span className="tabular font-semibold text-ink">{item.reference}</span>
  );
}

function InvoiceLink({ number }: { number: string | null }) {
  return number ? (
    <Link href={`/entreprise/factures/${number}`} className="tabular text-[13.5px] font-medium text-accent-ink underline decoration-sky/60 underline-offset-4 hover:decoration-accent">
      {number}
    </Link>
  ) : (
    <span className="text-[13px] text-ink-3">—</span>
  );
}
