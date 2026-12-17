"use client";

import { RefreshCw, SearchX, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Alert, EmptyState } from "@/components/ui/surfaces";
import {
  emptyFilters,
  facets,
  filterOffers,
  sortOffers,
  totalDuration,
  type OfferFilters,
  type SortKey,
} from "@/modules/search/domain/results";
import type { SearchResult } from "@/modules/search/domain/view";
import { cn } from "@/lib/cn";
import { formatDuration, formatLocalTime, pluralize } from "@/shared/format";
import { formatMoney } from "@/shared/money";
import { OfferCard } from "./offer-card";
import { ProviderStatuses } from "./provider-statuses";
import { activeFilterCount, ResultsFilters } from "./results-filters";

const PAGE_SIZE = 15;

const sortTabs: { key: SortKey; label: string }[] = [
  { key: "price", label: "Le moins cher" },
  { key: "duration", label: "Le plus rapide" },
  { key: "departure", label: "Le plus tôt" },
];

export function ResultsView({ result, initialAirline = null }: { result: SearchResult; initialAirline?: string | null }) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [sort, setSort] = useState<SortKey>("price");
  // Un lien de scénario ouvre les résultats filtrés sur sa compagnie, si elle figure parmi les offres.
  const [filters, setFilters] = useState<OfferFilters>(() =>
    initialAirline && result.offers.some((o) => o.itinerary.owner.iata === initialAirline)
      ? { ...emptyFilters, airlines: [initialAirline] }
      : emptyFilters,
  );
  const [visible, setVisible] = useState(PAGE_SIZE);
  const expired = useOffersExpired(result.offers.map((o) => o.expiresAt));

  const available = result.offers;
  const f = useMemo(() => facets(available), [available]);
  const filtered = useMemo(() => filterOffers(available, filters), [available, filters]);
  const sorted = useMemo(() => sortOffers(filtered, sort), [filtered, sort]);
  const best = useMemo(
    () => ({
      price: sortOffers(filtered, "price")[0],
      duration: sortOffers(filtered, "duration")[0],
      departure: sortOffers(filtered, "departure")[0],
    }),
    [filtered],
  );

  const failed = result.statuses.filter((s) => s.outcome === "timeout" || s.outcome === "error");
  const filterCount = activeFilterCount(filters);
  const refresh = () => startRefresh(() => router.refresh());
  const updateFilters = (next: OfferFilters) => {
    setFilters(next);
    setVisible(PAGE_SIZE);
  };

  const refreshButton = (
    <Button variant="secondary" size="sm" onClick={refresh} loading={refreshing}>
      {!refreshing && <RefreshCw aria-hidden />}
      Relancer la recherche
    </Button>
  );

  if (available.length === 0) {
    const allFailed = failed.length > 0 && result.statuses.every((s) => s.outcome !== "ok" && s.outcome !== "empty");
    return (
      <div className="flex flex-col gap-4">
        <ProviderStatuses statuses={result.statuses} />
        {allFailed ? (
          <Alert tone="danger" title="Nos fournisseurs ne répondent pas pour le moment" action={refreshButton}>
            {failed.map((s) => s.message).join(" ")} Réessayez dans quelques instants.
          </Alert>
        ) : (
          <div className="rounded-xl bg-surface ring-1 ring-line">
            <EmptyState
              icon={SearchX}
              title="Aucun vol pour ce trajet à cette date"
              description="Essayez d'autres dates ou un aéroport voisin : les disponibilités varient beaucoup d'un jour à l'autre."
            />
          </div>
        )}
      </div>
    );
  }

  const filterPanel = <ResultsFilters value={filters} onChange={updateFilters} facets={f} />;

  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_1fr] lg:gap-12">
      <aside className="hidden lg:block" aria-label="Filtres">
        <div className="sticky top-24 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-ink">Affiner</h2>
            {filterCount > 0 && (
              <button
                type="button"
                onClick={() => updateFilters(emptyFilters)}
                className="text-[13px] font-medium text-ink-2 underline decoration-sky/60 underline-offset-4 hover:text-ink"
              >
                Tout effacer
              </button>
            )}
          </div>
          {filterPanel}
        </div>
      </aside>

      <div className="flex min-w-0 flex-col gap-4">
        <ProviderStatuses statuses={result.statuses} />

        {failed.length > 0 && (
          <Alert tone="warning" title="Résultats partiels">
            {failed.map((s) => s.message).join(" ")} Les offres affichées viennent des autres fournisseurs.
          </Alert>
        )}
        {expired && (
          <Alert tone="info" title="Ces tarifs datent un peu" action={refreshButton}>
            Certaines offres ont dépassé leur durée de validité. Le prix sera de toute façon revérifié avant le paiement.
          </Alert>
        )}

        <div
          role="radiogroup"
          aria-label="Trier les vols"
          className="grid grid-cols-3 gap-1 rounded-[18px] bg-subtle p-1.5"
        >
          {sortTabs.map((tab) => {
            const offer = best[tab.key];
            const value = !offer
              ? "–"
              : tab.key === "price"
                ? formatMoney(offer.totalCents, { compact: true })
                : tab.key === "duration"
                  ? formatDuration(totalDuration(offer))
                  : formatLocalTime(offer.itinerary.slices[0]!.departingAt);
            const active = sort === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSort(tab.key)}
                className={cn(
                  "flex flex-col items-start gap-1 rounded-xl px-3 py-3 text-left transition-[background-color,box-shadow] duration-200 sm:px-5",
                  active ? "bg-surface shadow-card ring-1 ring-line" : "hover:bg-white/70",
                )}
              >
                <span className={cn("text-[12px] font-semibold sm:text-[13px]", active ? "text-accent" : "text-ink-3")}>
                  {tab.label}
                </span>
                <span className={cn("tabular text-[15px] font-bold sm:text-[19px]", active ? "text-ink" : "text-ink-2")}>{value}</span>
                {/* Durée cumulée des trajets : sans cette précision, 23 h 50 surprend à côté d'un direct de 11 h 55. */}
                {tab.key === "duration" && offer && offer.itinerary.slices.length > 1 && (
                  <span className="-mt-0.5 text-[11.5px] text-ink-3 sm:text-[12px]">aller + retour</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-ink-2" aria-live="polite">
            <span className="font-semibold text-ink">{pluralize(sorted.length, "vol")}</span>
            {sorted.length !== available.length && <> sur {available.length}</>}
            <span className="hidden sm:inline"> · frais de service inclus</span>
          </p>
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="secondary" size="sm" className="lg:hidden">
                <SlidersHorizontal aria-hidden />
                Filtres{filterCount > 0 && ` (${filterCount})`}
              </Button>
            </DialogTrigger>
            <DialogContent
              title="Filtres"
              footer={
                <>
                  <Button variant="ghost" onClick={() => updateFilters(emptyFilters)} disabled={filterCount === 0}>
                    Tout effacer
                  </Button>
                  <DialogClose asChild>
                    <Button>Voir {pluralize(sorted.length, "vol")}</Button>
                  </DialogClose>
                </>
              }
            >
              {filterPanel}
            </DialogContent>
          </Dialog>
        </div>

        {sorted.length === 0 ? (
          <div className="rounded-xl bg-surface ring-1 ring-line">
            <EmptyState
              icon={SlidersHorizontal}
              title="Aucun vol ne correspond à ces filtres"
              description={`${pluralize(available.length, "vol est disponible", "vols sont disponibles")} pour ce trajet.`}
              action={
                <Button variant="secondary" size="sm" onClick={() => updateFilters(emptyFilters)}>
                  Effacer les filtres
                </Button>
              }
            />
          </div>
        ) : (
          <ol className="flex flex-col gap-4">
            {sorted.slice(0, visible).map((offer, i) => (
              // Les cartes arrivent l'une après l'autre (40 ms d'écart, plafonné) : la liste se lit de haut en bas.
              <li key={offer.id} className="animate-rise-in [animation-fill-mode:both]" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                <OfferCard
                  offer={offer}
                  highlight={
                    offer.id === best.price?.id
                      ? { label: "Le moins cher", tone: "sun" }
                      : offer.id === best.duration?.id
                        ? { label: "Le plus rapide", tone: "sky" }
                        : undefined
                  }
                />
              </li>
            ))}
          </ol>
        )}

        {sorted.length > visible && (
          <Button variant="secondary" className="self-center" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
            Afficher {Math.min(PAGE_SIZE, sorted.length - visible)} vols de plus
          </Button>
        )}
      </div>
    </div>
  );
}

/** Vrai dès que la première offre a dépassé sa durée de validité (calculé côté navigateur uniquement). */
function useOffersExpired(expiries: string[]): boolean {
  // On retient l'échéance constatée : après une nouvelle recherche, l'échéance change et l'avis disparaît.
  const [expiredAt, setExpiredAt] = useState<number | null>(null);
  const earliest = expiries.length ? Math.min(...expiries.map((e) => Date.parse(e))) : null;
  useEffect(() => {
    if (earliest === null) return;
    const delay = Math.max(0, earliest - Date.now());
    const id = setTimeout(() => setExpiredAt(earliest), Math.min(delay, 2 ** 31 - 1));
    return () => clearTimeout(id);
  }, [earliest]);
  return earliest !== null && expiredAt === earliest;
}
