import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireGuestBooking } from "@/modules/booking";
import { guestStepFor } from "@/modules/booking/domain/status";

/** /reservation/RES-004 : renvoie vers l'étape où en est la réservation. */
export default function BookingPage({ params }: PageProps<"/reservation/[reference]">) {
  return (
    <Suspense>
      <Redirect params={params} />
    </Suspense>
  );
}

async function Redirect({ params }: { params: PageProps<"/reservation/[reference]">["params"] }): Promise<never> {
  const { reference } = await params;
  const { booking, passengers } = await requireGuestBooking(reference);
  redirect(`/reservation/${booking.reference}/${guestStepFor(booking.status, passengers.length > 0)}`);
}
