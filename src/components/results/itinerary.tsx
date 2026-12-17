import { Clock, Plane } from "lucide-react";
import { Fragment } from "react";
import { airportLabel, findAirport } from "@/modules/flights/domain/airports";
import type { Itinerary, Slice } from "@/modules/flights/domain/types";
import { cn } from "@/lib/cn";
import { dayOffset, formatDay, formatDuration, formatLocalTime, pluralize } from "@/shared/format";

export const sliceLabel = (index: number, count: number) => (count === 1 ? "Aller" : index === 0 ? "Aller" : "Retour");

export function stopsLabel(slice: Slice): string {
  const stops = slice.segments.length - 1;
  if (stops === 0) return "Direct";
  return `${pluralize(stops, "escale")} (${slice.layovers.map((l) => l.airport).join(", ")})`;
}

function ArrivalTime({ from, to, className }: { from: string; to: string; className?: string }) {
  const offset = dayOffset(from, to);
  return (
    <span className={className}>
      {formatLocalTime(to)}
      {offset > 0 && (
        <sup className="ml-0.5 text-[11px] font-semibold text-warning">
          +{offset}
          <span className="sr-only"> {offset === 1 ? "jour" : "jours"}</span>
        </sup>
      )}
    </span>
  );
}

/** Ligne horaire compacte d'un trajet : départ, durée et escales, arrivée. */
export function SliceLine({ slice, label }: { slice: Slice; label: string }) {
  const stops = slice.segments.length - 1;
  return (
    <div className="grid grid-cols-[3.25rem_auto_1fr_auto] items-center gap-x-3 sm:grid-cols-[4.5rem_auto_1fr_auto] sm:gap-x-5">
      <span className="text-[10.5px] font-medium tracking-[0.16em] text-ink-3 uppercase">{label}</span>
      <div className="text-right">
        <p className="tabular text-[19px] leading-tight font-medium tracking-[-0.01em] text-ink">{formatLocalTime(slice.departingAt)}</p>
        <p className="text-[12px] tracking-[0.06em] text-ink-3">{slice.origin}</p>
      </div>
      <div className="flex min-w-0 flex-col items-center gap-1.5">
        <p className="tabular text-[12px] text-ink-3">{formatDuration(slice.durationMinutes)}</p>
        <div className="relative flex h-px w-full items-center justify-center bg-line-strong" aria-hidden>
          <span className="absolute left-0 size-1.5 rounded-full bg-line-strong" />
          {slice.layovers.map((l) => (
            <span key={l.airport} className="mx-1.5 size-2 rounded-full bg-surface ring-[1.5px] ring-gold" />
          ))}
          <Plane className="absolute -right-0.5 size-3.5 rotate-45 fill-ink-3 text-ink-3" />
        </div>
        <p className={cn("truncate text-[12px] font-medium", stops === 0 ? "text-success" : "text-ink-2")}>{stopsLabel(slice)}</p>
      </div>
      <div>
        <p className="tabular text-[19px] leading-tight font-medium tracking-[-0.01em] text-ink">
          <ArrivalTime from={slice.departingAt} to={slice.arrivingAt} />
        </p>
        <p className="text-[12px] tracking-[0.06em] text-ink-3">{slice.destination}</p>
      </div>
    </div>
  );
}

/** Détail segment par segment, avec les escales. */
export function SliceTimeline({ slice, label }: { slice: Slice; label: string }) {
  return (
    <section className="flex flex-col gap-3">
      <h4 className="text-sm font-semibold text-ink">
        {label} · {formatDay(slice.departingAt)}
        <span className="font-normal text-ink-3"> · {formatDuration(slice.durationMinutes)}</span>
      </h4>
      <ol className="flex flex-col">
        {slice.segments.map((seg, i) => (
          <Fragment key={`${seg.flightNumber}-${seg.departingAt}`}>
            <li className="grid grid-cols-[3rem_1rem_1fr] gap-x-3">
              <span className="tabular pt-0.5 text-sm font-semibold text-ink">{formatLocalTime(seg.departingAt)}</span>
              <span className="flex flex-col items-center pt-1.5" aria-hidden>
                <span className="size-2 rounded-full bg-gold" />
                <span className="w-px flex-1 bg-line-strong" />
              </span>
              <div className="pb-3">
                <p className="text-sm text-ink">{airportName(seg.origin)}</p>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-3">
                  <Plane className="size-3.5" aria-hidden />
                  <span className="font-medium text-ink-2">{seg.flightNumber}</span>
                  <span>{seg.marketingCarrier.name}</span>
                  {seg.operatingCarrier && seg.operatingCarrier.iata !== seg.marketingCarrier.iata && (
                    <span>opéré par {seg.operatingCarrier.name}</span>
                  )}
                  {seg.aircraft && <span>{seg.aircraft}</span>}
                  <span className="tabular">{formatDuration(seg.durationMinutes)}</span>
                </p>
              </div>
            </li>
            <li className="grid grid-cols-[3rem_1rem_1fr] gap-x-3">
              <span className="tabular text-sm font-semibold text-ink">
                <ArrivalTime from={slice.departingAt} to={seg.arrivingAt} />
              </span>
              <span className="flex justify-center pt-1.5" aria-hidden>
                <span className="size-2 rounded-full ring-2 ring-accent" />
              </span>
              <p className="text-sm text-ink">{airportName(seg.destination)}</p>
            </li>
            {slice.layovers[i] && (
              <li className="my-3 ml-[4.75rem] flex items-center gap-2 rounded-md bg-subtle px-3 py-2 text-xs text-ink-2">
                <Clock className="size-3.5 shrink-0" aria-hidden />
                Escale de {formatDuration(slice.layovers[i].durationMinutes)} à {airportLabel(slice.layovers[i].airport)}
              </li>
            )}
          </Fragment>
        ))}
      </ol>
    </section>
  );
}

function airportName(iata: string) {
  const a = findAirport(iata);
  return a ? `${a.name === "Tous les aéroports" ? a.city : a.name} (${iata})` : iata;
}

export function baggageLabel(itinerary: Itinerary): string {
  const b = itinerary.baggage;
  if (!b) return "Bagages selon les conditions du tarif";
  if (b.checked > 0) return `${pluralize(b.checked, "bagage")} en soute inclus`;
  return b.carryOn > 0 ? "Bagage cabine uniquement" : "Sans bagage inclus";
}

export function conditionLabel(value: boolean | null, yes: string, no: string): string {
  if (value === null) return "Non communiqué";
  return value ? yes : no;
}
