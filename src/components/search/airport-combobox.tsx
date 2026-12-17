"use client";

import { MapPin, Plane } from "lucide-react";
import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { airportLabel, findAirport, searchAirports } from "@/modules/flights/domain/airports";
import { cn } from "@/lib/cn";
import { tile, tileError, tileLabel, tileValue } from "./tile";

type Props = {
  label: string;
  value: string; // code IATA ou ""
  onChange: (iata: string) => void;
  placeholder?: string;
  icon?: "takeoff" | "landing";
  error?: string;
  autoFocus?: boolean;
};

/** Champ de saisie avec suggestions (motif ARIA « combobox » : clavier, lecteur d'écran). */
export function AirportCombobox({ label, value, onChange, placeholder, error, autoFocus }: Props) {
  const id = useId();
  const listId = `${id}-list`;
  const [text, setText] = useState(value ? airportLabel(value) : "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const [syncedValue, setSyncedValue] = useState(value);
  if (value !== syncedValue) {
    // Valeur changée de l'extérieur (inversion départ/arrivée) : on resynchronise le texte.
    setSyncedValue(value);
    setText(value ? airportLabel(value) : "");
  }

  const suggestions = useMemo(() => (open ? searchAirports(text.includes("(") ? "" : text, 8) : []), [open, text]);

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
    } else if (e.key === "Enter" && open && suggestions[active]) {
      e.preventDefault();
      select(suggestions[active].iata);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const selected = value ? findAirport(value) : undefined;
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className="relative flex flex-col gap-1.5">
      <div className={cn(tile, error && tileError)}>
        <label htmlFor={id} className={tileLabel}>
          {label}
        </label>
        <input
          ref={inputRef}
          id={id}
          role="combobox"
          aria-expanded={open && suggestions.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && suggestions[active] ? `${id}-opt-${active}` : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          autoComplete="off"
          autoFocus={autoFocus}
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
          className={tileValue}
        />
      </div>
      {selected && !open && <span className="sr-only">{`${selected.name}, ${selected.country}`}</span>}
      {error && (
        <p id={errorId} className="text-[13px] font-medium text-danger">
          {error}
        </p>
      )}

      {open && suggestions.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className="absolute top-[68px] right-0 left-0 z-30 max-h-80 overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-float sm:right-auto sm:min-w-80"
        >
          {suggestions.map((a, i) => (
            <li
              key={a.iata}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => select(a.iata)}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5",
                i === active ? "bg-accent-soft" : "hover:bg-subtle",
              )}
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gold-soft text-gold-ink">
                {a.isCity ? <MapPin className="size-4" aria-hidden /> : <Plane className="size-4" aria-hidden />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium text-ink">
                  {a.city}
                  {a.isCity && <span className="font-normal text-ink-3"> · tous les aéroports</span>}
                </span>
                <span className="truncate text-xs text-ink-3">{a.isCity ? a.country : `${a.name}, ${a.country}`}</span>
              </span>
              <span className="tabular text-xs font-medium tracking-[0.08em] text-ink-3">{a.iata}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
