"use client";

import { ArrowLeftRight, CalendarDays, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { searchQuerySchema, searchQueryToParams, toSearchQuery } from "@/modules/search/domain/query";
import type { CabinClass, PassengerCounts, SearchQuery } from "@/modules/flights/domain/types";
import { cn } from "@/lib/cn";
import { addDays, formatDay } from "@/shared/format";
import { AirportCombobox } from "./airport-combobox";
import { PassengersPicker } from "./passengers-picker";
import { tile, tileError, tileLabel, tileValue } from "./tile";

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
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5" aria-label="Rechercher un vol">
      <div
        className="flex w-fit items-center gap-1 rounded-full bg-subtle p-1 ring-1 ring-line ring-inset"
        role="radiogroup"
        aria-label="Type de voyage"
      >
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
              "rounded-full px-4 py-1.5 text-[13.5px] font-medium transition-[background-color,color,box-shadow] duration-200",
              roundTrip === t.id ? "bg-surface text-ink shadow-[0_1px_3px_rgb(12_26_43/0.12)]" : "text-ink-3 hover:text-ink",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-12">
        <div className="relative grid gap-3 sm:grid-cols-2 lg:col-span-5">
          <AirportCombobox label="Départ" value={origin} onChange={setOrigin} placeholder="Ville ou aéroport" error={errors.origin} />
          <AirportCombobox
            label="Arrivée"
            value={destination}
            onChange={setDestination}
            placeholder="Où allez-vous ?"
            error={errors.destination}
          />
          <button
            type="button"
            onClick={swap}
            aria-label="Inverser le départ et l'arrivée"
            className="absolute top-8 left-1/2 z-10 hidden size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-line-strong/80 bg-surface text-ink-2 shadow-[0_2px_8px_rgb(12_26_43/0.08)] transition-[color,transform] duration-300 hover:rotate-180 hover:text-ink sm:flex"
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
        <p className="text-[13px] text-ink-3">
          Tarifs comparés entre nos fournisseurs, frais de service inclus. Aucun débit sans votre accord.
        </p>
        <Button type="submit" size="lg" loading={pending} className="sm:min-w-48">
          {!pending && <Search aria-hidden />}
          Rechercher
        </Button>
      </div>
    </form>
  );
}

/** Le calendrier natif s'ouvre au clic sur tout le champ (son icône est remplacée par la nôtre). */
function openPicker(input: HTMLInputElement) {
  try {
    input.showPicker();
  } catch {
    // Navigateur sans showPicker, ou appel refusé : la saisie au clavier reste possible.
  }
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
    <div className="flex flex-col gap-1.5">
      <div className={cn(tile, props.disabled && "border-dashed bg-subtle/60 hover:border-line-strong/80", props.error && tileError)}>
        {props.disabled ? (
          <>
            <span className={tileLabel}>{props.label}</span>
            <span className="mt-1 text-[15.5px] text-ink-3">{props.placeholder}</span>
          </>
        ) : (
          <>
            <label htmlFor={id} className={tileLabel}>
              {props.label}
            </label>
            {/* Date lisible en clair ; le champ natif, invisible, la recouvre et ouvre le calendrier du système. */}
            <span aria-hidden className={cn(tileValue, "pr-6", !props.value && "font-normal text-ink-3")}>
              {props.value ? formatDay(props.value) : "Choisir"}
            </span>
            <input
              id={id}
              type="date"
              value={props.value}
              min={props.min}
              onChange={(e) => props.onChange(e.target.value)}
              onClick={(e) => openPicker(e.currentTarget)}
              aria-invalid={props.error ? true : undefined}
              className="absolute inset-0 size-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:size-full [&::-webkit-calendar-picker-indicator]:cursor-pointer"
            />
            <CalendarDays className="pointer-events-none absolute right-4 bottom-[13px] size-4 text-gold-ink" aria-hidden />
          </>
        )}
      </div>
      {props.error && <p className="text-[13px] font-medium text-danger">{props.error}</p>}
    </div>
  );
}
