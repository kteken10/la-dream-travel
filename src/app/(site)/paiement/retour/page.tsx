import type { Metadata } from "next";
import { CircleAlert, CircleCheck, CircleX, Clock, LoaderCircle, type LucideIcon } from "lucide-react";
import { io } from "next/cache";
import { Suspense } from "react";
import { StatusPoller } from "@/components/booking/status-poller";
import { buttonVariants } from "@/components/ui/button";
import { Container, Skeleton } from "@/components/ui/surfaces";
import { findPaymentReturn, type PaymentReturn } from "@/modules/payments";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/shared/money";

export const metadata: Metadata = { title: "Paiement", robots: { index: false } };

type Props = PageProps<"/paiement/retour">;

/** Retour d'un lien de paiement envoyé par l'agence (réservations de l'agence et des entreprises). */
export default function PaymentReturnPage({ searchParams }: Props) {
  return (
    <Container className="flex max-w-xl justify-center py-10 sm:py-16">
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <PaymentReturnView searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

type View = { icon: LucideIcon; tone: string; title: string; text: string; waiting?: boolean; resume?: string };

function viewFor(p: PaymentReturn, cancelled: boolean): View {
  const amount = formatMoney(p.amountCents);
  switch (p.bookingStatus) {
    case "paid":
    case "confirmed":
      return { icon: CircleCheck, tone: "bg-success-soft text-success", title: "Paiement reçu", text: `Merci : votre paiement de ${amount} est confirmé.` };
    case "needs_review":
      return {
        icon: CircleAlert,
        tone: "bg-warning-soft text-warning",
        title: "Paiement reçu, vérification en cours",
        text: "Notre agence vérifie ce paiement et revient vers vous. Aucun complément ne vous sera prélevé sans votre accord.",
      };
    case "payment_failed":
      return {
        icon: CircleX,
        tone: "bg-danger-soft text-danger",
        title: "Le paiement a été refusé",
        text: `${p.failureReason ?? "Paiement refusé"}. Aucun montant n'a été débité.`,
        resume: p.resumeUrl ?? undefined,
      };
    case "expired":
    case "cancelled":
      return { icon: Clock, tone: "bg-subtle text-ink-2", title: "Ce lien n'est plus valable", text: "Aucun montant n'a été débité. Contactez l'agence pour recevoir un nouveau lien." };
    default:
      if (cancelled) {
        return {
          icon: Clock,
          tone: "bg-subtle text-ink-2",
          title: "Paiement interrompu",
          text: "Vous êtes revenu sans payer : aucun montant n'a été débité.",
          resume: p.resumeUrl ?? undefined,
        };
      }
      return {
        icon: LoaderCircle,
        tone: "bg-info-soft text-info",
        title: "Nous attendons la confirmation de votre paiement",
        text: "La confirmation vient directement de notre prestataire de paiement. Vous pouvez fermer cette page : le paiement sera pris en compte même si vous ne revenez pas.",
        waiting: true,
      };
  }
}

async function PaymentReturnView({ searchParams }: Pick<Props, "searchParams">) {
  const { ref, session, annule } = await searchParams;
  await io();
  const payment = typeof ref === "string" && typeof session === "string" ? await findPaymentReturn(ref, session) : null;

  if (!payment) {
    return (
      <section className="flex w-full flex-col gap-3 rounded-xl bg-surface p-6 shadow-card ring-1 ring-line">
        <h1 className="font-display text-2xl font-medium tracking-tight text-ink">Paiement</h1>
        <p className="text-[15px] text-ink-2">
          Nous ne pouvons pas afficher l&apos;état de ce paiement depuis ce lien. Si vous avez payé, l&apos;agence reçoit la confirmation
          directement de notre prestataire de paiement : vous n&apos;avez rien d&apos;autre à faire.
        </p>
      </section>
    );
  }

  const view = viewFor(payment, annule === "1");
  const Icon = view.icon;
  return (
    <section className="flex w-full flex-col gap-5 rounded-xl bg-surface p-6 shadow-card ring-1 ring-line">
      <span className={cn("grid size-12 place-items-center rounded-full", view.tone)}>
        <Icon className={cn("size-6", view.waiting && "animate-spin [animation-duration:2s]")} aria-hidden />
      </span>
      <div className="flex flex-col gap-1.5">
        <h1 className="font-display text-2xl font-medium tracking-tight text-ink">{view.title}</h1>
        <p className="text-[15px] text-ink-2">{view.text}</p>
      </div>
      <dl className="grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm">
        <div>
          <dt className="text-ink-3">Référence</dt>
          <dd className="font-semibold text-ink">{payment.reference}</dd>
        </div>
        <div>
          <dt className="text-ink-3">Montant</dt>
          <dd className="tabular font-semibold text-ink">{formatMoney(payment.amountCents)}</dd>
        </div>
      </dl>
      {view.resume && (
        <a href={view.resume} className={buttonVariants({ className: "self-start" })}>
          Reprendre le paiement
        </a>
      )}
      <StatusPoller active={Boolean(view.waiting)} />
    </section>
  );
}
