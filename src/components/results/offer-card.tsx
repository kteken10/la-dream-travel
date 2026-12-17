"use client";

import { ArrowRight, ChevronDown, Luggage, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Price } from "@/components/ui/price";
import { Badge } from "@/components/ui/surfaces";
import { providerNames, type OfferView } from "@/modules/search/domain/view";
import { cn } from "@/lib/cn";
import { pluralize } from "@/shared/format";
import { formatMoney } from "@/shared/money";
import { CarrierMark } from "./carrier-mark";
import { baggageLabel, conditionLabel, SliceLine, SliceTimeline, sliceLabel } from "./itinerary";

type Props = {
  offer: OfferView;
  /** Mise en avant : « Le moins cher » (soleil de la marque), « Le plus rapide » (ciel). */
  highlight?: { label: string; tone: "sun" | "sky" };
};

export function OfferCard({ offer, highlight }: Props) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const { itinerary } = offer;
  const slices = itinerary.slices;
  const refundable = itinerary.conditions.refundable;

  return (
    <article
      className="group overflow-hidden rounded-[20px] bg-surface ring-1 ring-line transition-[box-shadow,transform] duration-300 ease-out hover:-translate-y-0.5 hover:shadow-raised hover:ring-line-strong"
      aria-label={`${itinerary.owner.name}, ${formatMoney(offer.totalCents)}`}
    >
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:gap-8 sm:p-6">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <div className="flex items-center gap-3">
            <CarrierMark carrier={itinerary.owner} />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-[14.5px] font-semibold text-ink">{itinerary.owner.name}</span>
              <span className="tabular truncate text-[12.5px] text-ink-3">
                {slices.map((sl) => sl.segments.map((seg) => seg.flightNumber).join(" + ")).join(" · ")}
              </span>
            </div>
            {highlight && (
              <Badge tone={highlight.tone} className="ml-auto self-start sm:ml-1 sm:self-center">
                {highlight.label}
              </Badge>
            )}
          </div>
          <div className="flex flex-col gap-4">
            {slices.map((slice, i) => (
              <SliceLine key={i} slice={slice} label={sliceLabel(i, slices.length)} />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line pt-4 sm:w-44 sm:flex-col sm:items-end sm:justify-center sm:gap-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-8">
          <div className="flex flex-col sm:items-end">
            <Price cents={offer.totalCents} className="text-[32px] tracking-[-0.02em]" />
            <p className="mt-1.5 text-[12.5px] text-ink-3">Total, {pluralize(offer.passengerCount, "voyageur")}</p>
          </div>
          <Link
            href={`/reservation/offre/${offer.id}`}
            className={cn(
              buttonVariants({ variant: "secondary", size: "md" }),
              "border-accent/25 text-accent group-hover:border-accent group-hover:bg-accent group-hover:text-white sm:w-full",
            )}
          >
            Sélectionner
            <ArrowRight className="transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden />
          </Link>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line bg-subtle/60 px-5 py-2.5 sm:px-6">
        <p className="flex min-w-0 items-center gap-x-4 gap-y-1 truncate text-[12.5px] text-ink-2">
          <span className="flex items-center gap-1.5">
            <Luggage className="size-3.5 shrink-0 text-sky-ink" aria-hidden />
            {baggageLabel(itinerary)}
          </span>
          {refundable !== null && (
            <span className="hidden items-center gap-1.5 sm:flex">
              <RotateCcw className="size-3.5 shrink-0 text-sky-ink" aria-hidden />
              {refundable ? "Remboursable" : "Non remboursable"}
            </span>
          )}
        </p>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={detailsId}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-sm text-[13px] font-semibold text-ink hover:text-accent-hover"
        >
          {open ? "Masquer le détail" : "Détail du vol"}
          <ChevronDown className={cn("size-3.5 text-sky-ink transition-transform duration-300", open && "rotate-180")} aria-hidden />
        </button>
      </div>

      {open && (
        <div
          id={detailsId}
          className="grid animate-fade-in gap-8 border-t border-line px-5 py-6 sm:px-6 lg:grid-cols-[1fr_16rem]"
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
