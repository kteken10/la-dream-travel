import type { Metadata } from "next";
import { CircleAlert, CircleCheck, CircleX, Clock, LoaderCircle, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { BookingSteps } from "@/components/booking/booking-steps";
import { BookingSummary } from "@/components/booking/booking-summary";
import { StatusPoller } from "@/components/booking/status-poller";
import { StepSkeleton } from "@/components/booking/step-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/ui/surfaces";
import { requireGuestBooking } from "@/modules/booking";
import { titles } from "@/modules/booking/domain/travellers";
import type { BookingStatus } from "@/modules/booking/domain/status";
import { searchQueryToParams } from "@/modules/search/domain/query";
import { cn } from "@/lib/cn";
import { db } from "@/shared/db";
import { formatMoney } from "@/shared/money";

export const metadata: Metadata = { title: "Confirmation" };

type Props = PageProps<"/reservation/[reference]/confirmation">;

export default function ConfirmationPage({ params }: Props) {
  return (
    <Container className="py-8 sm:py-10">
      <BookingSteps current={5} />
      <Suspense fallback={<StepSkeleton />}>
        <ConfirmationStep params={params} />
      </Suspense>
    </Container>
  );
}

type View = { icon: LucideIcon; tone: "success" | "warning" | "danger" | "neutral" | "info"; title: string; text: string; waiting?: boolean };

function viewFor(status: BookingStatus, failure: string | null, paymentProcessing: boolean): View {
  switch (status) {
    case "confirmed":
      return { icon: CircleCheck, tone: "success", title: "Votre réservation est confirmée", text: "Le paiement est reçu et votre billet est émis." };
    case "paid":
      return { icon: LoaderCircle, tone: "success", title: "Paiement reçu", text: "Nous émettons votre billet auprès de la compagnie. Cela prend quelques secondes.", waiting: true };
    case "pending_payment":
    case "draft":
      return {
        icon: LoaderCircle,
        tone: "info",
        title: paymentProcessing ? "Paiement en cours de traitement" : "Nous attendons la confirmation de votre paiement",
        text: "La confirmation vient directement de notre prestataire de paiement, pas de cette page. Vous pouvez la fermer : votre réservation sera confirmée même si vous ne revenez pas.",
        waiting: true,
      };
    case "payment_failed":
      return { icon: CircleX, tone: "danger", title: "Le paiement a été refusé", text: `${failure ?? "Paiement refusé"}. Aucun montant n'a été débité. Vous pouvez réessayer.` };
    case "needs_review":
      return {
        icon: CircleAlert,
        tone: "warning",
        title: "Votre réservation est en cours de vérification",
        text: "Une anomalie a été détectée sur le paiement ou l'émission du billet. Un conseiller traite votre dossier ; aucun complément ne vous sera jamais prélevé.",
      };
    case "expired":
      return { icon: Clock, tone: "neutral", title: "Le délai de paiement est dépassé", text: "Aucun montant n'a été débité. Relancez une recherche pour obtenir les tarifs du moment." };
    case "cancelled":
      return { icon: CircleX, tone: "neutral", title: "Réservation abandonnée", text: "Aucun montant n'a été débité." };
    case "refunded":
    case "partially_refunded":
      return { icon: CircleCheck, tone: "info", title: status === "refunded" ? "Réservation remboursée" : "Réservation remboursée en partie", text: "Le remboursement a été transmis à votre banque." };
  }
}

const toneClasses: Record<View["tone"], string> = {
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  neutral: "bg-subtle text-ink-2",
};

async function ConfirmationStep({ params }: Pick<Props, "params">) {
  const { reference } = await params;
  const { booking, passengers } = await requireGuestBooking(reference);
  const [payment] = await db()<{ status: string; failureReason: string | null; amountReceivedCents: number | null }[]>`
    select status, failure_reason as "failureReason", amount_received_cents as "amountReceivedCents"
      from public.payments where booking_id = ${booking.id} order by attempt desc limit 1`;
  const view = viewFor(booking.status, payment?.failureReason ?? null, payment?.status === "processing");
  const Icon = view.icon;
  const snapshot = booking.offerSnapshot;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem] lg:gap-8">
      <div className="flex flex-col gap-5">
        <section className="flex flex-col items-start gap-4 rounded-xl bg-surface p-6 shadow-card ring-1 ring-line sm:p-8" aria-live="polite">
          <span className={cn("flex size-12 items-center justify-center rounded-full", toneClasses[view.tone])}>
            <Icon className={cn("size-6", view.waiting && "animate-spin")} aria-hidden />
          </span>
          <div className="flex flex-col gap-1.5">
            <h1 className="font-display text-[26px] leading-tight font-medium tracking-tight text-ink sm:text-[30px]">{view.title}</h1>
            <p className="max-w-xl text-[15px] leading-relaxed text-ink-2">{view.text}</p>
          </div>
          <dl className="grid w-full gap-4 border-t border-line pt-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-ink-3">Référence</dt>
              <dd className="tabular text-base font-semibold text-ink">{booking.reference}</dd>
            </div>
            {booking.providerBookingReference && (
              <div>
                <dt className="text-ink-3">Code de réservation compagnie</dt>
                <dd className="tabular text-base font-semibold text-ink">{booking.providerBookingReference}</dd>
              </div>
            )}
            {payment?.amountReceivedCents ? (
              <div>
                <dt className="text-ink-3">Montant payé</dt>
                <dd className="tabular text-base font-semibold text-ink">{formatMoney(payment.amountReceivedCents)}</dd>
              </div>
            ) : null}
          </dl>
          <StatusPoller active={Boolean(view.waiting)} />
          <div className="flex flex-wrap gap-2">
            {booking.status === "payment_failed" && (
              <Link href={`/reservation/${booking.reference}/verification`} className={buttonVariants({ size: "md" })}>
                Réessayer le paiement
              </Link>
            )}
            {(booking.status === "expired" || booking.status === "cancelled") && snapshot && (
              <Link href={`/vols?${searchQueryToParams(snapshot.query)}`} className={buttonVariants({ size: "md" })}>
                Relancer la recherche
              </Link>
            )}
            <Link href="/" className={buttonVariants({ variant: "secondary", size: "md" })}>
              Retour à l&apos;accueil
            </Link>
          </div>
        </section>

        {passengers.length > 0 && (
          <section className="rounded-xl bg-surface p-5 shadow-card ring-1 ring-line sm:p-6">
            <h2 className="mb-3 font-semibold text-ink">Voyageurs</h2>
            <ul className="flex flex-col gap-1.5 text-sm text-ink">
              {passengers.map((p) => (
                <li key={p.position}>
                  {titles[p.title]} {p.givenName} {p.familyName.toUpperCase()}
                </li>
              ))}
            </ul>
            {booking.customerEmail && <p className="mt-3 text-sm text-ink-3">Contact : {booking.customerEmail}</p>}
          </section>
        )}
      </div>

      {snapshot && (
        <div className="lg:sticky lg:top-24">
          <BookingSummary
            itinerary={snapshot.itinerary}
            passengerTypes={snapshot.passengerTypes}
            isDemo={snapshot.isDemo}
            providerAmountCents={booking.providerAmountCents}
            marginCents={booking.marginCents}
            totalCents={booking.amountCents}
            reference={booking.reference}
          />
        </div>
      )}
    </div>
  );
}
