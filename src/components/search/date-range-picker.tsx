"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import {
  addDaysIso,
  addMonths,
  clampIso,
  formatDaySpoken,
  formatMonth,
  monthGrid,
  monthOf,
  nightsBetween,
  shiftMonth,
  weekdayIndex,
  type YearMonth,
} from "@/shared/calendar";
import { formatDay, pluralize } from "@/shared/format";
import { segment, segmentError, segmentLabel, segmentValue } from "./tile";

/** Les compagnies vendent jusqu'à environ onze mois à l'avance. */
const BOOKING_HORIZON_DAYS = 330;
const weekdays = [
  ["lu", "lundi"],
  ["ma", "mardi"],
  ["me", "mercredi"],
  ["je", "jeudi"],
  ["ve", "vendredi"],
  ["sa", "samedi"],
  ["di", "dimanche"],
] as const;
const stays = [
  { nights: 3, label: "3 nuits" },
  { nights: 7, label: "1 semaine" },
  { nights: 10, label: "10 nuits" },
  { nights: 14, label: "2 semaines" },
];

type Endpoint = "start" | "end";

type Props = {
  today: string;
  roundTrip: boolean;
  departure: string;
  returnDate: string;
  onChange: (next: { departure: string; returnDate: string }) => void;
  /** Clic sur « Retour » en aller simple : le formulaire repasse en aller-retour. */
  onWantReturn: () => void;
  errors?: { departure?: string; returnDate?: string };
};

/**
 * Dates du voyage : deux moitiés d'un même champ (aller, retour) ouvrent un calendrier de deux mois.
 * L'aller choisi, le calendrier attend le retour et montre la plage au survol ; des durées types évitent de compter.
 * Clavier : flèches (jour, semaine), Page précédente/suivante (mois), Début/Fin (semaine), Entrée pour choisir.
 */
