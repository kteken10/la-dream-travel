"use client";

import { Moon, Sun, Sunrise, Sunset, type LucideIcon } from "lucide-react";
import { useId } from "react";
import { Checkbox } from "@/components/ui/field";
import { facets, timeWindows, type OfferFilters, type TimeWindow } from "@/modules/search/domain/results";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/shared/money";

type Facets = ReturnType<typeof facets>;

type Props = {
  value: OfferFilters;
  onChange: (next: OfferFilters) => void;
  facets: Facets;
};

const stopOptions = [
  { value: null, label: "Tous" },
  { value: 0, label: "Direct" },
  { value: 1, label: "1 escale max." },
] as const;

/** Moments de la journée : un pictogramme et la plage horaire, plutôt qu'une liste de cases. */
const windowIcons: Record<TimeWindow, LucideIcon> = { night: Moon, morning: Sunrise, afternoon: Sun, evening: Sunset };

/** Panneau de filtres : colonne latérale sur ordinateur, feuille sur mobile (même composant). */
export function ResultsFilters({ value, onChange, facets: f }: Props) {
  const priceId = useId();
  const set = (patch: Partial<OfferFilters>) => onChange({ ...value, ...patch });
  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  const range = f.priceRange;
  const step = 500;
  const sliderMax = range ? Math.ceil(range.max / step) * step : 0;
  const sliderMin = range ? Math.floor(range.min / step) * step : 0;
  const currentMax = value.maxPriceCents ?? sliderMax;
  const fill = sliderMax > sliderMin ? ((currentMax - sliderMin) / (sliderMax - sliderMin)) * 100 : 100;

  return (
    <div className="flex flex-col gap-7">
      <FilterGroup title="Escales">
        <div className="grid grid-cols-3 gap-1 rounded-[14px] bg-subtle p-1" role="radiogroup" aria-label="Escales">
          {stopOptions.map((opt) => {
            const count = opt.value === null ? null : (f.stops.find((s) => s.maxStops === opt.value)?.count ?? 0);
            const checked = value.maxStops === opt.value;
            return (
              <button
                key={opt.label}
                type="button"
                role="radio"
                aria-checked={checked}
                disabled={count === 0}
                onClick={() => set({ maxStops: opt.value })}
                className={cn(
                  "flex flex-col items-center gap-0.5 rounded-[10px] px-1 py-2 text-[12.5px] leading-tight font-semibold transition-[background-color,box-shadow,color] disabled:opacity-40",
                  checked ? "bg-surface text-ink shadow-card ring-1 ring-line" : "text-ink-2 hover:text-ink",
                )}
              >
                <span className="whitespace-nowrap">{opt.label}</span>
                {count !== null && <span className="tabular text-[11.5px] font-normal text-ink-3">{count}</span>}
              </button>
            );
          })}
        </div>
      </FilterGroup>

      {range && range.max > range.min && (
        <FilterGroup title="Budget">
          <label htmlFor={priceId} className="flex items-baseline justify-between text-sm">
            <span className="text-ink-2">Jusqu&apos;à</span>
            <span className="tabular font-bold text-ink">{formatMoney(currentMax, { compact: true })}</span>
          </label>
          <input
            id={priceId}
            type="range"
            min={sliderMin}
            max={sliderMax}
            step={step}
            value={currentMax}
            onChange={(e) => {
              const v = Number(e.target.value);
              set({ maxPriceCents: v >= sliderMax ? null : v });
            }}
            className="range mt-3 w-full"
            style={{ "--fill": `${fill}%` } as React.CSSProperties}
          />
          <div className="tabular mt-1.5 flex justify-between text-xs text-ink-3">
            <span>{formatMoney(sliderMin, { compact: true })}</span>
            <span>{formatMoney(sliderMax, { compact: true })}</span>
          </div>
        </FilterGroup>
      )}

      <FilterGroup title="Départ de l'aller">
        <div className="grid grid-cols-2 gap-2">
          {timeWindows.map((w) => {
            const Icon = windowIcons[w.id];
            const checked = value.departureWindows.includes(w.id);
            const [name, hours] = w.label.replace(")", "").split(" (");
            return (
              <button
                key={w.id}
                type="button"
                aria-pressed={checked}
                onClick={() => set({ departureWindows: toggle<TimeWindow>(value.departureWindows, w.id) })}
                className={cn(
                  "flex flex-col items-start gap-1.5 rounded-[14px] px-3 py-2.5 text-left transition-[background-color,box-shadow]",
                  checked ? "bg-accent-soft ring-2 ring-accent" : "bg-surface ring-1 ring-line hover:ring-line-strong",
                )}
              >
                <Icon className={cn("size-4", checked ? "text-accent" : "text-sky-ink")} aria-hidden />
                <span className="flex flex-col">
                  <span className="text-[13px] font-semibold text-ink">{name}</span>
                  <span className="tabular text-[11.5px] text-ink-3">{hours}</span>
                </span>
              </button>
            );
          })}
        </div>
      </FilterGroup>

      {f.airlines.length > 1 && (
        <FilterGroup title="Compagnies">
          <div className="flex flex-col gap-0.5">
            {f.airlines.map((a) => (
              <label key={a.iata} className="flex cursor-pointer items-center gap-3 rounded-lg py-1.5 text-sm text-ink">
                <Checkbox checked={value.airlines.includes(a.iata)} onChange={() => set({ airlines: toggle(value.airlines, a.iata) })} />
                <span className="flex-1">{a.name}</span>
                <span className="tabular text-xs text-ink-3">dès {formatMoney(a.minCents, { compact: true })}</span>
              </label>
            ))}
          </div>
        </FilterGroup>
      )}
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col">
      <legend className="mb-3 text-[13.5px] font-semibold text-ink">{title}</legend>
      {children}
    </fieldset>
  );
}

export function activeFilterCount(f: OfferFilters): number {
  return (f.maxStops !== null ? 1 : 0) + (f.maxPriceCents !== null ? 1 : 0) + f.departureWindows.length + f.airlines.length;
}
