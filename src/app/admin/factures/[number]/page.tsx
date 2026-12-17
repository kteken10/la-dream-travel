import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { AccessDenied } from "@/components/admin/access-denied";
import { CorrectInvoiceDialog } from "@/components/billing/billing-dialogs";
import { DocumentKindTag } from "@/components/billing/document-kind-tag";
import { InvoiceSheet } from "@/components/billing/invoice-sheet";
import { PrintButton } from "@/components/billing/print-button";
import { Alert, Skeleton } from "@/components/ui/surfaces";
import { can } from "@/modules/access/permissions";
import { requirePermission } from "@/modules/auth";
import { loadDocument } from "@/modules/invoicing";
import { documentCauseLabels, documentKindLabels, isDocumentNumber } from "@/modules/invoicing/domain/documents";
import { formatTimestamp } from "@/shared/format";
import { formatMoney } from "@/shared/money";

type Props = PageProps<"/admin/factures/[number]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await params).number };
}

export default function DocumentPage({ params }: Props) {
  return (
    <>
      <Link href="/admin/factures" className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-ink-2 hover:text-ink print:hidden">
        <ArrowLeft className="size-4" aria-hidden />
        Factures et avoirs
      </Link>
      <Suspense fallback={<Skeleton className="h-[48rem] rounded-2xl" />}>
        <DocumentView params={params} />
      </Suspense>
    </>
  );
}

const docHref = (n: string) => `/admin/factures/${n}`;

async function DocumentView({ params }: Pick<Props, "params">) {
  const { number } = await params;
  const user = await requirePermission("invoices.read", `/admin/factures/${number}`);
  if (!user) return <AccessDenied />;
  if (!isDocumentNumber(number)) notFound();
  const doc = await loadDocument(user, number);
  if (!doc) notFound();

  const credited = doc.creditNotes.reduce((s, c) => s + c.totalCents, 0);
  const correctable = doc.kind === "invoice" && !doc.replacedBy && credited === 0 && can(user, "invoices.correct");

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="tabular font-display text-[28px] leading-tight tracking-[-0.025em] text-ink sm:text-[32px]">{doc.displayNumber}</h1>
          <DocumentKindTag kind={doc.kind} />
        </div>
        <div className="flex flex-wrap gap-2">
          {correctable && (
            <CorrectInvoiceDialog invoiceId={doc.id} displayNumber={doc.displayNumber} name={doc.billTo.name ?? ""} email={doc.billTo.email ?? ""} />
          )}
          <PrintButton />
        </div>
      </header>

      {doc.kind === "invoice" && (doc.replacedBy || credited === doc.totalCents) && (
        <Alert tone="info" title={doc.replacedBy ? "Facture annulée et remplacée" : "Facture entièrement créditée"} className="print:hidden">
          {doc.replacedBy ? (
            <>
              Annulée par l&apos;avoir {doc.creditNotes.at(-1)?.displayNumber}, remplacée par{" "}
              <Link href={docHref(doc.replacedBy)}>{doc.replacedBy}</Link>. Elle reste consultable, telle qu&apos;émise.
            </>
          ) : (
            "Les avoirs émis couvrent tout son montant. Elle reste consultable, telle qu'émise."
          )}
        </Alert>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[1fr_20rem]">
        <InvoiceSheet
          doc={{
            ...doc,
            bookingReference: doc.booking.reference,
            bookingHref: `/admin/reservations/${doc.booking.reference}`,
            corrects: doc.corrects ? { displayNumber: doc.corrects.displayNumber, href: docHref(doc.corrects.displayNumber) } : null,
            replaces: doc.replaces ? { displayNumber: doc.replaces, href: docHref(doc.replaces) } : null,
          }}
        />

        <aside className="flex flex-col gap-4 print:hidden" aria-label="Traçabilité">
          <Panel title="Émission">
            <dl className="grid gap-3 text-sm">
              <Row label="Émis le">{formatTimestamp(doc.issuedAt)}</Row>
              <Row label="Par">{doc.issuedByName ?? (doc.cause === "payment" ? "Automatiquement, à la confirmation du paiement" : "Le système")}</Row>
              <Row label="Origine">{documentCauseLabels[doc.cause]}</Row>
              {doc.reason && <Row label="Motif">{doc.reason}</Row>}
              {doc.refund && (
                <Row label="Remboursement">
                  {formatMoney(doc.refund.amountCents)}
                  {doc.refund.providerRefundId && <span className="block truncate font-mono text-[11px] text-ink-3">{doc.refund.providerRefundId}</span>}
                </Row>
              )}
            </dl>
          </Panel>

          <Panel title="Documents liés">
            <ol className="relative flex flex-col gap-3 text-sm before:absolute before:top-2 before:bottom-2 before:left-[5px] before:w-px before:bg-line">
              {doc.corrects && (
                <Linked number={doc.corrects.displayNumber} kind="invoice" note={`Facture corrigée · ${formatMoney(doc.corrects.totalCents)}`} />
              )}
              {doc.replaces && <Linked number={doc.replaces} kind="invoice" note="Facture remplacée" />}
              <li className="relative flex gap-3 pl-5">
                <span aria-hidden className="absolute top-1.5 left-0 size-[11px] rounded-full bg-accent ring-4 ring-surface" />
                <span>
                  <span className="tabular font-semibold text-ink">{doc.displayNumber}</span>
                  <span className="block text-[13px] text-ink-3">
                    Ce document · {documentKindLabels[doc.kind].toLowerCase()} de {formatMoney(doc.totalCents)}
                  </span>
                </span>
              </li>
              {doc.creditNotes.map((c) => (
                <Linked key={c.displayNumber} number={c.displayNumber} kind="credit_note" note={`Avoir · −${formatMoney(c.totalCents)}${c.reason ? ` · ${c.reason}` : ""}`} />
              ))}
              {doc.replacedBy && <Linked number={doc.replacedBy} kind="invoice" note="Facture de remplacement" />}
            </ol>
            {doc.kind === "invoice" && (
              <p className="tabular mt-4 border-t border-line pt-3 text-[13px] text-ink-2">
                {credited === 0 ? "Aucun avoir" : `${formatMoney(credited)} crédités`} · reste {formatMoney(doc.totalCents - credited)} facturés
              </p>
            )}
          </Panel>

          <p className="px-1 text-[12px] leading-relaxed text-ink-3">
            Un document émis ne peut être ni modifié ni supprimé, y compris par la base elle-même. Toute correction prend la forme d&apos;un avoir, numéroté dans sa propre série.
          </p>
        </aside>
      </div>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-5">
      <h2 className="mb-3 font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-[12.5px] text-ink-3">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}

function Linked({ number, kind, note }: { number: string; kind: "invoice" | "credit_note"; note: string }) {
  return (
    <li className="relative flex gap-3 pl-5">
      <span aria-hidden className={`absolute top-1.5 left-0 size-[11px] rounded-full ring-4 ring-surface ${kind === "credit_note" ? "bg-sky" : "bg-line-strong"}`} />
      <span className="min-w-0">
        <Link href={docHref(number)} className="tabular font-semibold text-accent hover:text-accent-hover">
          {number}
        </Link>
        <span className="block text-[13px] text-ink-3">{note}</span>
      </span>
    </li>
  );
}
