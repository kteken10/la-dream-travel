import type { Metadata } from "next";
import { ArrowRight, Bell } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/admin/access-denied";
import { HistoryList } from "@/components/admin/history-list";
import { Meter, StatTile } from "@/components/admin/stat-tile";
import { BookingStatusBadge } from "@/components/admin/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { StatusGlyph } from "@/components/ui/status";
import { PageHeader, Skeleton } from "@/components/ui/surfaces";
import { requirePermission } from "@/modules/auth";
import { bookingFilters, loadDashboard, type BookingFilter } from "@/modules/backoffice/application/queries";
import type { StatusBreakdown } from "@/modules/backoffice/domain/collections";
import type { BookingStatus } from "@/modules/booking/domain/status";
import { pluralize } from "@/shared/format";
import { formatMoney } from "@/shared/money";

export const metadata: Metadata = { title: "Tableau de bord" };

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Tableau de bord"
        description="Encaissements et réservations, mis à jour à chaque notification de paiement."
        actions={
          <Link href="/admin/reservations" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            Toutes les réservations
            <ArrowRight aria-hidden />
          </Link>
        }
      />
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </>
  );
}

const filterOf = (status: BookingStatus): BookingFilter =>
  (Object.entries(bookingFilters).find(
    ([key, f]) => key !== "all" && (f.statuses as readonly string[] | null)?.includes(status),
  )?.[0] as BookingFilter) ?? "all";

