import type { Metadata } from "next";
import { ArrowLeft, ReceiptText } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { HistoryList } from "@/components/admin/history-list";
import { AuthorActions, DecisionPanel, PayRequestButton } from "@/components/b2b/request-actions";
import { CompanyAccessDenied } from "@/components/b2b/company-access-denied";
import { RequestStatus } from "@/components/b2b/request-status";
import { BookingSummary } from "@/components/booking/booking-summary";
import { StatusPoller } from "@/components/booking/status-poller";
import { Alert, Skeleton } from "@/components/ui/surfaces";
import { requireUser } from "@/modules/auth";
import { loadRequest, type RequestDetail } from "@/modules/b2b";
import { requestActions } from "@/modules/b2b/domain/requests";
import { titles } from "@/modules/booking/domain/travellers";
import { cityName } from "@/modules/flights/domain/airports";
import { formatDayFull, formatTimestamp } from "@/shared/format";
import { formatMoney } from "@/shared/money";

type Props = PageProps<"/entreprise/demandes/[reference]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Demande ${(await params).reference}` };
}

export default function RequestPage({ params, searchParams }: Props) {
  return (
    <>
      <Link href="/entreprise/demandes" className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-ink-2 hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden />
        Demandes de voyage
      </Link>
      <Suspense fallback={<Skeleton className="h-[32rem] rounded-xl" />}>
        <RequestView params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function RequestView({ params, searchParams }: Props) {
  const [{ reference }, query] = await Promise.all([params, searchParams]);
  const user = await requireUser(`/entreprise/demandes/${reference}`);
  if (!user.org || !user.orgRole) return <CompanyAccessDenied reason="Ce compte n'est rattaché à aucune entreprise cliente." />;
  if (!/^DV-\d{4,}$/.test(reference)) notFound();
  // Une demande d'une autre entreprise, ou d'un collègue pour un collaborateur, est invisible (RLS) : 404, sans rien révéler.
  const request = await loadRequest(user, reference);
  if (!request) notFound();

  const actions = requestActions({ userId: user.id, orgRole: user.orgRole }, { requesterId: request.requesterId, status: request.status, bookingStatus: request.booking?.status ?? null });
  const author = request.requesterId === user.id;
  const snapshot = request.offerSnapshot;
  const sent = query.envoyee === "1";
  const paymentReturn = query.paiement === "retour";
  const paymentCancelled = query.paiement === "annule";
  const awaitingConfirmation = paymentReturn && request.status === "approved" && request.booking?.status === "pending_payment";

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-[28px] leading-tight tracking-[-0.025em] text-ink sm:text-[32px]">
            {cityName(request.route.origin)} → {cityName(request.route.destination)}
          </h1>
          <RequestStatus status={request.status} prominent />
        </div>
        <p className="text-[15px] text-ink-2">
          <span className="tabular font-medium text-ink">{request.reference}</span> · demandée par {author ? "vous" : request.requesterName} le{" "}
          {formatTimestamp(request.createdAt)}
        </p>
      </header>

      {sent && request.status === "pending_approval" && (
        <Alert tone="success" title="Demande envoyée">
          Elle apparaît chez les managers de {user.org.name}. Le prix sera revérifié auprès de la compagnie au moment de l&apos;approbation.
        </Alert>
      )}
      <StateNotice request={request} author={author} actions={actions} />
      {paymentCancelled && actions.pay && <Alert tone="info">Paiement interrompu : rien n&apos;a été débité. Vous pouvez reprendre quand vous voulez.</Alert>}
      {awaitingConfirmation && (
        <Alert tone="info" title="Paiement en cours de confirmation">
          La réservation est confirmée dès que le prestataire de paiement nous notifie, en général en quelques secondes.
          <StatusPoller active />
        </Alert>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card title="Voyageur et motif">
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
              <dt className="text-ink-3">Voyageur</dt>
              <dd className="text-ink">
                {titles[request.traveler.title]} {request.traveler.givenName} {request.traveler.familyName}
              </dd>
              <dt className="text-ink-3">Date de naissance</dt>
              <dd className="tabular text-ink">{formatDayFull(request.traveler.bornOn)}</dd>
              <dt className="text-ink-3">Motif du déplacement</dt>
              <dd className="leading-relaxed whitespace-pre-line text-ink">{request.justification}</dd>
              {request.decidedByName && request.decidedAt && (
                <>
                  <dt className="text-ink-3">{request.status === "rejected" ? "Refusée par" : "Approuvée par"}</dt>
                  <dd className="text-ink">
                    {request.decidedByName} · {formatTimestamp(request.decidedAt)}
                  </dd>
                </>
              )}
              {request.decisionComment && (
                <>
                  <dt className="text-ink-3">Commentaire</dt>
                  <dd className="leading-relaxed text-ink">« {request.decisionComment} »</dd>
                </>
              )}
            </dl>
          </Card>

          {request.booking && (
            <Card title="Réservation">
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <p className="text-ink-2">
                  Réservation <span className="tabular font-semibold text-ink">{request.booking.reference}</span>
                  {request.status === "booked" ? ", payée par l'entreprise" : ", en attente de paiement"}
                </p>
                {request.invoiceNumber && (
                  <Link
                    href={`/entreprise/factures/${request.invoiceNumber}`}
                    className="inline-flex items-center gap-1.5 font-medium text-accent-ink underline decoration-sky/60 underline-offset-4 hover:decoration-accent"
                  >
                    <ReceiptText className="size-4" aria-hidden />
                    Facture {request.invoiceNumber}
                  </Link>
                )}
              </div>
            </Card>
          )}

          <Card title="Historique">
            {request.history.length ? <HistoryList items={request.history} /> : <p className="text-sm text-ink-3">Aucune opération enregistrée.</p>}
          </Card>
        </div>

        <div className="flex flex-col gap-6 lg:sticky lg:top-8">
          {actions.decide && <DecisionPanel reference={request.reference} totalCents={request.totalCents} limitCents={user.org.approvalLimitCents} />}
          <BookingSummary
            itinerary={snapshot.itinerary}
            passengerTypes={snapshot.passengerTypes}
            isDemo={snapshot.isDemo}
            providerAmountCents={request.providerAmountCents}
            marginCents={request.marginCents}
            totalCents={request.totalCents}
            footer={
              actions.pay ? (
                <div className="flex flex-col gap-2">
                  <PayRequestButton reference={request.reference} totalCents={request.totalCents} />
                  <p className="text-xs leading-relaxed text-ink-3">Payé par l&apos;entreprise ; la facture est émise à son nom dès la confirmation du paiement.</p>
                </div>
              ) : undefined
            }
          />
        </div>
      </div>
    </div>
  );
}

/** Ce qu'il se passe maintenant et ce que chacun peut faire, selon le statut et le rôle. */
function StateNotice({ request, author, actions }: { request: RequestDetail; author: boolean; actions: ReturnType<typeof requestActions> }) {
  switch (request.status) {
    case "pending_approval":
      return author ? (
        <Alert tone="info" action={actions.cancel ? <AuthorActions reference={request.reference} canAccept={false} canCancel newTotalCents={request.totalCents} /> : undefined}>
          En attente de la décision d&apos;un manager. Vous pouvez encore l&apos;annuler.
        </Alert>
      ) : null;
    case "price_changed": {
      const before = request.previousTotalCents !== null ? formatMoney(request.previousTotalCents) : "le prix demandé";
      return (
        <Alert
          tone="warning"
          title={`Le prix est passé de ${before} à ${formatMoney(request.totalCents)}`}
          action={author ? <AuthorActions reference={request.reference} canAccept={actions.acceptPrice} canCancel={actions.cancel} newTotalCents={request.totalCents} /> : undefined}
        >
          {author
            ? "La compagnie a modifié son tarif au moment de l'approbation. Acceptez le nouveau prix pour renvoyer la demande en approbation, ou annulez-la."
            : `La compagnie a modifié son tarif au moment de l'approbation : ${request.requesterName} doit accepter le nouveau prix avant toute réservation.`}
        </Alert>
      );
    }
    case "approved":
      return actions.pay ? null : (
        <Alert tone="success" title="Demande approuvée">
          {author ? "Un responsable de l'entreprise règle la réservation ; le billet est émis dès la confirmation du paiement." : "En attente du paiement par l'entreprise."}
        </Alert>
      );
    case "booked":
      return (
        <Alert tone="success" title="Voyage réservé">
          Paiement confirmé{request.booking ? ` pour la réservation ${request.booking.reference}` : ""} ; la facture est établie au nom de l&apos;entreprise.
        </Alert>
      );
    case "rejected":
      return (
        <Alert tone="danger" title="Demande refusée">
          {request.decisionComment ? `Motif : « ${request.decisionComment} »` : "Aucun motif indiqué."}
        </Alert>
      );
    case "expired":
      return (
        <Alert tone="info" title="Offre expirée">
          Ce vol n&apos;est plus proposé à ce tarif par la compagnie. <Link href="/#recherche">Relancer une recherche</Link> pour faire une nouvelle demande.
        </Alert>
      );
    case "cancelled":
      return <Alert tone="info">Demande annulée par {author ? "vous" : request.requesterName}.</Alert>;
  }
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-5">
      <h2 className="mb-4 font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