export function DateRangePicker({ today, roundTrip, departure, returnDate, onChange, onWantReturn, errors }: Props) {
  const min = today;
  const max = addDaysIso(today, BOOKING_HORIZON_DAYS);
  const wide = useMediaQuery("(min-width: 640px)");
  const shown = wide ? 2 : 1;

  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState<Endpoint>("start");
  const [draft, setDraft] = useState<{ start: string; end: string | null }>({ start: departure, end: returnDate });
  const [hovered, setHovered] = useState<string | null>(null);
  const [visible, setVisible] = useState<YearMonth>(monthOf(departure || today));
  const [active, setActive] = useState(departure || today);
  const [announcement, setAnnouncement] = useState("");
  const dayRefs = useRef(new Map<string, HTMLButtonElement>());
  const pendingFocus = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => void (closeTimer.current && clearTimeout(closeTimer.current)), []);

  // Le clavier déplace le jour actif : on lui donne le focus une fois la grille rendue.
  useEffect(() => {
    if (!open || !pendingFocus.current) return;
    const button = dayRefs.current.get(active);
    if (button) {
      button.focus();
      pendingFocus.current = false;
    }
  });

  function show(day: string) {
    const month = monthOf(day);
    setVisible((v) => (month < v ? month : month > addMonths(v, shown - 1) ? addMonths(month, -(shown - 1)) : v));
  }

  function openAt(endpoint: Endpoint) {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    const start = departure || today;
    const end = roundTrip ? returnDate || null : null;
    const target = endpoint === "end" && end ? end : start;
    setDraft({ start, end });
    setFocus(endpoint);
    setHovered(null);
    setActive(target);
    setVisible(endpoint === "end" && end && monthOf(end) > addMonths(monthOf(start), shown - 1) ? monthOf(end) : monthOf(start));
    setAnnouncement(endpoint === "start" ? "Choisissez la date d'aller." : "Choisissez la date de retour.");
    pendingFocus.current = true;
    setOpen(true);
  }

  function close() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    // Fermé avant d'avoir choisi le retour : on garde la durée de séjour précédente (une semaine par défaut).
    if (roundTrip && !draft.end) {
      const previous = departure && returnDate ? nightsBetween(departure, returnDate) : 7;
      onChange({ departure: draft.start, returnDate: clampIso(addDaysIso(draft.start, Math.max(previous, 1)), draft.start, max) });
    }
    setOpen(false);
  }

  function closeSoon() {
    closeTimer.current = setTimeout(() => setOpen(false), 260);
  }

  function choose(day: string) {
    setActive(day);
    if (!roundTrip) {
      onChange({ departure: day, returnDate });
      setDraft({ start: day, end: null });
      closeSoon();
      return;
    }
    if (focus === "start" || day < draft.start) {
      const end = draft.end && draft.end >= day ? draft.end : null;
      setDraft({ start: day, end });
      setFocus("end");
      if (end) onChange({ departure: day, returnDate: end });
      setAnnouncement(`Aller le ${formatDaySpoken(day)}. Choisissez maintenant la date de retour.`);
      return;
    }
    setDraft({ start: draft.start, end: day });
    onChange({ departure: draft.start, returnDate: day });
    setAnnouncement(`Retour le ${formatDaySpoken(day)}, ${pluralize(nightsBetween(draft.start, day), "nuit")}.`);
    closeSoon();
  }

  function stay(nights: number) {
    const end = clampIso(addDaysIso(draft.start, nights), draft.start, max);
    setDraft({ start: draft.start, end });
    onChange({ departure: draft.start, returnDate: end });
    show(end);
    setActive(end);
    closeSoon();
  }

  function onGridKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDaysIso(active, -1),
      ArrowRight: () => addDaysIso(active, 1),
      ArrowUp: () => addDaysIso(active, -7),
      ArrowDown: () => addDaysIso(active, 7),
      Home: () => addDaysIso(active, -weekdayIndex(active)),
      End: () => addDaysIso(active, 6 - weekdayIndex(active)),
      PageUp: () => shiftMonth(active, e.shiftKey ? -12 : -1),
      PageDown: () => shiftMonth(active, e.shiftKey ? 12 : 1),
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    const next = clampIso(move(), min, max);
    setActive(next);
    if (focus === "end") setHovered(next);
    show(next);
    pendingFocus.current = true;
  }

  // Pendant le choix du retour, le jour survolé dessine la plage à venir ; sinon, la plage choisie.
  const previewEnd = !roundTrip ? null : focus === "end" && hovered && hovered >= draft.start ? hovered : draft.end;
  const nights = roundTrip && previewEnd ? nightsBetween(draft.start, previewEnd) : null;
  const canGoBack = visible > monthOf(min);
  const canGoForward = addMonths(visible, shown - 1) < monthOf(max);

  const half = "relative flex min-w-0 flex-1 flex-col justify-center rounded-xl px-4 text-left outline-none";
  return (
    <PopoverPrimitive.Root open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
      <PopoverPrimitive.Anchor asChild>
        <div
          className={cn(
            segment,
            "flex-row items-stretch gap-0 p-0 has-[:focus-visible]:ring-1 has-[:focus-visible]:ring-line",
            (errors?.departure || errors?.returnDate) && segmentError,
          )}
          data-open={open || undefined}
        >
          <button
            type="button"
            onClick={() => openAt("start")}
            aria-haspopup="dialog"
            aria-expanded={open && focus === "start"}
            className={cn(half, "focus-visible:ring-2 focus-visible:ring-accent", open && focus === "start" && "bg-accent-soft")}
          >
            <span className={segmentLabel}>Aller</span>
            <span className={cn(segmentValue, departure ? "font-medium text-ink" : "text-ink-3")}>{departure ? formatDay(departure) : "Ajouter"}</span>
          </button>
          <span aria-hidden className="my-3.5 w-px shrink-0 bg-line" />
          <button
            type="button"
            onClick={() => {
              if (!roundTrip) onWantReturn();
              openAt("end");
            }}
            aria-haspopup="dialog"
            aria-expanded={open && focus === "end"}
            className={cn(half, "focus-visible:ring-2 focus-visible:ring-accent", open && focus === "end" && roundTrip && "bg-accent-soft")}
          >
            <span className={segmentLabel}>Retour</span>
            {roundTrip ? (
              <span className={cn(segmentValue, returnDate ? "font-medium text-ink" : "text-ink-3")}>{returnDate ? formatDay(returnDate) : "Ajouter"}</span>
            ) : (
              <span className={cn(segmentValue, "text-ink-3")}>Ajouter un retour</span>
            )}
          </button>
        </div>
      </PopoverPrimitive.Anchor>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="center"
          sideOffset={10}
          collisionPadding={12}
          aria-label="Choisir les dates du voyage"
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          className="z-50 w-[min(calc(100vw-1.5rem),22.5rem)] rounded-[22px] bg-surface shadow-float ring-1 ring-line outline-none data-[state=open]:animate-rise-in sm:w-auto"
        >
          <div className="flex items-center gap-2 border-b border-line p-3 sm:p-4">
            <EndpointBox label="Aller" value={draft.start} current={focus === "start"} onClick={() => setFocus("start")} />
            {roundTrip && (
              <EndpointBox
                label="Retour"
                value={draft.end}
                current={focus === "end"}
                onClick={() => draft.start && setFocus("end")}
              />
            )}
            <p className="ml-auto hidden pr-1 text-right text-[13px] leading-snug text-ink-2 sm:block" aria-hidden>
              {nights === null ? (roundTrip ? "Choisissez le retour" : "Aller simple") : nights === 0 ? "Dans la journée" : pluralize(nights, "nuit")}
            </p>
          </div>

          <div className="relative px-3 pt-3 pb-1 sm:px-5 sm:pt-4">
            <div className="pointer-events-none absolute inset-x-2 top-3 flex justify-between sm:inset-x-4 sm:top-4">
              <NavButton label="Mois précédent" disabled={!canGoBack} onClick={() => setVisible((v) => addMonths(v, -1))}>
                <ChevronLeft className="size-4" />
              </NavButton>
              <NavButton label="Mois suivant" disabled={!canGoForward} onClick={() => setVisible((v) => addMonths(v, 1))}>
                <ChevronRight className="size-4" />
              </NavButton>
            </div>
            <div className="flex gap-8" onKeyDown={onGridKeyDown} onMouseLeave={() => setHovered(null)}>
              {Array.from({ length: shown }, (_, i) => addMonths(visible, i)).map((month) => (
                <MonthGrid
                  key={month}
                  month={month}
                  min={min}
                  max={max}
                  today={today}
                  start={draft.start}
                  end={previewEnd}
                  confirmedEnd={roundTrip ? draft.end : null}
                  active={active}
                  onChoose={choose}
                  onHover={(day) => focus === "end" && roundTrip && setHovered(day)}
                  register={(day, el) => (el ? dayRefs.current.set(day, el) : dayRefs.current.delete(day))}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-line p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
            {roundTrip ? (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Durée du séjour">
                {stays.map((s) => {
                  const current = draft.end !== null && nightsBetween(draft.start, draft.end) === s.nights;
                  return (
                    <button
                      key={s.nights}
                      type="button"
                      onClick={() => stay(s.nights)}
                      aria-pressed={current}
                      className={cn(
                        "h-8 rounded-full px-3 text-[13px] font-medium transition-colors",
                        current ? "bg-accent text-white" : "bg-subtle text-ink-2 hover:bg-muted hover:text-ink",
                      )}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[13px] text-ink-3">Réservations ouvertes jusqu&apos;au {formatDay(max)}.</p>
            )}
            <Button type="button" size="sm" onClick={close} className="sm:min-w-24">
              Valider
            </Button>
          </div>
          <p className="sr-only" aria-live="polite">
            {announcement}
          </p>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

function EndpointBox({ label, value, current, onClick }: { label: string; value: string | null; current: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={current}
      className={cn(
        "flex min-w-0 flex-1 flex-col rounded-xl px-3 py-2 text-left transition-[background-color,box-shadow] sm:w-40 sm:flex-none",
        current ? "bg-surface ring-2 ring-accent" : "bg-subtle ring-1 ring-transparent hover:ring-line-strong",
      )}
    >
      <span className="text-[11.5px] font-semibold text-ink-2">{label}</span>
      <span className={cn("truncate text-[14.5px] font-semibold", value ? "text-ink" : "text-ink-3")}>{value ? formatDay(value) : "À choisir"}</span>
    </button>
  );
}

function NavButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="pointer-events-auto flex size-9 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-subtle hover:text-ink disabled:pointer-events-none disabled:opacity-30"
    >
      {children}
    </button>
  );
}

type MonthGridProps = {
  month: YearMonth;
  min: string;
  max: string;
  today: string;
  start: string;
  /** Fin de plage affichée : le retour choisi, ou le jour survolé pendant le choix du retour. */
  end: string | null;
  confirmedEnd: string | null;
  active: string;
  onChoose: (day: string) => void;
  onHover: (day: string) => void;
  register: (day: string, el: HTMLButtonElement | null) => void;
};

function MonthGrid({ month, min, max, today, start, end, confirmedEnd, active, onChoose, onHover, register }: MonthGridProps) {
  const weeks = monthGrid(month);
  const label = formatMonth(month);
  return (
    <div className="flex w-full flex-col sm:w-[19.25rem]">
      <p className="mb-2 flex h-9 items-center justify-center text-[15px] font-semibold text-ink">{label}</p>
      <table role="grid" aria-label={label} className="w-full border-collapse">
        <thead>
          <tr>
            {weekdays.map(([short, long]) => (
              <th key={short} scope="col" abbr={long} className="h-8 text-center text-[11.5px] font-medium text-ink-3">
                {short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="animate-fade-in">
          {weeks.map((week, w) => (
            <tr key={w}>
              {week.map((day, d) => {
                if (!day) return <td key={d} className="h-11" />;
                const disabled = day < min || day > max;
                const isStart = day === start;
                const isEnd = end !== null && day === end;
                const inRange = end !== null && day > start && day < end;
                const preview = isEnd && end !== confirmedEnd;
                const band = end !== null && end > start && (inRange || (isStart && !isEnd) || (isEnd && !isStart));
                const rowStart = d === 0 || !week[d - 1];
                const rowEnd = d === 6 || !week[d + 1];
                return (
                  <td
                    key={d}
                    role="gridcell"
                    aria-selected={isStart || isEnd || inRange}
                    className="relative h-11 p-0 text-center"
                  >
                    {band && (
                      <span
                        aria-hidden
                        className={cn(
                          "absolute inset-y-1",
                          preview || (inRange && end !== confirmedEnd) ? "bg-sky-soft/70" : "bg-sky-soft",
                          isStart ? "right-0 left-1/2" : isEnd ? "right-1/2 left-0" : "inset-x-0",
                          inRange && rowStart && "rounded-l-full",
                          inRange && rowEnd && "rounded-r-full",
                        )}
                      />
                    )}
                    <button
                      type="button"
                      ref={(el) => register(day, el)}
                      tabIndex={day === active ? 0 : -1}
                      disabled={disabled}
                      aria-label={`${formatDaySpoken(day)}${isStart ? ", aller" : ""}${isEnd && !preview ? ", retour" : ""}${day === today ? ", aujourd'hui" : ""}`}
                      onClick={() => onChoose(day)}
                      onMouseEnter={() => onHover(day)}
                      onFocus={() => onHover(day)}
                      className={cn(
                        "tabular relative z-10 mx-auto flex size-10 items-center justify-center rounded-full text-[14px] transition-[background-color,box-shadow,color] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-sky-ink focus-visible:ring-offset-2",
                        disabled && "cursor-not-allowed text-ink-3/40",
                        !disabled && !isStart && !isEnd && "text-ink hover:bg-surface hover:ring-1 hover:ring-ink",
                        (isStart || (isEnd && !preview)) && "bg-accent font-semibold text-white",
                        preview && !isStart && "bg-surface font-semibold text-ink ring-2 ring-accent",
                        day === today && !isStart && !isEnd && "font-bold",
                      )}
                    >
                      {Number(day.slice(8))}
                      {day === today && (
                        <span aria-hidden className={cn("absolute bottom-1.5 size-1 rounded-full", isStart || isEnd ? "bg-white" : "bg-sky")} />
                      )}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Vrai si la requête média correspond ; faux côté serveur (le calendrier ne s'affiche qu'à l'ouverture). */
function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
