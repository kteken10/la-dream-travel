import type { Metadata } from "next";
import { CircleAlert, CircleCheck, CircleX, Clock, LoaderCircle, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Eyebrow } from "@/components/brand/signature";
import { BookingSteps } from "@/components/booking/booking-steps";
import { BookingSummary } from "@/components/booking/booking-summary";
import { StatusPoller } from "@/components/booking/status-poller";
import { StepSkeleton } from "@/components/booking/step-skeleton";
import { Photo, PhotoCredit } from "@/components/media/photo";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/ui/surfaces";
import { destinationImage } from "@/content/images";
import { requireGuestBooking } from "@/modules/booking";
import { cityName } from "@/modules/flights/domain/airports";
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

type View = {
  icon: LucideIcon;
  tone: "success" | "warning" | "danger" | "neutral" | "info";
  title: string;
  text: string;
  waiting?: boolean;
};

function viewFor(status: BookingStatus, failure: string | null, paymentProcessing: boolean): View {
  switch (status) {
    case "confirmed":
      return {
        icon: CircleCheck,
        tone: "success",
        title: "Votre réservation est confirmée",
        text: "Le paiement est reçu et votre billet est émis.",
      };
    case "paid":
      return {
        icon: LoaderCircle,
        tone: "success",
        title: "Paiement reçu",
        text: "Nous émettons votre billet auprès de la compagnie. Cela prend quelques secondes.",
        waiting: true,
      };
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
      return {
        icon: CircleX,
        tone: "danger",
        title: "Le paiement a été refusé",
        text: `${failure ?? "Paiement refusé"}. Aucun montant n'a été débité. Vous pouvez réessayer.`,
      };
    case "needs_review":
      return {
        icon: CircleAlert,
        tone: "warning",
        title: "Votre réservation est en cours de vérification",
        text: "Une anomalie a été détectée sur le paiement ou l'émission du billet. Un conseiller traite votre dossier ; aucun complément ne vous sera jamais prélevé.",
      };
    case "expired":
      return {
        icon: Clock,
        tone: "neutral",
        title: "Le délai de paiement est dépassé",
        text: "Aucun montant n'a été débité. Relancez une recherche pour obtenir les tarifs du moment.",
      };
    case "cancelled":
      return { icon: CircleX, tone: "neutral", title: "Réservation abandonnée", text: "Aucun montant n'a été débité." };
    case "refunded":
    case "partially_refunded":
      return {
        icon: CircleCheck,
        tone: "info",
        title: status === "refunded" ? "Réservation remboursée" : "Réservation remboursée en partie",
        text: "Le remboursement a été transmis à votre banque.",
      };
  }
}

/** Une case du « talon de billet » : étiquette discrète, valeur lisible. */
function Ticket({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1.5 sm:px-6 sm:first:pl-0 sm:last:pr-0">
      <dt className="text-[10.5px] font-medium tracking-[0.16em] text-ink-3 uppercase">{label}</dt>
      <dd className="tabular text-[18px] font-semibold tracking-[0.02em] text-ink">{value}</dd>
    </div>
  );
}

const toneClasses: Record<View["tone"], string> = {
  success: "bg-success-soft text-success ring-1 ring-success/15",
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
  const destination = snapshot?.query.destination;
  const celebrateImage = booking.status === "confirmed" && destination ? destinationImage(destination) : undefined;
  const celebrate = celebrateImage && destination ? { image: celebrateImage, city: cityName(destination) } : null;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem] lg:gap-8">
      <div className="flex flex-col gap-5">
        <section className="overflow-hidden rounded-[24px] border border-line bg-surface" aria-live="polite">
          {celebrate && (
            <div className="relative h-44 sm:h-56">
              <Photo image={celebrate.image} sizes="(min-width: 1024px) 820px, 100vw" decorative className="object-[50%_30%]" />
              <div aria-hidden className="absolute inset-0 bg-[linear-gradient(90deg,rgb(8_18_31/0.62)_0%,rgb(8_18_31/0.15)_55%,transparent_100%),linear-gradient(180deg,transparent_35%,rgb(8_18_31/0.45)_100%)]" />
              <div className="absolute bottom-5 left-6 flex flex-col gap-2 sm:bottom-6 sm:left-8">
                <Eyebrow inverse>Bon voyage</Eyebrow>
                <p className="font-display text-[38px] leading-none text-white sm:text-[46px]">{celebrate.city}</p>
              </div>
              <PhotoCredit
                image={celebrate.image}
                className="absolute top-3 right-3 rounded-full bg-black/30 px-2.5 py-1 text-white/90 backdrop-blur-sm"
              />
            </div>
          )}
          <div className="flex flex-col items-start gap-6 p-6 sm:p-8">
            <div className="flex items-start gap-4">
              <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-full", toneClasses[view.tone])}>
                <Icon className={cn("size-5", view.waiting && "animate-spin")} aria-hidden />
              </span>
              <div className="flex flex-col gap-1.5">
                <h1 className="font-display text-[30px] leading-tight text-ink sm:text-[34px]">{view.title}</h1>
                <p className="max-w-xl text-[15px] leading-relaxed text-ink-2">{view.text}</p>
              </div>
            </div>
            <dl className="grid w-full gap-5 rounded-2xl bg-subtle p-5 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-line sm:p-6">
              <Ticket label="Référence" value={booking.reference} />
              {booking.providerBookingReference && <Ticket label="Code compagnie" value={booking.providerBookingReference} />}
              {payment?.amountReceivedCents ? <Ticket label="Montant payé" value={formatMoney(payment.amountReceivedCents)} /> : null}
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
          </div>
        </section>

        {passengers.length > 0 && (
          <section className="rounded-[24px] border border-line bg-surface p-6 sm:p-8">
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
