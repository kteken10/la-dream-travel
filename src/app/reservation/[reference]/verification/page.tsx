import type { Metadata } from "next";
import { PencilLine } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BookingSteps } from "@/components/booking/booking-steps";
import { BookingSummary } from "@/components/booking/booking-summary";
import { PriceCheckPanel } from "@/components/booking/price-check-panel";
import { StepSkeleton } from "@/components/booking/step-skeleton";
import { conditionLabel } from "@/components/results/itinerary";
import { Container } from "@/components/ui/surfaces";
import { checkPrice, isPayable, requireGuestBooking } from "@/modules/booking";
import { passengerTypeLabels, titles } from "@/modules/booking/domain/travellers";
import { paymentGateway } from "@/modules/payments";
import { db } from "@/shared/db";
import { formatDayFull } from "@/shared/format";

export const metadata: Metadata = { title: "Vérification" };

type Props = PageProps<"/reservation/[reference]/verification">;

export default function VerificationPage({ params, searchParams }: Props) {
  return (
    <Container className="py-8 sm:py-10">
      <BookingSteps current={3} />
      <Suspense fallback={<StepSkeleton />}>
        <VerificationStep params={params} searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function VerificationStep({ params, searchParams }: Props) {
  const [{ reference }, query] = await Promise.all([params, searchParams]);
  const { booking, passengers } = await requireGuestBooking(reference);
  if (!isPayable(booking.status) || !booking.offerSnapshot) redirect(`/reservation/${booking.reference}/confirmation`);
  if (passengers.length === 0) redirect(`/reservation/${booking.reference}/voyageurs`);

  // Première vérification du prix auprès du fournisseur (R-PRIX-3) ; une baisse est appliquée d'office.
  const check = await checkPrice(booking);
  const totalCents = check.status === "decreased" ? check.toCents : booking.amountCents;
  const [lastPayment] = await db()<{ status: string; failureReason: string | null }[]>`
    select status, failure_reason as "failureReason" from public.payments
     where booking_id = ${booking.id} order by attempt desc limit 1`;
  const snapshot = booking.offerSnapshot;
  const editLink = (
    <Link href={`/reservation/${booking.reference}/voyageurs`} className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:text-accent-hover">
      <PencilLine className="size-3.5" aria-hidden />
      Modifier
    </Link>
  );

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem] lg:gap-8">
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-display text-[28px] leading-tight font-medium tracking-tight text-ink">Vérifiez avant de payer</h1>
          <p className="text-[15px] text-ink-2">Le prix vient d&apos;être revérifié auprès de la compagnie.</p>
        </div>

        <PriceCheckPanel
          key={`${check.status}-${totalCents}`}
          reference={booking.reference}
          check={check}
          totalCents={totalCents}
          gatewayLabel={paymentGateway().id === "stripe" ? "Paiement sécurisé par Stripe, en mode test" : "Simulateur de paiement : aucune banque n'est contactée"}
          paymentCancelled={query.paiement === "annule"}
          previousFailure={booking.status === "payment_failed" ? lastPayment?.failureReason ?? "Paiement refusé" : null}
        />

        <section className="rounded-xl bg-surface p-5 shadow-card ring-1 ring-line sm:p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-ink">Voyageurs</h2>
            {booking.status === "draft" && editLink}
          </div>
          <ul className="flex flex-col divide-y divide-line">
            {passengers.map((p) => (
              <li key={p.position} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5 text-sm first:pt-0 last:pb-0">
                <span className="font-medium text-ink">
                  {titles[p.title]} {p.givenName} {p.familyName.toUpperCase()}
                </span>
                <span className="text-ink-3">
                  {passengerTypeLabels[p.type]} · né(e) le {formatDayFull(p.bornOn)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl bg-surface p-5 shadow-card ring-1 ring-line sm:p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-ink">Coordonnées</h2>
            {booking.status === "draft" && editLink}
          </div>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-ink-3">Email</dt>
              <dd className="text-ink">{booking.customerEmail}</dd>
            </div>
            <div>
              <dt className="text-ink-3">Téléphone</dt>
              <dd className="tabular text-ink">{booking.customerPhone}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl bg-surface p-5 text-sm shadow-card ring-1 ring-line sm:p-6">
          <h2 className="mb-3 font-semibold text-ink">Conditions du tarif</h2>
          <p className="text-ink-2">
            Remboursement : {conditionLabel(snapshot.itinerary.conditions.refundable, "possible", "non remboursable").toLowerCase()} ·
            Modification : {conditionLabel(snapshot.itinerary.conditions.changeable, "possible", "non modifiable").toLowerCase()}
          </p>
        </section>
      </div>

      <div className="order-first lg:sticky lg:top-24 lg:order-none">
        <BookingSummary
          collapsible
          itinerary={snapshot.itinerary}
          passengerTypes={snapshot.passengerTypes}
          isDemo={snapshot.isDemo}
          providerAmountCents={check.status === "decreased" ? null : booking.providerAmountCents}
          marginCents={check.status === "decreased" ? null : booking.marginCents}
          totalCents={totalCents}
          reference={booking.reference}
        />
      </div>
    </div>
  );
}
