"use client";

import { MapPin, Plane } from "lucide-react";
import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { Photo } from "@/components/media/photo";
import { destinationImage } from "@/content/images";
import { airportLabel, findAirport, searchAirports, type Airport } from "@/modules/flights/domain/airports";
import { cn } from "@/lib/cn";
import { segment, segmentError, segmentLabel, segmentValue } from "./tile";

type Props = {
  label: string;
  value: string; // code IATA ou ""
  onChange: (iata: string) => void;
  placeholder?: string;
  error?: string;
  /** Suggestions proposées tant que rien n'est saisi (codes IATA), avec leur titre. */
  featured?: { title: string; codes: string[] };
  className?: string;
};

/** Champ de saisie avec suggestions (motif ARIA « combobox » : clavier, lecteur d'écran). */
export function AirportCombobox({ label, value, onChange, placeholder, error, featured, className }: Props) {
  const id = useId();
  const listId = `${id}-list`;
  const errorId = error ? `${id}-error` : undefined;
  const [text, setText] = useState(value ? airportLabel(value) : "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const [syncedValue, setSyncedValue] = useState(value);
  if (value !== syncedValue) {
    // Valeur changée de l'extérieur (inversion départ/arrivée) : on resynchronise le texte.
    setSyncedValue(value);
    setText(value ? airportLabel(value) : "");
  }

  // Rien de saisi (ou la valeur déjà choisie) : les suggestions mises en avant ; sinon, la recherche.
  const query = text.includes("(") ? "" : text.trim();
  const showFeatured = open && query === "" && Boolean(featured);
  const suggestions = useMemo<Airport[]>(() => {
    if (!open) return [];
    if (query) return searchAirports(query, 7);
    return featured ? featured.codes.flatMap((c) => findAirport(c) ?? []) : [];
  }, [open, query, featured]);
  const expanded = open && suggestions.length > 0;

  function select(iata: string) {
    onChange(iata);
    setSyncedValue(iata);
    setText(airportLabel(iata));
    setOpen(false);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, Math.max(suggestions.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && expanded && suggestions[active]) {
      e.preventDefault();
      select(suggestions[active].iata);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const selected = value ? findAirport(value) : undefined;

  return (
    <div className={cn(segment, error && segmentError, className)} data-open={expanded || undefined}>
      <label htmlFor={id} className={cn(segmentLabel, "cursor-text")}>
        {label}
      </label>
      <input
        id={id}
        role="combobox"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={expanded && suggestions[active] ? `${id}-opt-${active}` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(0);
          if (value) onChange("");
        }}
        onFocus={(e) => {
          e.target.select();
          setActive(0);
          setOpen(true);
        }}
        onBlur={() => {
          // Laisse le clic sur une suggestion aboutir avant de fermer.
          setTimeout(() => setOpen(false), 120);
          if (!value) {
            const exact = searchAirports(text, 1)[0];
            if (exact && text.trim().length >= 3 && exact.iata === text.trim().toUpperCase()) select(exact.iata);
          }
        }}
        onKeyDown={onKeyDown}
        className={cn(segmentValue, value && "font-medium text-ink")}
      />
      {selected && !open && <span className="sr-only">{`${selected.name}, ${selected.country}`}</span>}
      {error && (
        <span id={errorId} className="sr-only">
          {error}
        </span>
      )}

      {expanded && (
        <div className="absolute top-[calc(100%+10px)] left-0 z-40 w-[min(calc(100vw-2.5rem),26rem)] animate-rise-in overflow-hidden rounded-[20px] bg-surface p-2 shadow-float ring-1 ring-line">
          {showFeatured && <p className="px-3 pt-2 pb-1.5 text-[12px] font-semibold text-ink-3">{featured!.title}</p>}
          <ul
            id={listId}
            role="listbox"
            aria-label={showFeatured ? featured!.title : label}
            className="flex max-h-[22rem] flex-col overflow-y-auto"
          >
            {suggestions.map((a, i) => {
              const image = showFeatured ? destinationImage(a.iata) : undefined;
              return (
                <li
                  key={a.iata}
                  id={`${id}-opt-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => select(a.iata)}
                  onMouseEnter={() => setActive(i)}
                  className={cn("flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2", i === active && "bg-subtle")}
                >
                  <span className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-sky-soft text-sky-ink">
                    {image ? (
                      <Photo image={image} sizes="44px" decorative />
                    ) : a.isCity ? (
                      <MapPin className="size-[18px]" aria-hidden />
                    ) : (
                      <Plane className="size-[18px]" aria-hidden />
                    )}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[14.5px] font-semibold text-ink">
                      {a.city}
                      {a.isCity && !showFeatured && <span className="font-normal text-ink-3"> · tous les aéroports</span>}
                    </span>
                    <span className="truncate text-[13px] text-ink-3">{a.isCity ? a.country : `${a.name} · ${a.country}`}</span>
                  </span>
                  <span className="tabular rounded-md bg-subtle px-1.5 py-1 text-[11.5px] font-semibold tracking-[0.06em] text-ink-2">
                    {a.iata}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
