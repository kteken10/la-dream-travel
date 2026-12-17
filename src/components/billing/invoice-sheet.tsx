import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { documentKindLabels, type DocumentKind } from "@/modules/invoicing/domain/documents";
import { formatTimestamp } from "@/shared/format";
import { formatMoney } from "@/shared/money";

export type SheetDocument = {
  kind: DocumentKind;
  displayNumber: string;
  issuedAt: Date;
  seller: { name: string; activity?: string; notice?: string };
  billTo: { name?: string; email?: string; organization?: string };
  bookingReference: string;
  bookingHref?: string;
  corrects: { displayNumber: string; href?: string } | null;
  replaces: { displayNumber: string; href?: string } | null;
  reason: string | null;
  lines: { position: number; label: string; quantity: number; unitAmountCents: number; totalCents: number }[];
  totalCents: number;
  hash: string;
  prevHash: string | null;
};

/**
 * Le document tel qu'il a été émis : uniquement la copie figée (vendeur, client, lignes, total),
 * jamais des données vivantes. Même rendu à l'écran et à l'impression (A4).
 */
export function InvoiceSheet({ doc }: { doc: SheetDocument }) {
  const credit = doc.kind === "credit_note";
  const sign = (cents: number) => (credit ? `−${formatMoney(cents)}` : formatMoney(cents));
  return (
    <article
      aria-label={`${documentKindLabels[doc.kind]} ${doc.displayNumber}`}
      className="relative flex flex-col gap-10 overflow-hidden rounded-2xl bg-surface p-7 shadow-raised ring-1 ring-line sm:p-12 print:rounded-none print:p-0 print:shadow-none print:ring-0"
    >
      {/* Filet de marque en tête de page */}
      <div aria-hidden className="absolute inset-x-0 top-0 h-1.5 bg-[linear-gradient(90deg,var(--color-accent),var(--color-sky)_70%,var(--color-sun))] print:hidden" />

      <header className="flex flex-col justify-between gap-8 sm:flex-row sm:items-start">
        <div className="flex flex-col gap-3">
          <Logo />
          <p className="text-[13px] leading-relaxed text-ink-2">
            {doc.seller.name}
            {doc.seller.activity && (
              <>
                <br />
                {doc.seller.activity}
              </>
            )}
          </p>
        </div>
        <div className="flex flex-col gap-1 sm:items-end sm:text-right">
          <p className="text-[13px] font-medium text-ink-2">{credit ? "Avoir" : "Facture"}</p>
          <p className="tabular font-display text-[26px] leading-none font-semibold tracking-[-0.02em] text-ink sm:text-[30px]">
            {doc.displayNumber}
          </p>
          <p className="tabular mt-1 text-[13px] text-ink-3">Émis le {formatTimestamp(doc.issuedAt)}</p>
        </div>
      </header>

      <dl className="grid gap-6 border-y border-line py-6 text-[13.5px] sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <dt className="text-ink-3">{credit ? "Avoir en faveur de" : "Facturé à"}</dt>
          <dd className="font-semibold text-ink">{doc.billTo.name ?? "—"}</dd>
          {doc.billTo.organization && <dd className="text-ink-2">{doc.billTo.organization}</dd>}
          {doc.billTo.email && <dd className="break-all text-ink-2">{doc.billTo.email}</dd>}
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-ink-3">Réservation</dt>
          <dd className="font-semibold text-ink">
            {doc.bookingHref ? (
              <Link href={doc.bookingHref} className="text-accent underline decoration-sky/50 underline-offset-4 hover:decoration-accent print:no-underline">
                {doc.bookingReference}
              </Link>
            ) : (
              doc.bookingReference
            )}
          </dd>
        </div>
        {(doc.corrects || doc.replaces) && (
          <div className="flex flex-col gap-1">
            <dt className="text-ink-3">{doc.corrects ? "Corrige la facture" : "Remplace la facture"}</dt>
            <dd className="tabular font-semibold text-ink">
              <DocLink {...(doc.corrects ?? doc.replaces)!} />
            </dd>
            {doc.reason && <dd className="text-ink-2">{doc.reason}</dd>}
          </div>
        )}
      </dl>

      <table className="w-full text-[13.5px]">
        <caption className="sr-only">Détail</caption>
        <thead>
          <tr className="border-b border-line text-left text-[12px] text-ink-3">
            <th scope="col" className="pb-2.5 font-medium">Désignation</th>
            <th scope="col" className="hidden pb-2.5 text-right font-medium sm:table-cell">Qté</th>
            <th scope="col" className="hidden pb-2.5 text-right font-medium sm:table-cell">Prix unitaire</th>
            <th scope="col" className="pb-2.5 text-right font-medium">Montant</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {doc.lines.map((l) => (
            <tr key={l.position} className="align-top">
              <td className="py-3.5 pr-4 text-ink">{l.label}</td>
              <td className="tabular hidden py-3.5 text-right text-ink-2 sm:table-cell">{l.quantity}</td>
              <td className="tabular hidden py-3.5 pl-4 text-right whitespace-nowrap text-ink-2 sm:table-cell">{formatMoney(l.unitAmountCents)}</td>
              <td className="tabular py-3.5 pl-4 text-right whitespace-nowrap text-ink">{sign(l.totalCents)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-ink">
            <th scope="row" colSpan={3} className="hidden pt-4 text-left font-semibold text-ink sm:table-cell">
              {credit ? "Montant crédité" : "Total à payer"}
            </th>
            <th scope="row" className="pt-4 text-left font-semibold text-ink sm:hidden">
              {credit ? "Montant crédité" : "Total à payer"}
            </th>
            <td className="tabular pt-4 text-right text-[18px] font-semibold whitespace-nowrap text-ink">{sign(doc.totalCents)}</td>
          </tr>
          <tr>
            <td colSpan={4} className="pt-2 text-right text-[12px] text-ink-3">
              {credit ? "Remboursé sur le moyen de paiement d'origine" : "Réglé par carte"} · TVA non détaillée (régime de la marge des agences de voyages)
            </td>
          </tr>
        </tfoot>
      </table>

      <footer className="mt-auto flex flex-col gap-3 border-t border-dashed border-line-strong pt-5 text-[12px] text-ink-3">
        <p className="font-medium text-ink-2">{doc.seller.notice ?? "Document de démonstration, sans valeur comptable"}</p>
        <div className="grid gap-1">
          <p>
            Empreinte SHA-256 <span className="font-mono break-all text-ink-2">{doc.hash}</span>
          </p>
          <p>
            Document précédent{" "}
            <span className="font-mono break-all">{doc.prevHash ?? "aucun : premier document de la série"}</span>
          </p>
        </div>
      </footer>
    </article>
  );
}

function DocLink({ displayNumber, href }: { displayNumber: string; href?: string }) {
  return href ? (
    <Link href={href} className="text-accent underline decoration-sky/50 underline-offset-4 hover:decoration-accent print:no-underline">
      {displayNumber}
    </Link>
  ) : (
    <>{displayNumber}</>
  );
}
