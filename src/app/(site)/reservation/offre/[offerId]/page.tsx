import type { Metadata } from "next";
import { ArrowLeft, ArrowRight, Clock } from "lucide-react";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { startBookingAction } from "@/app/(site)/reservation/actions";
import { ActionButton } from "@/components/booking/action-button";
import { BookingSteps } from "@/components/booking/booking-steps";
import { BookingSummary } from "@/components/booking/booking-summary";
import { StepSkeleton } from "@/components/booking/step-skeleton";
import { conditionLabel, SliceTimeline, sliceLabel } from "@/components/results/itinerary";
import { buttonVariants } from "@/components/ui/button";
import { Alert, Container } from "@/components/ui/surfaces";
import { findOffer, isOfferId, isPast } from "@/modules/booking";
import { searchQueryToParams } from "@/modules/search/domain/query";
import { db } from "@/shared/db";

export const metadata: Metadata = { title: "Votre vol" };

export default function OfferStepPage({ params }: PageProps<"/reservation/offre/[offerId]">) {
  return (
    <Container className="py-8 sm:py-10">
      <BookingSteps current={1} />
      <Suspense fallback={<StepSkeleton />}>
        <OfferStep params={params} />
      </Suspense>
    </Container>
  );
}

async function OfferStep({ params }: { params: PageProps<"/reservation/offre/[offerId]">["params"] }) {
  const { offerId } = await params;
  if (!isOfferId(offerId)) notFound();
  const offer = await findOffer(db(), offerId);
  if (!offer) notFound();
  await io();
  const expired = isPast(offer.expiresAt);
  const searchHref = `/vols?${searchQueryToParams(offer.query)}`;
  const { itinerary } = offer;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem] lg:gap-8">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <Link href={searchHref} className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink">
            <ArrowLeft className="size-4" aria-hidden />
            Retour aux résultats
          </Link>
          <h1 className="font-display text-[28px] leading-tight font-medium tracking-tight text-ink">Votre vol</h1>
          <p className="text-[15px] text-ink-2">Vérifiez les horaires et les conditions du tarif avant de saisir les voyageurs.</p>
        </div>

        {expired && (
          <Alert
            tone="warning"
            title="Cette offre a expiré"
            action={
              <Link href={searchHref} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Relancer la recherche
              </Link>
            }
          >
            Les tarifs des compagnies ne sont garantis que quelques minutes. Relancez la recherche pour obtenir les prix du moment.
          </Alert>
        )}

        <section className="flex flex-col gap-6 rounded-xl bg-surface p-5 shadow-card ring-1 ring-line sm:p-6">
          {itinerary.slices.map((slice, i) => (
            <SliceTimeline key={i} slice={slice} label={sliceLabel(i, itinerary.slices.length)} />
          ))}
        </section>

        <section className="rounded-xl bg-surface p-5 shadow-card ring-1 ring-line sm:p-6">
          <h2 className="mb-3 font-semibold text-ink">Conditions du tarif{itinerary.fareName ? ` · ${itinerary.fareName}` : ""}</h2>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div className="flex justify-between gap-3">
              <dt className="text-ink-2">Remboursement</dt>
              <dd className="text-ink">{conditionLabel(itinerary.conditions.refundable, "Possible", "Non remboursable")}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-2">Modification</dt>
              <dd className="text-ink">{conditionLabel(itinerary.conditions.changeable, "Possible", "Non modifiable")}</dd>
            </div>
          </dl>
          <p className="mt-4 flex items-start gap-2 text-[13px] text-ink-3">
            <Clock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Le prix sera revérifié auprès de la compagnie avant le paiement. S&apos;il change, vous pourrez accepter le nouveau
            tarif ou choisir un autre vol : rien ne sera débité sans votre accord.
          </p>
        </section>
      </div>

      <div className="lg:sticky lg:top-24">
        <BookingSummary
          itinerary={itinerary}
          passengerTypes={offer.providerPassengers.map((p) => p.type)}
          isDemo={offer.provider === "demo"}
          providerAmountCents={offer.providerAmountCents}
          marginCents={offer.marginCents}
          totalCents={offer.totalCents}
          footer={
            expired ? (
              <Link href={searchHref} className={buttonVariants({ size: "lg", className: "w-full" })}>
                Relancer la recherche
              </Link>
            ) : (
              <ActionButton action={startBookingAction.bind(null, offer.id)} className="w-full">
                Continuer
                <ArrowRight aria-hidden />
              </ActionButton>
            )
          }
        />
      </div>
    </div>
  );
}
