import { Luggage, Users } from "lucide-react";
import type { ReactNode } from "react";
import { CarrierMark } from "@/components/results/carrier-mark";
import { baggageLabel, SliceLine, sliceLabel } from "@/components/results/itinerary";
import { Badge } from "@/components/ui/surfaces";
import { cityName } from "@/modules/flights/domain/airports";
import { cabinLabels, type Itinerary, type PassengerType } from "@/modules/flights/domain/types";
import { formatDay, pluralize } from "@/shared/format";
import { formatMoney } from "@/shared/money";
import { SummaryDetails } from "./summary-details";

type Props = {
  itinerary: Itinerary;
  passengerTypes: PassengerType[];
  isDemo: boolean;
  providerAmountCents: number | null;
  marginCents: number | null;
  totalCents: number;
  reference?: string;
  /** Contenu ajouté sous le prix (bouton, mention). */
  footer?: ReactNode;
  /** Sur téléphone, replie le détail du vol (le récapitulatif est alors en tête de page). */
  collapsible?: boolean;
};

export function passengerSummary(types: PassengerType[]): string {
  const count = (t: PassengerType) => types.filter((x) => x === t).length;
  return [
    count("adult") && pluralize(count("adult"), "adulte"),
    count("child") && pluralize(count("child"), "enfant"),
    count("infant") && pluralize(count("infant"), "bébé"),
  ]
    .filter(Boolean)
    .join(", ");
}

/** Récapitulatif du voyage et du prix, colonne de droite du parcours (en tête sur téléphone). */
export function BookingSummary({ itinerary, passengerTypes, isDemo, providerAmountCents, marginCents, totalCents, reference, footer, collapsible }: Props) {
  const first = itinerary.slices[0]!;
  const last = itinerary.slices[itinerary.slices.length - 1]!;
  const flight = (
    <div className="flex flex-col gap-3.5 px-5 py-4">
      <div className="flex flex-wrap items-center gap-2">
        <CarrierMark carrier={itinerary.owner} className="size-7" />
        <span className="text-sm font-medium text-ink">{itinerary.owner.name}</span>
        {isDemo && <Badge tone="neutral">Démo, vol fictif</Badge>}
      </div>
      {itinerary.slices.map((slice, i) => (
        <SliceLine key={i} slice={slice} label={sliceLabel(i, itinerary.slices.length)} />
      ))}
      <div className="flex flex-col gap-1.5 text-xs text-ink-2">
        <p className="flex items-center gap-1.5">
          <Users className="size-3.5" aria-hidden />
          {passengerSummary(passengerTypes)}
        </p>
        <p className="flex items-center gap-1.5">
          <Luggage className="size-3.5" aria-hidden />
          {baggageLabel(itinerary)}
        </p>
      </div>
    </div>
  );
  return (
    <aside className="flex flex-col overflow-hidden rounded-xl bg-surface shadow-card ring-1 ring-line" aria-label="Récapitulatif">
      <div className="flex flex-col gap-1 border-b border-line px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-medium tracking-tight text-ink">
            {cityName(first.origin)} → {cityName(first.destination)}
          </h2>
          {reference && <span className="tabular text-xs font-semibold text-ink-3">{reference}</span>}
        </div>
        <p className="text-sm text-ink-2">
          {formatDay(first.departingAt)}
          {itinerary.slices.length > 1 ? ` – ${formatDay(last.departingAt)}` : " · aller simple"} · {cabinLabels[itinerary.cabin]}
        </p>
      </div>
      {collapsible ? <SummaryDetails>{flight}</SummaryDetails> : flight}
      <dl className="tabular grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 border-t border-line bg-subtle/50 px-5 py-4 text-sm text-ink-2">
        {providerAmountCents !== null && marginCents !== null && (
          <>
            <dt>Tarif du fournisseur</dt>
            <dd className="text-right">{formatMoney(providerAmountCents)}</dd>
            <dt>Frais de service</dt>
            <dd className="text-right">{formatMoney(marginCents)}</dd>
          </>
        )}
        <dt className="mt-1 text-base font-semibold text-ink">Total</dt>
        <dd className="mt-1 text-right text-xl font-semibold text-ink">{formatMoney(totalCents)}</dd>
      </dl>
      {footer && <div className="border-t border-line px-5 py-4">{footer}</div>}
    </aside>
  );
}
