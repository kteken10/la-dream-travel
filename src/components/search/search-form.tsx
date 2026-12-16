"use client";

import { ArrowLeftRight, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { searchQuerySchema, searchQueryToParams, toSearchQuery } from "@/modules/search/domain/query";
import type { CabinClass, PassengerCounts, SearchQuery } from "@/modules/flights/domain/types";
import { cn } from "@/lib/cn";
import { addDays } from "@/shared/format";
import { AirportCombobox } from "./airport-combobox";
import { PassengersPicker } from "./passengers-picker";

type Props = {
  /** Date du jour (AAAA-MM-JJ), fournie par le serveur pour éviter tout écart d'affichage. */
  today: string;
  initial?: Partial<SearchQuery>;
  onSubmitted?: () => void;
};

type Errors = Partial<Record<"origin" | "destination" | "departureDate" | "returnDate" | "adults" | "infants", string>>;

export function SearchForm({ today, initial, onSubmitted }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [roundTrip, setRoundTrip] = useState(initial ? Boolean(initial.returnDate) : true);
  const [origin, setOrigin] = useState(initial?.origin ?? "PAR");
  const [destination, setDestination] = useState(initial?.destination ?? "");
  const [departureDate, setDepartureDate] = useState(initial?.departureDate ?? addDays(today, 21));
  const [returnDate, setReturnDate] = useState(initial?.returnDate ?? addDays(initial?.departureDate ?? addDays(today, 21), 7));
  const [passengers, setPassengers] = useState<PassengerCounts>(initial?.passengers ?? { adults: 1, children: 0, infants: 0 });
  const [cabin, setCabin] = useState<CabinClass>(initial?.cabin ?? "economy");
  const [errors, setErrors] = useState<Errors>({});

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = searchQuerySchema.safeParse({
      origin,
      destination,
      departureDate,
      returnDate: roundTrip ? returnDate : undefined,
      adults: passengers.adults,
      children: passengers.children,
      infants: passengers.infants,
      cabin,
    });
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof Errors;
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    const params = searchQueryToParams(toSearchQuery(parsed.data));
    startTransition(() => {
      router.push(`/vols?${params}`);
      onSubmitted?.();
    });
  }

  function swap() {
    setOrigin(destination);
    setDestination(origin);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4" aria-label="Rechercher un vol">
      <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Type de voyage">
        {[
          { id: true, label: "Aller-retour" },
          { id: false, label: "Aller simple" },
        ].map((t) => (
          <button
            key={t.label}
            type="button"
            role="radio"
            aria-checked={roundTrip === t.id}
            onClick={() => setRoundTrip(t.id)}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
              roundTrip === t.id ? "bg-ink text-ink-inverse" : "text-ink-2 ring-1 ring-line hover:bg-subtle hover:text-ink",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-12">
        <div className="relative grid gap-3 sm:grid-cols-2 lg:col-span-5">
          <AirportCombobox label="Départ" value={origin} onChange={setOrigin} placeholder="Ville ou aéroport" error={errors.origin} />
          <AirportCombobox label="Arrivée" value={destination} onChange={setDestination} placeholder="Où allez-vous ?" error={errors.destination} />
          <button
            type="button"
            onClick={swap}
            aria-label="Inverser le départ et l'arrivée"
            className="absolute top-[26px] left-1/2 z-10 hidden size-8 -translate-x-1/2 items-center justify-center rounded-full border border-line bg-surface text-ink-2 shadow-card hover:border-line-strong hover:text-ink sm:flex"
          >
            <ArrowLeftRight className="size-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:col-span-4">
          <DateField
            label="Aller"
            value={departureDate}
            min={today}
            onChange={(v) => {
              setDepartureDate(v);
              if (returnDate < v) setReturnDate(v);
            }}
            error={errors.departureDate}
          />
          <DateField
            label="Retour"
            value={roundTrip ? returnDate : ""}
            min={departureDate || today}
            onChange={setReturnDate}
            disabled={!roundTrip}
            placeholder="Aller simple"
            error={roundTrip ? errors.returnDate : undefined}
          />
        </div>

        <div className="lg:col-span-3">
          <PassengersPicker
            value={passengers}
            cabin={cabin}
            onChange={setPassengers}
            onCabinChange={setCabin}
            error={errors.adults ?? errors.infants}
          />
        </div>
      </div>

      <div className="flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-[13px] text-ink-3">Tarifs comparés entre nos fournisseurs, frais de service inclus.</p>
        <Button type="submit" size="lg" loading={pending} className="sm:min-w-48">
          {!pending && <Search aria-hidden />}
          Rechercher
        </Button>
      </div>
    </form>
  );
}

function DateField(props: {
  label: string;
  value: string;
  min: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  placeholder?: string;
  error?: string;
}) {
  const id = `date-${props.label}`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-semibold tracking-wide text-ink-3 uppercase">
        {props.label}
      </label>
      {props.disabled ? (
        <div className="flex h-12 items-center rounded-md border border-dashed border-line px-3.5 text-[15px] text-ink-3">{props.placeholder}</div>
      ) : (
        <input
          id={id}
          type="date"
          value={props.value}
          min={props.min}
          onChange={(e) => props.onChange(e.target.value)}
          aria-invalid={props.error ? true : undefined}
          className={cn(
            "tabular h-12 w-full rounded-md border border-line bg-surface px-3 text-[15px] font-medium text-ink hover:border-line-strong focus-visible:border-accent focus-visible:ring-3 focus-visible:ring-accent/15 focus-visible:outline-none",
            props.error && "border-danger",
          )}
        />
      )}
      {props.error && <p className="text-[13px] font-medium text-danger">{props.error}</p>}
    </div>
  );
}
