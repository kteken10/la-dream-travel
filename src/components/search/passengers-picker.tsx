"use client";

import { Minus, Plus, Users } from "lucide-react";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cabinLabels, type CabinClass, type PassengerCounts } from "@/modules/flights/domain/types";
import { cn } from "@/lib/cn";
import { tile, tileError, tileLabel } from "./tile";

type Props = {
  value: PassengerCounts;
  cabin: CabinClass;
  onChange: (value: PassengerCounts) => void;
  onCabinChange: (cabin: CabinClass) => void;
  error?: string;
};

const rows: { key: keyof PassengerCounts; label: string; hint: string }[] = [
  { key: "adults", label: "Adultes", hint: "12 ans et plus" },
  { key: "children", label: "Enfants", hint: "2 à 11 ans" },
  { key: "infants", label: "Bébés", hint: "Moins de 2 ans, sur les genoux" },
];

export function summarizePassengers(p: PassengerCounts) {
  const total = p.adults + p.children + p.infants;
  return `${total} voyageur${total > 1 ? "s" : ""}`;
}

export function PassengersPicker({ value, cabin, onChange, onCabinChange, error }: Props) {
  const total = value.adults + value.children + value.infants;
  const bounds = (key: keyof PassengerCounts) => ({
    min: key === "adults" ? 1 : 0,
    max: key === "infants" ? value.adults : 9 - total + value[key],
  });

  return (
    <div className="flex flex-col gap-1.5">
      <Popover>
        <PopoverTrigger
          aria-labelledby="voyageurs-label voyageurs-value"
          className={cn(tile, "focus-visible:outline-none", error && tileError)}
        >
          <span className={tileLabel} id="voyageurs-label">
            Voyageurs et classe
          </span>
          <span className="mt-1 flex w-full items-center gap-2 text-[15.5px] font-medium text-ink" id="voyageurs-value">
            <Users className="size-4 shrink-0 text-gold-ink" aria-hidden />
            <span className="truncate">
              {summarizePassengers(value)} <span className="font-normal text-ink-3">· {cabinLabels[cabin]}</span>
            </span>
          </span>
        </PopoverTrigger>
        <PopoverContent align="end" aria-label="Voyageurs et classe">
          <div className="flex flex-col divide-y divide-line">
            {rows.map(({ key, label, hint }) => {
              const { min, max } = bounds(key);
              return (
                <div key={key} className="flex items-center justify-between gap-4 py-3 first:pt-0">
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-ink">{label}</span>
                    <span className="text-xs text-ink-3">{hint}</span>
                  </div>
                  <div className="flex items-center gap-3" role="group" aria-label={label}>
                    <button
                      type="button"
                      className="flex size-9 items-center justify-center rounded-full border border-line text-ink-2 hover:border-line-strong hover:text-ink disabled:opacity-40"
                      onClick={() => onChange({ ...value, [key]: value[key] - 1 })}
                      disabled={value[key] <= min}
                      aria-label={`Retirer un ${label.toLowerCase().slice(0, -1)}`}
                    >
                      <Minus className="size-4" />
                    </button>
                    <output className="tabular w-5 text-center text-[15px] font-semibold" aria-live="polite">
                      {value[key]}
                    </output>
                    <button
                      type="button"
                      className="flex size-9 items-center justify-center rounded-full border border-line text-ink-2 hover:border-line-strong hover:text-ink disabled:opacity-40"
                      onClick={() => onChange({ ...value, [key]: value[key] + 1 })}
                      disabled={value[key] >= max}
                      aria-label={`Ajouter un ${label.toLowerCase().slice(0, -1)}`}
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                </div>
              );
            })}
            <fieldset className="flex flex-col gap-2 pt-3">
              <legend className="mb-2 text-sm font-medium text-ink">Classe</legend>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(cabinLabels) as CabinClass[]).map((c) => (
                  <label
                    key={c}
                    className={cn(
                      "flex cursor-pointer items-center justify-center rounded-full border px-2 py-2 text-center text-[13px] font-medium transition-colors has-focus-visible:ring-4 has-focus-visible:ring-accent/10",
                      cabin === c
                        ? "border-accent bg-accent text-ink-inverse"
                        : "border-line-strong/80 text-ink-2 hover:border-ink-3/60 hover:text-ink",
                    )}
                  >
                    <input
                      type="radio"
                      name="cabin"
                      value={c}
                      checked={cabin === c}
                      onChange={() => onCabinChange(c)}
                      className="sr-only"
                    />
                    {cabinLabels[c]}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <p className="mt-3 text-xs text-ink-3">9 voyageurs au maximum par réservation.</p>
          <Button asChild variant="secondary" size="sm" className="mt-3 w-full">
            <PopoverClose>Valider</PopoverClose>
          </Button>
        </PopoverContent>
      </Popover>
      {error && <p className="text-[13px] font-medium text-danger">{error}</p>}
    </div>
  );
}
