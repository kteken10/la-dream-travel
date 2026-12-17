"use client";

import { ChevronDown, Luggage } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/surfaces";
import { providerNames, type OfferView } from "@/modules/search/domain/view";
import { cn } from "@/lib/cn";
import { pluralize } from "@/shared/format";
import { formatMoney } from "@/shared/money";
import { CarrierMark } from "./carrier-mark";
import { baggageLabel, conditionLabel, SliceLine, SliceTimeline, sliceLabel } from "./itinerary";

type Props = {
  offer: OfferView;
  /** Mise en avant (« Le moins cher », « Le plus rapide »). */
  highlight?: string;
};

export function OfferCard({ offer, highlight }: Props) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const { itinerary } = offer;
  const slices = itinerary.slices;

  return (
    <article
      className="overflow-hidden rounded-[20px] border border-line bg-surface transition-[border-color,box-shadow] duration-300 hover:border-line-strong hover:shadow-raised"
      aria-label={`${itinerary.owner.name}, ${formatMoney(offer.totalCents)}`}
    >
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:gap-8 sm:p-6">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
            <CarrierMark carrier={itinerary.owner} />
            <span className="text-[14.5px] font-medium text-ink">{itinerary.owner.name}</span>
            <span className="tabular text-[12.5px] text-ink-3">{slices[0]?.segments.map((seg) => seg.flightNumber).join(" + ")}</span>
            {offer.isDemo && (
              <Badge tone="neutral" title="Vol fictif proposé par le fournisseur de démonstration">
                Démo
              </Badge>
            )}
            {highlight && <Badge tone="gold">{highlight}</Badge>}
          </div>
          <div className="flex flex-col gap-4">
            {slices.map((slice, i) => (
              <SliceLine key={i} slice={slice} label={sliceLabel(i, slices.length)} />
            ))}
          </div>
        </div>

        <div className="flex items-end justify-between gap-3 border-t border-line pt-5 sm:w-48 sm:flex-col sm:items-stretch sm:justify-center sm:gap-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-8">
          <div className="sm:text-right">
            <p className="tabular font-display text-[34px] leading-none text-ink">{formatMoney(offer.totalCents, { compact: true })}</p>
            <p className="mt-1.5 text-[12.5px] text-ink-3">Total, {pluralize(offer.passengerCount, "voyageur")}</p>
          </div>
          <Link href={`/reservation/offre/${offer.id}`} className={cn(buttonVariants({ size: "md" }), "sm:w-full")}>
            Choisir ce vol
          </Link>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 sm:px-6">
        <p className="flex min-w-0 items-center gap-2 truncate text-[12.5px] text-ink-2">
          <Luggage className="size-3.5 shrink-0 text-gold-ink" aria-hidden />
          {baggageLabel(itinerary)}
        </p>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={detailsId}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-sm text-[13px] font-medium text-ink hover:text-accent-hover"
        >
          {open ? "Masquer le détail" : "Détail du vol"}
          <ChevronDown className={cn("size-3.5 text-gold-ink transition-transform duration-300", open && "rotate-180")} aria-hidden />
        </button>
      </div>

      {open && (
        <div
          id={detailsId}
          className="grid animate-fade-in gap-8 border-t border-line bg-subtle/50 px-5 py-6 sm:px-6 lg:grid-cols-[1fr_16rem]"
        >
          <div className="flex flex-col gap-6">
            {slices.map((slice, i) => (
              <SliceTimeline key={i} slice={slice} label={sliceLabel(i, slices.length)} />
            ))}
          </div>
          <div className="flex flex-col gap-5 text-sm">
            <section>
              <h4 className="mb-2 font-semibold text-ink">Conditions{itinerary.fareName ? ` · ${itinerary.fareName}` : ""}</h4>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-ink-2">
                <dt>Bagages</dt>
                <dd className="text-right text-ink">{baggageLabel(itinerary)}</dd>
                <dt>Remboursement</dt>
                <dd className="text-right text-ink">{conditionLabel(itinerary.conditions.refundable, "Possible", "Non remboursable")}</dd>
                <dt>Modification</dt>
                <dd className="text-right text-ink">{conditionLabel(itinerary.conditions.changeable, "Possible", "Non modifiable")}</dd>
              </dl>
            </section>
            <section>
              <h4 className="mb-2 font-semibold text-ink">Prix</h4>
              <dl className="tabular grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-ink-2">
                <dt>Tarif du fournisseur</dt>
                <dd className="text-right">{formatMoney(offer.providerAmountCents)}</dd>
                <dt>Frais de service</dt>
                <dd className="text-right">{formatMoney(offer.marginCents)}</dd>
                <dt className="border-t border-line pt-1 font-semibold text-ink">Total</dt>
                <dd className="border-t border-line pt-1 text-right font-semibold text-ink">{formatMoney(offer.totalCents)}</dd>
              </dl>
            </section>
            <section className="text-xs leading-relaxed text-ink-3">
              <p>
                Proposé par : {providerNames[offer.provider]}
                {offer.isDemo ? ", vol fictif" : ""}.
              </p>
              {offer.alsoOfferedBy.length > 0 && (
                <p>Également proposé, plus cher, par : {offer.alsoOfferedBy.map((p) => providerNames[p]).join(", ")}.</p>
              )}
              <p>Le prix est revérifié auprès du fournisseur avant le paiement.</p>
            </section>
          </div>
        </div>
      )}
    </article>
  );
}
