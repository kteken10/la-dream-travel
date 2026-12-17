"use client";

import { Minus, Plus } from "lucide-react";
import { useId } from "react";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cabinLabels, type CabinClass, type PassengerCounts } from "@/modules/flights/domain/types";
import { cn } from "@/lib/cn";
import { segment, segmentError, segmentLabel, segmentValue } from "./tile";

type Props = {
  value: PassengerCounts;
  cabin: CabinClass;
  onChange: (value: PassengerCounts) => void;
  onCabinChange: (cabin: CabinClass) => void;
  error?: string;
  className?: string;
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

export function PassengersPicker({ value, cabin, onChange, onCabinChange, error, className }: Props) {
  const id = useId();
  const total = value.adults + value.children + value.infants;
  const bounds = (key: keyof PassengerCounts) => ({
    min: key === "adults" ? 1 : 0,
    max: key === "infants" ? value.adults : 9 - total + value[key],
  });

  return (
    <div className={cn("flex", className)}>
      <Popover>
        <PopoverTrigger
          aria-labelledby={`${id}-label ${id}-value`}
          className={cn(
            segment,
            "focus-visible:outline-none data-[state=open]:bg-surface data-[state=open]:shadow-raised data-[state=open]:ring-1 data-[state=open]:ring-line",
            error && segmentError,
          )}
        >
          <span className={segmentLabel} id={`${id}-label`}>
            Voyageurs et classe
          </span>
          <span className={cn(segmentValue, "flex items-center gap-1.5")} id={`${id}-value`}>
            <span className="truncate">
              <span className="font-medium text-ink">{summarizePassengers(value)}</span> · {cabinLabels[cabin]}
            </span>
          </span>
        </PopoverTrigger>
        <PopoverContent align="end" sideOffset={10} aria-label="Voyageurs et classe" className="rounded-[20px] p-5">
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
                      className="flex size-9 items-center justify-center rounded-full border border-line-strong text-ink transition-colors hover:border-accent hover:bg-accent-soft disabled:border-line disabled:text-ink-3 disabled:opacity-50 disabled:hover:bg-transparent"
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
                      className="flex size-9 items-center justify-center rounded-full border border-line-strong text-ink transition-colors hover:border-accent hover:bg-accent-soft disabled:border-line disabled:text-ink-3 disabled:opacity-50 disabled:hover:bg-transparent"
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
          <Button asChild size="sm" className="mt-4 w-full">
            <PopoverClose>Valider</PopoverClose>
          </Button>
        </PopoverContent>
      </Popover>
    </div>
  );
}
