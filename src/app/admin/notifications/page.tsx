import type { Metadata } from "next";
import { Bell } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/admin/access-denied";
import { FilterTabs } from "@/components/admin/filter-tabs";
import { Pagination } from "@/components/admin/pagination";
import { DeliveryCountBadge, EventOutcomeBadge } from "@/components/admin/status-badge";
import { EmptyState, PageHeader, Skeleton } from "@/components/ui/surfaces";
import { requirePermission } from "@/modules/auth";
import { BOOKINGS_PAGE_SIZE, eventFilters, isEventFilter, listPaymentEvents, type EventFilter } from "@/modules/backoffice/application/queries";
import { eventTypeLabels, providerLabels } from "@/modules/backoffice/domain/history";
import { formatTimestamp } from "@/shared/format";
import { formatMoney } from "@/shared/money";

export const metadata: Metadata = { title: "Notifications de paiement" };

type Props = PageProps<"/admin/notifications">;

export default function NotificationsPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        eyebrow="Agence"
        title="Notifications de paiement"
        description="Chaque notification reçue du prestataire de paiement, une seule fois en base même si elle arrive plusieurs fois. Celles sans réservation ou au montant inattendu sont conservées pour vérification."
      />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <Notifications searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Notifications({ searchParams }: Pick<Props, "searchParams">) {
  const params = await searchParams;
  const filter: EventFilter = isEventFilter(params.filtre) ? params.filtre : "all";
  const page = Math.max(1, Number.parseInt(typeof params.page === "string" ? params.page : "1", 10) || 1);
  const user = await requirePermission("bookings.read_all", "/admin/notifications");
  if (!user) return <AccessDenied />;
  const { items, total, counts } = await listPaymentEvents(user, { filter, page });
  const hrefFor = (f: EventFilter, p = 1) => {
    const sp = new URLSearchParams();
    if (f !== "all") sp.set("filtre", f);
    if (p > 1) sp.set("page", String(p));
    const s = sp.toString();
    return `/admin/notifications${s ? `?${s}` : ""}`;
  };

  return (
    <section className="flex flex-col gap-4">
      <FilterTabs
        label="Filtrer les notifications"
        current={filter}
        tabs={(Object.keys(eventFilters) as EventFilter[]).map((key) => ({ key, label: eventFilters[key].label, count: counts[key], href: hrefFor(key) }))}
      />
      {items.length === 0 ? (
        <div className="rounded-xl bg-surface shadow-card ring-1 ring-line">
          <EmptyState icon={Bell} title="Aucune notification" description="Les notifications apparaissent ici dès qu'un paiement est traité." />
        </div>
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-xl bg-surface shadow-card ring-1 ring-line">
            {items.map((e) => (
              <li key={e.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="text-sm font-medium text-ink">
                    {eventTypeLabels[e.type] ?? e.type}
                    {e.bookingReference && (
                      <>
                        {" · "}
                        {e.bookingExists ? (
                          <Link href={`/admin/reservations/${e.bookingReference}`} className="font-semibold text-accent hover:text-accent-hover">
                            {e.bookingReference}
                          </Link>
                        ) : (
                          <span className="font-semibold text-danger">{e.bookingReference} (inconnue)</span>
                        )}
                      </>
                    )}
                  </p>
                  {e.detail && <p className="text-[13px] text-ink-2">{e.detail}</p>}
                  <p className="tabular text-xs text-ink-3">
                    {e.amountCents !== null && `${formatMoney(e.amountCents)}${e.currency && e.currency !== "EUR" ? ` (${e.currency})` : ""} · `}
                    {providerLabels[e.provider] ?? e.provider} · reçue le {formatTimestamp(e.receivedAt)}
                    {e.deliveryCount > 1 && `, dernière fois le ${formatTimestamp(e.lastReceivedAt)}`}
                  </p>
                  <p className="truncate font-mono text-[11px] text-ink-3">{e.providerEventId}</p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-1.5 sm:justify-end">
                  <DeliveryCountBadge count={e.deliveryCount} />
                  <EventOutcomeBadge outcome={e.outcome} />
                </div>
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={BOOKINGS_PAGE_SIZE} total={total} hrefFor={(p) => hrefFor(filter, p)} />
        </>
      )}
    </section>
  );
}