async function Dashboard() {
  const user = await requirePermission("bookings.read_all", "/admin");
  if (!user) return <AccessDenied />;
  const { collections: c, byStatus, review, events, activity } = await loadDashboard(user);

  return (
    <>
      <section aria-label="Indicateurs d'encaissement" className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <StatTile
            label="Montant total des réservations"
            value={formatMoney(c.totalCents, { compact: true })}
            note={`${pluralize(c.bookingCount, "réservation")}, hors brouillons et abandons`}
          />
          <StatTile
            label="Montant encaissé"
            value={formatMoney(c.collectedCents, { compact: true })}
            note={c.overpaidCents > 0 ? `dont ${formatMoney(c.overpaidCents)} de trop-perçu à rembourser` : "Net des remboursements"}
          />
          <StatTile
            label="Reste à encaisser"
            value={formatMoney(c.remainingCents, { compact: true })}
            note={c.awaitingCount > 0 ? `${pluralize(c.awaitingCount, "réservation")} en attente d'argent` : "Rien en attente"}
          />
        </div>
        <div className="rounded-xl border border-line bg-surface p-5">
          <Meter
            label="Part encaissée"
            value={c.collectedShare}
            caption={`${formatMoney(c.collectedCents)} encaissés sur ${formatMoney(c.totalCents)}`}
          />
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {review.length > 0 && (
            <section className="rounded-xl border border-danger/30 bg-surface">
              <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
                <h2 className="font-semibold text-ink">À vérifier</h2>
                <Link href="/admin/reservations?filtre=review" className="text-sm font-medium text-accent hover:text-accent-hover">
                  Tout voir
                </Link>
              </div>
              <ul className="divide-y divide-line">
                {review.map((b) => (
                  <li key={b.reference}>
                    <Link href={`/admin/reservations/${b.reference}`} className="flex flex-col gap-0.5 px-5 py-3 hover:bg-subtle/60">
                      <span className="flex items-center justify-between gap-3 text-sm">
                        <span className="font-semibold text-ink">
                          {b.reference} <span className="font-normal text-ink-2">· {b.customerName ?? "Client"}</span>
                        </span>
                        <span className="tabular text-ink">{formatMoney(b.amountCents)}</span>
                      </span>
                      <span className="text-[13px] text-danger">{b.reason ?? "Anomalie à examiner"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <StatusTable rows={byStatus} total={c.totalCents} count={c.bookingCount} />

          <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold text-ink">Notifications de paiement</h2>
              <Link href="/admin/notifications" className="text-sm font-medium text-accent hover:text-accent-hover">
                Journal
              </Link>
            </div>
            {events.orphan + events.mismatch === 0 ? (
              <p className="flex items-center gap-2 text-sm text-ink-2">
                <StatusGlyph kind="done" />
                Aucune notification en anomalie.
              </p>
            ) : (
              <Link
                href="/admin/notifications?filtre=attention"
                className="flex items-center gap-2 text-sm font-medium text-danger hover:underline"
              >
                <Bell className="size-4" aria-hidden />
                {pluralize(events.orphan, "notification")} sans réservation, {pluralize(events.mismatch, "écart")} de montant
              </Link>
            )}
            <p className="text-[13px] text-ink-3">
              {events.duplicates > 0
                ? `${pluralize(events.duplicates, "réception")} en double, ignorée${events.duplicates > 1 ? "s" : ""} sans effet.`
                : "Aucune notification reçue en double."}
            </p>
          </section>
        </div>

        <section className="min-w-0 rounded-xl border border-line bg-surface p-5">
          <h2 className="mb-4 font-semibold text-ink">Activité récente</h2>
          {activity.length ? (
            <HistoryList items={activity} showReference />
          ) : (
            <p className="text-sm text-ink-2">Aucune opération pour l&apos;instant.</p>
          )}
        </section>
      </div>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-24 rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  );
}

/**
 * Réservations par statut, sur les mêmes définitions que les indicateurs : les lignes du périmètre
 * totalisent exactement « Montant total des réservations ». Annulées et expirées à part : aucune vente.
 */
function StatusTable({ rows, total, count }: { rows: StatusBreakdown[]; total: number; count: number }) {
  const inScope = rows.filter((r) => r.inScope);
  const outOfScope = rows.filter((r) => !r.inScope);
  const cell = "tabular py-3 text-right";
  const line = (row: StatusBreakdown, muted = false) => (
    <tr key={row.status} className="hover:bg-subtle/60">
      <td className="py-3 pr-2 pl-4 sm:px-5">
        <Link href={`/admin/reservations?filtre=${filterOf(row.status)}`} className={muted ? "rounded-full opacity-75" : "rounded-full"}>
          <BookingStatusBadge status={row.status} />
        </Link>
      </td>
      <td className={`${cell} px-2 sm:px-5 ${muted ? "text-ink-3" : "text-ink"}`}>{row.count}</td>
      <td className={`${cell} pr-4 pl-2 sm:px-5 ${muted ? "text-ink-3" : "text-ink"}`}>
        <span className="whitespace-nowrap">{formatMoney(row.amountCents)}</span>
        {row.inScope && row.refundedCents > 0 && (
          <span className="block text-xs leading-snug text-ink-3">
            <span className="whitespace-nowrap">{formatMoney(row.refundedCents)}</span> remboursés
          </span>
        )}
      </td>
    </tr>
  );
  return (
    <section className="rounded-xl border border-line bg-surface">
      <h2 className="border-b border-line px-5 py-4 font-semibold text-ink">Réservations par statut</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Nombre et montant des réservations par statut, hors brouillons ; le total est celui des indicateurs</caption>
          <thead>
            <tr className="bg-subtle/70 text-left text-[10.5px] tracking-[0.14em] text-ink-3 uppercase">
              <th scope="col" className="py-2.5 pr-2 pl-4 font-medium sm:px-5">
                Statut
              </th>
              <th scope="col" className="px-2 py-2.5 text-right font-medium sm:px-5">
                <span className="sm:hidden">Nb</span>
                <span className="hidden sm:inline">Réservations</span>
              </th>
              <th scope="col" className="py-2.5 pr-4 pl-2 text-right font-medium sm:px-5">
                Montant
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">{inScope.map((r) => line(r))}</tbody>
          <tbody>
            <tr className="border-t border-line-strong bg-subtle/50 font-semibold text-ink">
              <th scope="row" className="py-3 pr-2 pl-4 text-left sm:px-5">
                Total
              </th>
              <td className={`${cell} px-2 sm:px-5`}>{count}</td>
              <td className={`${cell} pr-4 pl-2 whitespace-nowrap sm:px-5`}>{formatMoney(total)}</td>
            </tr>
          </tbody>
          {outOfScope.length > 0 && (
            <tbody className="divide-y divide-line border-t border-line">
              <tr>
                <th scope="rowgroup" colSpan={3} className="px-4 pt-4 pb-1 text-left text-[12.5px] font-medium text-ink-3 sm:px-5">
                  Sans vente, hors indicateurs
                </th>
              </tr>
              {outOfScope.map((r) => line(r, true))}
            </tbody>
          )}
        </table>
      </div>
    </section>
  );
}

