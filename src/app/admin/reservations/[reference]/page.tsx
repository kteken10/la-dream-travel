import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { AccessDenied } from "@/components/admin/access-denied";
import { HistoryList } from "@/components/admin/history-list";
import { AcceptReviewDialog, RefundDialog, RetryRefundButton } from "@/components/billing/billing-dialogs";
import { DocumentKindTag } from "@/components/billing/document-kind-tag";
import { StatusGlyph } from "@/components/ui/status";
import { PaymentLinkPanel } from "@/components/admin/payment-link-panel";
import { BookingStatusBadge, DeliveryCountBadge, EventOutcomeBadge, PaymentStatusBadge } from "@/components/admin/status-badge";
import { Alert, Skeleton } from "@/components/ui/surfaces";
import { can } from "@/modules/access/permissions";
import { requirePermission } from "@/modules/auth";
import { loadBookingDetail, type BookingDetail } from "@/modules/backoffice/application/queries";
import { summarizeCollections } from "@/modules/backoffice/domain/collections";
import { channelLabels, eventTypeLabels, providerLabels } from "@/modules/backoffice/domain/history";
import { isPast, type OfferSnapshot } from "@/modules/booking";
import { passengerTypeLabels, titles } from "@/modules/booking/domain/travellers";
import { cityName } from "@/modules/flights/domain/airports";
import { providerNames } from "@/modules/search/domain/view";
import { loadBookingInvoicing, type BookingInvoicing } from "@/modules/invoicing";
import { documentCauseLabels } from "@/modules/invoicing/domain/documents";
import { isStripeConfigured, serverEnv } from "@/shared/env";
import { formatDayFull, formatTimestamp } from "@/shared/format";
import { formatMoney } from "@/shared/money";

type Props = PageProps<"/admin/reservations/[reference]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await params).reference };
}

export default function BookingDetailPage({ params }: Props) {
  return (
    <>
      <Link href="/admin/reservations" className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-ink-2 hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden />
        Réservations
      </Link>
      <Suspense fallback={<Skeleton className="h-[32rem] rounded-xl" />}>
        <BookingDetailView params={params} />
      </Suspense>
    </>
  );
}

