"use client";

import { ArrowLeftRight, CircleAlert, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { searchQuerySchema, searchQueryToParams, toSearchQuery } from "@/modules/search/domain/query";
import type { CabinClass, PassengerCounts, SearchQuery } from "@/modules/flights/domain/types";
import { cn } from "@/lib/cn";
import { addDays } from "@/shared/format";
import { AirportCombobox } from "./airport-combobox";
import { DateRangePicker } from "./date-range-picker";
import { PassengersPicker } from "./passengers-picker";

type Props = {
  /** Date du jour (AAAA-MM-JJ), fournie par le serveur pour éviter tout écart d'affichage. */
  today: string;
  initial?: Partial<SearchQuery>;
  onSubmitted?: () => void;
  /** Phrase d'accompagnement sous la barre (accueil) ; absente dans le bandeau des résultats. */
  note?: string;
};

type Errors = Partial<Record<"origin" | "destination" | "departureDate" | "returnDate" | "adults" | "infants", string>>;

/** Départs et destinations proposés avant toute saisie : les grandes villes françaises, puis les destinations phares. */
const departures = { title: "Départs fréquents", codes: ["PAR", "LYS", "MRS", "NCE", "TLS", "BOD"] };
const destinations = { title: "Nos destinations phares", codes: ["CPT", "ZNZ", "MPM", "LIS", "NYC", "RAK"] };

export function SearchForm({ today, initial, onSubmitted, note }: Props) {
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

  const messages = [...new Set(Object.values(errors))];
  const tripTypes = [
    { id: true, label: "Aller-retour" },
    { id: false, label: "Aller simple" },
  ];

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4" aria-label="Rechercher un vol">
      <div className="flex w-fit items-center gap-1 rounded-full bg-subtle p-1" role="radiogroup" aria-label="Type de voyage">
        {tripTypes.map((t) => (
          <button
            key={t.label}
            type="button"
            role="radio"
            aria-checked={roundTrip === t.id}
            onClick={() => setRoundTrip(t.id)}
            className={cn(
              "h-8 rounded-full px-4 text-[13.5px] font-semibold transition-[background-color,color,box-shadow] duration-200",
              roundTrip === t.id ? "bg-surface text-ink shadow-card ring-1 ring-line" : "text-ink-2 hover:text-ink",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Ordinateur : une seule barre découpée en zones. Téléphone et tablette : les mêmes zones, empilées. */}
      <div className="flex flex-col gap-1 rounded-[22px] bg-surface p-1.5 ring-1 ring-line-strong/70 lg:flex-row lg:items-stretch lg:gap-0">
        <div className="relative flex flex-col gap-1 lg:flex-[2.25] lg:flex-row lg:gap-0">
          <AirportCombobox
            label="Départ"
            value={origin}
            onChange={setOrigin}
            placeholder="Ville ou aéroport"
            error={errors.origin}
            featured={departures}
            className="pr-14 lg:min-w-0 lg:flex-1 lg:pr-7"
          />
          <Separator />
          <AirportCombobox
            label="Arrivée"
            value={destination}
            onChange={setDestination}
            placeholder="Où allez-vous ?"
            error={errors.destination}
            featured={destinations}
            className="pr-14 lg:min-w-0 lg:flex-1 lg:pr-4 lg:pl-7"
          />
          <button
            type="button"
            onClick={swap}
            aria-label="Inverser le départ et l'arrivée"
            className="absolute top-1/2 right-3 z-20 flex size-9 -translate-y-1/2 items-center justify-center rounded-full bg-surface text-ink shadow-raised ring-1 ring-line transition-[transform,box-shadow] duration-300 hover:rotate-180 hover:ring-line-strong lg:left-1/2 lg:-translate-x-1/2"
          >
            <ArrowLeftRight className="size-3.5 rotate-90 lg:rotate-0" aria-hidden />
          </button>
        </div>
        <Separator />
        <div className="flex lg:flex-[1.55]">
          <DateRangePicker
            today={today}
            roundTrip={roundTrip}
            departure={departureDate}
            returnDate={returnDate}
            onChange={({ departure, returnDate: ret }) => {
              setDepartureDate(departure);
              setReturnDate(ret);
            }}
            onWantReturn={() => setRoundTrip(true)}
            errors={{ departure: errors.departureDate, returnDate: roundTrip ? errors.returnDate : undefined }}
          />
        </div>
        <Separator />
        <PassengersPicker
          value={passengers}
          cabin={cabin}
          onChange={setPassengers}
          onCabinChange={setCabin}
          error={errors.adults ?? errors.infants}
          className="lg:flex-[1.05]"
        />
        <Button type="submit" size="lg" loading={pending} className="mt-1 h-14 rounded-[16px] lg:mt-0 lg:ml-1.5 lg:h-auto lg:min-w-40 lg:px-7">
          {!pending && <Search aria-hidden />}
          Rechercher
        </Button>
      </div>

      {messages.length > 0 && (
        <ul className="flex flex-col gap-1.5 text-[13.5px] font-medium text-danger" role="alert">
          {messages.map((m) => (
            <li key={m} className="flex items-center gap-2">
              <CircleAlert className="size-4 shrink-0" aria-hidden />
              {m}
            </li>
          ))}
        </ul>
      )}
      {note && <p className="text-[13px] text-ink-3">{note}</p>}
    </form>
  );
}

/** Filet entre deux zones : vertical dans la barre, horizontal dans la pile. */
function Separator() {
  return <span aria-hidden className="mx-4 h-px shrink-0 bg-line lg:mx-0 lg:my-4 lg:h-auto lg:w-px" />;
}
