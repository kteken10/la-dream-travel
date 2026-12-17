import type { Metadata } from "next";
import { CreditCard, FlaskConical } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { simulatePaymentAction } from "@/app/(site)/paiement-simule/actions";
import { ActionButton } from "@/components/booking/action-button";
import { BookingSteps } from "@/components/booking/booking-steps";
import { Alert, Container, Skeleton } from "@/components/ui/surfaces";
import { findSimulatedSession } from "@/modules/payments";
import { formatMoney } from "@/shared/money";

export const metadata: Metadata = { title: "Paiement (simulateur)" };

export default function SimulatedPaymentPage({ params }: PageProps<"/paiement-simule/[sessionId]">) {
  return (
    <Container className="max-w-xl py-8 sm:py-10">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <SimulatedPayment params={params} />
      </Suspense>
    </Container>
  );
}

async function SimulatedPayment({ params }: Pick<PageProps<"/paiement-simule/[sessionId]">, "params">) {
  const { sessionId } = await params;
  const session = await findSimulatedSession(sessionId);
  if (!session) notFound();
  const open = session.status === "open" || session.status === "failed";
  // Parcours du site : retour à la vérification. Lien de paiement de l'agence : page de retour du lien.
  const b2c = session.channel === "b2c";
  const back = b2c
    ? `/reservation/${session.reference}/verification?paiement=annule`
    : `/paiement/retour?ref=${session.reference}&session=${sessionId}&annule=1`;

  return (
    <div className="flex flex-col gap-5">
      {b2c && <BookingSteps current={4} />}
      <Alert tone="info" title="Simulateur de paiement">
        Aucune clé Stripe de test n&apos;est configurée sur cet environnement : ce simulateur remplace la page de paiement. Aucune banque
        n&apos;est contactée. Ses notifications suivent exactement le même traitement que celles de Stripe.
      </Alert>
      <section className="flex flex-col gap-5 rounded-xl bg-surface p-6 shadow-card ring-1 ring-line">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm text-ink-3">Réservation {session.reference}</p>
            <p className="tabular mt-2 font-display text-[44px] leading-none text-ink">{formatMoney(session.amountCents)}</p>
          </div>
          <span className="flex size-11 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
            <FlaskConical className="size-5" aria-hidden />
          </span>
        </div>
        {open ? (
          <>
            {session.status === "failed" && <Alert tone="danger">La tentative précédente a été refusée. Vous pouvez réessayer.</Alert>}
            <div className="flex flex-col gap-3">
              <ActionButton action={simulatePaymentAction.bind(null, sessionId, "succeeded")} className="w-full">
                <CreditCard aria-hidden />
                Simuler un paiement accepté
              </ActionButton>
              <ActionButton action={simulatePaymentAction.bind(null, sessionId, "failed")} variant="secondary" className="w-full">
                Simuler un refus (fonds insuffisants)
              </ActionButton>
            </div>
            <Link href={back} className="self-center text-sm font-medium text-ink-2 hover:text-ink">
              Annuler et revenir
            </Link>
          </>
        ) : (
          <Alert tone="warning" title="Session close">
            Cette session de paiement n&apos;est plus active.
          </Alert>
        )}
      </section>
    </div>
  );
}