async function BookingDetailView({ params }: Pick<Props, "params">) {
  const { reference } = await params;
  const user = await requirePermission("bookings.read_all", `/admin/reservations/${reference}`);
  if (!user) return <AccessDenied />;
  if (!/^RES-\d{3,}$/.test(reference)) notFound();
  const booking = await loadBookingDetail(user, reference);
  if (!booking) notFound();
  const billing = await loadBookingInvoicing(user, booking.id, booking.status);
  const canRefund = can(user, "payments.refund");
  // Valider n'a de sens que si l'encaissé net couvre exactement la réservation et que rien n'est encore facturé.
  const canAccept =
    booking.status === "needs_review" &&
    can(user, "bookings.resolve_review") &&
    billing.reconciliation.netCollectedCents === booking.amountCents &&
    billing.reconciliation.netInvoicedCents === 0;
  await io(); // l'expiration des sessions dépend de l'heure courante

  const received = booking.payments
    .filter((p) => ["succeeded", "partially_refunded", "refunded"].includes(p.status))
    .reduce((sum, p) => sum + (p.amountReceivedCents ?? p.amountCents), 0);
  const refunded = booking.payments.reduce((sum, p) => sum + p.refundedCents, 0);
  const money = summarizeCollections([{ status: booking.status, amountCents: booking.amountCents, receivedCents: received, refundedCents: refunded }]);
  const openLink = booking.payments.find(
    (p) => (p.status === "open" || p.status === "failed") && p.checkoutUrl && (!p.expiresAt || !isPast(p.expiresAt)),
  );
  // Un brouillon appartient au parcours du client : l'agence n'envoie de lien que pour une réservation en attente.
  const payable = booking.status === "pending_payment" || booking.status === "payment_failed";
  const snapshot = booking.offerSnapshot as OfferSnapshot | null;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-[28px] leading-tight tracking-[-0.025em] text-ink sm:text-[32px]">{booking.reference}</h1>
          <BookingStatusBadge status={booking.status} prominent />
        </div>
        <p className="text-[15px] text-ink-2">
          {booking.customerName ?? "Client non renseigné"} · {channelLabels[booking.channel]} · créée le {formatTimestamp(booking.createdAt)}
        </p>
      </header>

      {booking.status === "needs_review" && (
        <Alert tone="danger" title="Réservation à vérifier" action={canAccept ? <AcceptReviewDialog bookingId={booking.id} amountCents={booking.amountCents} /> : undefined}>
          {booking.reviewReason ?? "Une anomalie a été détectée sur le paiement ou l'émission du billet."}{" "}
          {canAccept
            ? "L'encaissé correspond au montant attendu : vous pouvez valider l'encaissement, ou rembourser."
            : canRefund
              ? "Remboursez l'écart ou le paiement concerné depuis « Tentatives de paiement » : l'avoir éventuel est émis automatiquement."
              : "Un administrateur doit rembourser l'écart ; l'avoir éventuel sera émis automatiquement."}
        </Alert>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {payable && (
            <PaymentLinkPanel
              key={openLink?.checkoutUrl ?? "none"}
              reference={booking.reference}
              amountCents={booking.amountCents}
              existingUrl={openLink?.checkoutUrl ? absolute(openLink.checkoutUrl) : null}
              canCreate={can(user, "payments.create_link")}
              simulator={!isStripeConfigured()}
            />
          )}

          <Card title="Montants">
            <dl className="tabular grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
              {booking.providerAmountCents !== null && booking.marginCents !== null && (
                <>
                  <dt className="text-ink-2">Tarif du fournisseur</dt>
                  <dd className="text-right text-ink">{formatMoney(booking.providerAmountCents)}</dd>
                  <dt className="text-ink-2">Frais de service (marge)</dt>
                  <dd className="text-right text-ink">{formatMoney(booking.marginCents)}</dd>
                </>
              )}
              <dt className="font-semibold text-ink">Montant de la réservation</dt>
              <dd className="text-right font-semibold text-ink">{formatMoney(booking.amountCents)}</dd>
              <dt className="text-ink-2">Encaissé{refunded > 0 ? " (net des remboursements)" : ""}</dt>
              <dd className="text-right text-ink">{formatMoney(money.collectedCents)}</dd>
              <dt className="text-ink-2">Reste à encaisser</dt>
              <dd className="text-right text-ink">{formatMoney(money.remainingCents)}</dd>
              {money.overpaidCents > 0 && (
                <>
                  <dt className="text-danger">Trop-perçu à rembourser</dt>
                  <dd className="text-right text-danger">{formatMoney(money.overpaidCents)}</dd>
                </>
              )}
            </dl>
          </Card>

          <BillingCard billing={billing} />

          {snapshot ? (
            <Card title="Voyage">
              <div className="flex flex-col gap-3 text-sm">
                <p className="text-ink">
                  <span className="font-semibold">
                    {cityName(snapshot.query.origin)} → {cityName(snapshot.query.destination)}
                  </span>
                  <span className="text-ink-2">
                    {" "}
                    · {formatDayFull(snapshot.query.departureDate)}
                    {snapshot.query.returnDate ? ` – ${formatDayFull(snapshot.query.returnDate)}` : " · aller simple"}
                  </span>
                </p>
                <p className="text-ink-2">
                  {snapshot.itinerary.owner.name}{booking.provider ? ` · ${providerNames[booking.provider]}` : ""}
                  {booking.providerBookingReference && (
                    <>
                      {" "}
                      · code compagnie <span className="font-mono font-semibold text-ink">{booking.providerBookingReference}</span>
                    </>
                  )}
                </p>
                {booking.passengers.length > 0 && (
                  <ul className="flex flex-col divide-y divide-line border-t border-line">
                    {booking.passengers.map((p) => (
                      <li key={p.position} className="flex flex-wrap justify-between gap-x-4 py-2">
                        <span className="text-ink">
                          {titles[p.title as keyof typeof titles] ?? ""} {p.givenName} {p.familyName.toUpperCase()}
                        </span>
                        <span className="text-ink-3">
                          {passengerTypeLabels[p.type as keyof typeof passengerTypeLabels]} · né(e) le {formatDayFull(p.bornOn)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          ) : booking.description ? (
            <Card title="Objet">
              <p className="text-sm text-ink-2">{booking.description}</p>
            </Card>
          ) : null}

          {(booking.customerEmail || booking.customerPhone) && (
            <Card title="Contact">
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-ink-3">Email</dt>
                  <dd className="break-all text-ink">{booking.customerEmail ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-ink-3">Téléphone</dt>
                  <dd className="tabular text-ink">{booking.customerPhone ?? "—"}</dd>
                </div>
              </dl>
            </Card>
          )}

          <Card title="Tentatives de paiement" count={booking.payments.length}>
            {booking.payments.length === 0 ? (
              <p className="text-sm text-ink-2">Aucune tentative pour l&apos;instant.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {booking.payments.map((p) => (
                  <li key={p.id} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium text-ink">
                        Tentative n° {p.attempt} <span className="font-normal text-ink-3">· {providerLabels[p.provider] ?? p.provider}</span>
                        {p.source === "external" && <span className="font-normal text-ink-3"> · reçu hors lien</span>}
                      </span>
                      <PaymentStatusBadge status={p.status} />
                    </div>
                    <p className="tabular text-[13px] text-ink-2">
                      {formatMoney(p.amountCents)} attendus
                      {p.amountReceivedCents !== null && ` · ${formatMoney(p.amountReceivedCents)} reçus`}
                      {p.refundedCents > 0 && ` · ${formatMoney(p.refundedCents)} remboursés`} · {formatTimestamp(p.createdAt)}
                    </p>
                    {p.failureReason && <p className="text-[13px] text-danger">{p.failureReason}</p>}
                    {(p.paymentIntentId || p.checkoutSessionId) && (
                      <p className="truncate font-mono text-[11px] text-ink-3">{p.paymentIntentId ?? p.checkoutSessionId}</p>
                    )}
                    <PaymentRefunds
                      payment={p}
                      refunds={billing.refunds.filter((r) => r.paymentId === p.id)}
                      canRefund={canRefund}
                      invoiced={billing.current !== null}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Notifications de paiement reçues" count={booking.events.length}>
            {booking.events.length === 0 ? (
              <p className="text-sm text-ink-2">Aucune notification reçue.</p>
            ) : (
              <EventsList events={booking.events} />
            )}
          </Card>
        </div>

        <Card title="Historique" className="min-w-0 lg:sticky lg:top-8">
          {booking.history.length ? <HistoryList items={booking.history} /> : <p className="text-sm text-ink-2">Aucune opération.</p>}
        </Card>
      </div>
    </div>
  );
}

/** Le simulateur renvoie un chemin relatif ; le lien envoyé au client doit être complet. */
function absolute(url: string): string {
  return url.startsWith("/") ? `${serverEnv().APP_URL}${url}` : url;
}

function Card({ title, count, className, children }: { title: string; count?: number; className?: string; children: ReactNode }) {
  return (
    <section className={`rounded-xl border border-line bg-surface p-5 ${className ?? ""}`}>
      <h2 className="mb-3 flex items-center gap-2 font-semibold text-ink">
        {title}
        {count !== undefined && count > 0 && <span className="tabular rounded-full bg-muted px-1.5 text-xs font-medium text-ink-3">{count}</span>}
      </h2>
      {children}
    </section>
  );
}

function EventsList({ events }: { events: BookingDetail["events"] }) {
  return (
    <ul className="flex flex-col divide-y divide-line">
      {events.map((e) => (
        <li key={e.id} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-ink">{eventTypeLabels[e.type] ?? e.type}</span>
            <span className="flex flex-wrap gap-1.5">
              <DeliveryCountBadge count={e.deliveryCount} />
              <EventOutcomeBadge outcome={e.outcome} />
            </span>
          </div>
          {e.detail && <p className="text-[13px] text-ink-2">{e.detail}</p>}
          <p className="tabular text-xs text-ink-3">
            {e.amountCents !== null && `${formatMoney(e.amountCents)} · `}
            {providerLabels[e.provider] ?? e.provider} · reçue le {formatTimestamp(e.receivedAt)}
            {e.deliveryCount > 1 && `, dernière réception le ${formatTimestamp(e.lastReceivedAt)}`}
          </p>
          <p className="truncate font-mono text-[11px] text-ink-3">{e.providerEventId}</p>
        </li>
      ))}
    </ul>
  );
}

function BillingCard({ billing }: { billing: BookingInvoicing }) {
  const { reconciliation: r } = billing;
  const state =
    r.state === "balanced"
      ? { kind: "done" as const, text: "Rapproché : l'encaissé net est entièrement facturé" }
      : r.state === "awaiting_decision"
        ? { kind: "waiting" as const, text: "Écart en attente de la décision de l'agence" }
        : r.state === "to_check"
          ? { kind: "attention" as const, text: `Écart de ${formatMoney(Math.abs(r.gapCents))} : à vérifier` }
          : null;
  return (
    <Card title="Facturation" count={billing.documents.length}>
      {billing.documents.length === 0 ? (
        <p className="text-sm text-ink-2">
          {billing.ledger.collectedCents > 0
            ? "Aucun document : cet encaissement n'a pas été facturé."
            : "Aucun document. La facture est émise automatiquement à la confirmation du paiement."}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {billing.documents.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 first:pt-0">
              <span className="flex min-w-0 items-center gap-2.5">
                <Link href={`/admin/factures/${d.displayNumber}`} className="tabular font-semibold text-accent hover:text-accent-hover">
                  {d.displayNumber}
                </Link>
                <DocumentKindTag kind={d.kind} />
                <span className="truncate text-[13px] text-ink-3">
                  {documentCauseLabels[d.cause]}
                  {d.replacedBy ? ` · remplacée par ${d.replacedBy}` : ""}
                </span>
              </span>
              <span className="tabular text-sm font-medium text-ink">
                {d.kind === "credit_note" ? `−${formatMoney(d.totalCents)}` : formatMoney(d.totalCents)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {state && (
        <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
          <dl className="tabular grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-ink-2">Encaissé net (paiements − remboursements)</dt>
            <dd className="text-right text-ink">{formatMoney(r.netCollectedCents)}</dd>
            <dt className="text-ink-2">Facturé net (factures − avoirs)</dt>
            <dd className="text-right text-ink">{formatMoney(r.netInvoicedCents)}</dd>
          </dl>
          <p className="flex items-center gap-2 text-[13px] font-medium text-ink">
            <StatusGlyph kind={state.kind} />
            {state.text}
          </p>
        </div>
      )}
    </Card>
  );
}

const refundStatusText = { pending: "en cours", succeeded: "confirmé", failed: "refusé" } as const;

function PaymentRefunds({
  payment,
  refunds,
  canRefund,
  invoiced,
}: {
  payment: BookingDetail["payments"][number];
  refunds: BookingInvoicing["refunds"];
  canRefund: boolean;
  invoiced: boolean;
}) {
  const pending = refunds.filter((r) => r.status === "pending").reduce((s, r) => s + r.amountCents, 0);
  const refundable = ["succeeded", "partially_refunded"].includes(payment.status) && payment.amountReceivedCents !== null
    ? payment.amountReceivedCents - payment.refundedCents - pending
    : 0;
  if (refunds.length === 0 && !(canRefund && refundable > 0 && payment.paymentIntentId)) return null;
  return (
    <div className="mt-1 flex flex-col gap-2">
      {refunds.length > 0 && (
        <ul className="flex flex-col gap-1.5 rounded-lg bg-subtle/70 px-3 py-2.5">
          {refunds.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-[13px]">
              <span className="flex min-w-0 flex-1 items-start gap-2">
                <StatusGlyph kind={r.status === "succeeded" ? "returned" : r.status === "failed" ? "failed" : "progress"} className="mt-0.5" />
                <span className="flex min-w-0 flex-col">
                  <span className="text-ink">
                    Remboursement de <span className="tabular font-medium">{formatMoney(r.amountCents)}</span> {refundStatusText[r.status]}
                  </span>
                  <span className="text-ink-3">{r.failureReason ?? r.reason}</span>
                </span>
              </span>
              <span className="flex items-center gap-3">
                {r.creditNote && (
                  <Link href={`/admin/factures/${r.creditNote}`} className="tabular font-medium text-accent hover:text-accent-hover">
                    {r.creditNote}
                  </Link>
                )}
                {r.status === "pending" && canRefund && <RetryRefundButton refundId={r.id} />}
              </span>
            </li>
          ))}
        </ul>
      )}
      {canRefund && refundable > 0 && payment.paymentIntentId && (
        <div>
          <RefundDialog
            paymentId={payment.id}
            refundableCents={refundable}
            invoiced={invoiced}
            providerLabel={providerLabels[payment.provider] ?? payment.provider}
            triggerLabel={payment.refundedCents > 0 ? "Rembourser encore" : "Rembourser"}
          />
        </div>
      )}
    </div>
  );
}
