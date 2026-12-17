"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { fulfillBooking } from "@/modules/booking";
import { shouldFulfill, simulatePayment } from "@/modules/payments";
import { toActionError, type ActionResult } from "@/shared/errors";

export async function simulatePaymentAction(sessionId: string, outcome: "succeeded" | "failed"): Promise<ActionResult<never>> {
  let target: string;
  try {
    const { session, result } = await simulatePayment(sessionId, outcome);
    if (shouldFulfill(result)) after(() => fulfillBooking(result.bookingId!).then(() => undefined, (e) => console.error("[émission]", e)));
    target =
      session.channel === "b2c"
        ? `/reservation/${session.reference}/confirmation`
        : session.channel === "b2b"
          ? `/entreprise/paiement/${session.reference}?session=${sessionId}`
          : `/paiement/retour?ref=${session.reference}&session=${sessionId}`;
  } catch (error) {
    return toActionError(error);
  }
  redirect(target);
}
