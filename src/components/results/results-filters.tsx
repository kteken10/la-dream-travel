"use client";

import { useId } from "react";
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
  { value: null, label: "Indifférent" },
  { value: 0, label: "Direct uniquement" },
  { value: 1, label: "1 escale maximum" },
] as const;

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

  return (
    <div className="flex flex-col gap-6">
      <FilterGroup title="Escales">
        {stopOptions.map((opt) => {
          const count = opt.value === null ? null : (f.stops.find((s) => s.maxStops === opt.value)?.count ?? 0);
          return (
            <label key={opt.label} className="flex cursor-pointer items-center gap-2.5 py-1 text-sm text-ink">
              <input
                type="radio"
                name="escales"
                checked={value.maxStops === opt.value}
                onChange={() => set({ maxStops: opt.value })}
                className="size-4 accent-[var(--color-accent)]"
              />
              <span className="flex-1">{opt.label}</span>
              {count !== null && <span className="tabular text-xs text-ink-3">{count}</span>}
            </label>
          );
        })}
      </FilterGroup>

      {range && range.max > range.min && (
        <FilterGroup title="Prix maximum">
          <label htmlFor={priceId} className="flex items-baseline justify-between text-sm">
            <span className="text-ink-2">Jusqu&apos;à</span>
            <span className="tabular font-semibold text-ink">{formatMoney(currentMax, { compact: true })}</span>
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
            className="mt-2 w-full accent-[var(--color-accent)]"
          />
          <div className="tabular mt-1 flex justify-between text-xs text-ink-3">
            <span>{formatMoney(sliderMin, { compact: true })}</span>
            <span>{formatMoney(sliderMax, { compact: true })}</span>
          </div>
        </FilterGroup>
      )}

      <FilterGroup title="Heure de départ (aller)">
        {timeWindows.map((w) => (
          <Checkbox
            key={w.id}
            label={w.label}
            checked={value.departureWindows.includes(w.id)}
            onChange={() => set({ departureWindows: toggle<TimeWindow>(value.departureWindows, w.id) })}
          />
        ))}
      </FilterGroup>

      {f.airlines.length > 1 && (
        <FilterGroup title="Compagnies">
          {f.airlines.map((a) => (
            <Checkbox
              key={a.iata}
              label={a.name}
              hint={`dès ${formatMoney(a.minCents, { compact: true })}`}
              checked={value.airlines.includes(a.iata)}
              onChange={() => set({ airlines: toggle(value.airlines, a.iata) })}
            />
          ))}
        </FilterGroup>
      )}
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col">
      <legend className="mb-3 text-[11px] font-medium tracking-[0.16em] text-ink-3 uppercase">{title}</legend>
      {children}
    </fieldset>
  );
}

function Checkbox({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: () => void }) {
  return (
    <label className={cn("flex cursor-pointer items-center gap-2.5 py-1 text-sm text-ink")}>
      <input type="checkbox" checked={checked} onChange={onChange} className="size-4 rounded-sm accent-[var(--color-accent)]" />
      <span className="flex-1">{label}</span>
      {hint && <span className="tabular text-xs text-ink-3">{hint}</span>}
    </label>
  );
}

export function activeFilterCount(f: OfferFilters): number {
  return (f.maxStops !== null ? 1 : 0) + (f.maxPriceCents !== null ? 1 : 0) + f.departureWindows.length + f.airlines.length;
}
