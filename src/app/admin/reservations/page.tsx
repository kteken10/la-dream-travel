import type { Metadata } from "next";
import { Search, Ticket } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/admin/access-denied";
import { FilterTabs } from "@/components/admin/filter-tabs";
import { Pagination } from "@/components/admin/pagination";
import { BookingStatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { EmptyState, PageHeader, Skeleton } from "@/components/ui/surfaces";
import { requirePermission } from "@/modules/auth";
import {
  BOOKINGS_PAGE_SIZE,
  bookingFilters,
  isBookingFilter,
  listBookings,
  type BookingFilter,
} from "@/modules/backoffice/application/queries";
import { channelLabels } from "@/modules/backoffice/domain/history";
import { formatTimestamp } from "@/shared/format";
import { formatMoney } from "@/shared/money";

export const metadata: Metadata = { title: "Réservations" };

type Props = PageProps<"/admin/reservations">;

export default function BookingsPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader eyebrow="Agence" title="Réservations" description="Toutes les réservations : site, entreprises et agence. Les brouillons n'apparaissent pas." />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <Bookings searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Bookings({ searchParams }: Pick<Props, "searchParams">) {
  const params = await searchParams;
  const filter: BookingFilter = isBookingFilter(params.filtre) ? params.filtre : "all";
  const query = typeof params.q === "string" ? params.q : "";
  const page = Math.max(1, Number.parseInt(typeof params.page === "string" ? params.page : "1", 10) || 1);
  const user = await requirePermission("bookings.read_all", `/admin/reservations`);
  if (!user) return <AccessDenied />;

  const { items, total, counts } = await listBookings(user, { filter, query, page });
  const hrefFor = (next: { filter?: BookingFilter; page?: number }) => {
    const sp = new URLSearchParams();
    const f = next.filter ?? filter;
    if (f !== "all") sp.set("filtre", f);
    if (query) sp.set("q", query);
    if ((next.page ?? 1) > 1) sp.set("page", String(next.page));
    const s = sp.toString();
    return `/admin/reservations${s ? `?${s}` : ""}`;
  };

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs
          label="Filtrer par statut"
          current={filter}
          tabs={(Object.keys(bookingFilters) as BookingFilter[]).map((key) => ({
            key,
            label: bookingFilters[key].label,
            count: counts[key],
            href: hrefFor({ filter: key }),
          }))}
        />
        <form role="search" action="/admin/reservations" className="flex gap-2 lg:w-80">
          {filter !== "all" && <input type="hidden" name="filtre" value={filter} />}
          <label htmlFor="q" className="sr-only">
            Rechercher une réservation
          </label>
          <Input id="q" name="q" type="search" defaultValue={query} placeholder="Référence, client ou email" className="h-10" />
          <Button type="submit" variant="secondary" size="icon" aria-label="Rechercher" className="size-10">
            <Search aria-hidden />
          </Button>
        </form>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState
            icon={Ticket}
            title="Aucune réservation"
            description={query ? `Rien ne correspond à « ${query} » dans ce filtre.` : "Aucune réservation dans ce filtre."}
          />
        </div>
      ) : (
        <>
          {/* Ordinateur : tableau */}
          <div className="hidden overflow-hidden rounded-xl border border-line bg-surface md:block">
            <table className="w-full text-sm">
              <caption className="sr-only">Réservations, de la plus récente à la plus ancienne</caption>
              <thead className="bg-subtle/70 text-left text-[10.5px] tracking-[0.14em] text-ink-3 uppercase">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">Référence</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Client</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Voyage</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Montant</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Encaissé</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Statut</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Mise à jour</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((b) => (
                  <tr key={b.reference} className="group relative hover:bg-subtle/60">
                    <td className="px-4 py-3">
                      <Link href={`/admin/reservations/${b.reference}`} className="font-semibold text-accent after:absolute after:inset-0 group-hover:text-accent-hover">
                        {b.reference}
                      </Link>
                      <p className="text-xs text-ink-3">{channelLabels[b.channel]}</p>
                    </td>
                    <td className="max-w-52 px-4 py-3">
                      <p className="truncate text-ink">{b.customerName ?? "—"}</p>
                      {b.customerEmail && <p className="truncate text-xs text-ink-3">{b.customerEmail}</p>}
                    </td>
                    <td className="max-w-56 px-4 py-3 text-ink-2">
                      <p className="truncate">{b.route ?? b.description ?? "—"}</p>
                    </td>
                    <td className="tabular px-4 py-3 text-right text-ink">{formatMoney(b.amountCents)}</td>
                    <td className="tabular px-4 py-3 text-right text-ink-2">{b.collectedCents ? formatMoney(b.collectedCents) : "—"}</td>
                    <td className="px-4 py-3">
                      <BookingStatusBadge status={b.status} />
                    </td>
                    <td className="tabular px-4 py-3 whitespace-nowrap text-ink-3">{formatTimestamp(b.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Téléphone : cartes */}
          <ul className="flex flex-col gap-3 md:hidden">
            {items.map((b) => (
              <li key={b.reference}>
                <Link href={`/admin/reservations/${b.reference}`} className="flex flex-col gap-2 rounded-xl bg-surface p-4 shadow-card ring-1 ring-line">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-semibold text-accent">{b.reference}</span>
                    <span className="tabular font-semibold text-ink">{formatMoney(b.amountCents)}</span>
                  </div>
                  <p className="truncate text-sm text-ink">
                    {b.customerName ?? "—"} <span className="text-ink-3">· {channelLabels[b.channel]}</span>
                  </p>
                  {(b.route ?? b.description) && <p className="truncate text-[13px] text-ink-2">{b.route ?? b.description}</p>}
                  <div className="flex items-center justify-between gap-3">
                    <BookingStatusBadge status={b.status} />
                    <span className="text-xs text-ink-3">{formatTimestamp(b.updatedAt)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={BOOKINGS_PAGE_SIZE} total={total} hrefFor={(p) => hrefFor({ page: p })} />
        </>
      )}
    </section>
  );
}
