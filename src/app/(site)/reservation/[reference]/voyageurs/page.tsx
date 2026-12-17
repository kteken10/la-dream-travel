import type { Metadata } from "next";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BookingSteps } from "@/components/booking/booking-steps";
import { BookingSummary } from "@/components/booking/booking-summary";
import { StepSkeleton } from "@/components/booking/step-skeleton";
import { TravellersForm } from "@/components/booking/travellers-form";
import { Container } from "@/components/ui/surfaces";
import { requireGuestBooking } from "@/modules/booking";
import { todayIso } from "@/shared/format";

export const metadata: Metadata = { title: "Voyageurs" };

type Props = PageProps<"/reservation/[reference]/voyageurs">;

export default function TravellersPage({ params, searchParams }: Props) {
  return (
    <Container className="py-8 sm:py-10">
      <BookingSteps current={2} />
      <Suspense fallback={<StepSkeleton />}>
        <TravellersStep params={params} searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function TravellersStep({ params, searchParams }: Props) {
  const [{ reference }, query] = await Promise.all([params, searchParams]);
  const { booking, passengers } = await requireGuestBooking(reference);
  if (booking.status !== "draft" || !booking.offerSnapshot) redirect(`/reservation/${booking.reference}`);
  await io();
  const snapshot = booking.offerSnapshot;
  const slices = snapshot.itinerary.slices;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem] lg:gap-8">
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-display text-[28px] leading-tight font-medium tracking-tight text-ink">Qui voyage ?</h1>
          <p className="text-[15px] text-ink-2">Le premier adulte est le titulaire de la réservation.</p>
        </div>
        <TravellersForm
          reference={booking.reference}
          passengerTypes={snapshot.passengerTypes}
          departureDate={slices[0]!.departingAt.slice(0, 10)}
          lastFlightDate={slices[slices.length - 1]!.arrivingAt.slice(0, 10)}
          today={todayIso()}
          initialPassengers={passengers}
          initialContact={{ email: booking.customerEmail ?? "", phone: booking.customerPhone ?? "" }}
          reused={query.repris === "1" && passengers.length > 0}
        />
      </div>
      <div className="order-first lg:sticky lg:top-24 lg:order-none">
        <BookingSummary
          collapsible
          itinerary={snapshot.itinerary}
          passengerTypes={snapshot.passengerTypes}
          isDemo={snapshot.isDemo}
          providerAmountCents={booking.providerAmountCents}
          marginCents={booking.marginCents}
          totalCents={booking.amountCents}
          reference={booking.reference}
        />
      </div>
    </div>
  );
}
