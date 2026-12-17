import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { RequestStatus } from "@/components/b2b/request-status";
import type { RequestListItem } from "@/modules/b2b";
import { cityName } from "@/modules/flights/domain/airports";
import { formatDayFull } from "@/shared/format";
import { formatMoney } from "@/shared/money";

/** Liste de demandes : une ligne lisible d'un coup d'œil (trajet, voyageur, dates, prix, statut). */
export function RequestList({ items, showRequester }: { items: RequestListItem[]; showRequester: boolean }) {
  return (
    <ul className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface">
      {items.map((r) => (
        <li key={r.id} className="border-b border-line last:border-b-0">
          <Link
            href={`/entreprise/demandes/${r.reference}`}
            className="group grid gap-3 px-5 py-4 transition-colors hover:bg-subtle/60 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-6"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <span className="font-semibold text-ink">
                  {cityName(r.route.origin)} → {cityName(r.route.destination)}
                </span>
                <span className="tabular text-[13px] text-ink-3">{r.reference}</span>
              </p>
              <p className="truncate text-[13.5px] text-ink-2">
                {formatDayFull(r.route.departureDate)}
                {r.route.returnDate ? ` – ${formatDayFull(r.route.returnDate)}` : " · aller simple"} · {r.travelerName}
                {showRequester && r.travelerName !== r.requesterName ? ` · demandé par ${r.requesterName}` : ""}
              </p>
            </div>
            <div className="flex items-center justify-between gap-5 sm:justify-end">
              <RequestStatus status={r.status} />
              <span className="tabular w-24 text-right font-semibold text-ink">{formatMoney(r.totalCents)}</span>
              <ArrowRight className="hidden size-4 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-accent sm:block" aria-hidden />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
