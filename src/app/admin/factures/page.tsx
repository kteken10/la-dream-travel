import type { Metadata } from "next";
import { ReceiptText } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/admin/access-denied";
import { FilterTabs } from "@/components/admin/filter-tabs";
import { Pagination } from "@/components/admin/pagination";
import { StatTile } from "@/components/admin/stat-tile";
import { ChainIntegrityPanel } from "@/components/billing/chain-integrity-panel";
import { DocumentKindTag } from "@/components/billing/document-kind-tag";
import { StatusGlyph } from "@/components/ui/status";
import { EmptyState, PageHeader, Skeleton } from "@/components/ui/surfaces";
import { can } from "@/modules/access/permissions";
import { requirePermission } from "@/modules/auth";
import { bookingStatusMeta, type BookingStatus } from "@/modules/booking/domain/status";
import {
  documentFilters,
  isDocumentFilter,
  listDocuments,
  listReconciliationGaps,
  verifyChains,
  type DocumentFilter,
  type DocumentListItem,
} from "@/modules/invoicing";
import { documentCauseLabels } from "@/modules/invoicing/domain/documents";
import { formatTimestamp } from "@/shared/format";
import { formatMoney } from "@/shared/money";

export const metadata: Metadata = { title: "Factures et avoirs" };

type Props = PageProps<"/admin/factures">;

export default function InvoicesPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        title="Factures et avoirs"
        description="Chaque paiement confirmé émet sa facture, chaque remboursement son avoir. Un document émis ne se modifie plus : on le corrige par un autre document."
      />
      <Suspense fallback={<Skeleton className="h-[36rem] rounded-xl" />}>
        <Invoices searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Invoices({ searchParams }: Pick<Props, "searchParams">) {
  const params = await searchParams;
  const filter: DocumentFilter = isDocumentFilter(params.filtre) ? params.filtre : "all";
  const page = Math.max(1, Number.parseInt(typeof params.page === "string" ? params.page : "1", 10) || 1);
  const user = await requirePermission("invoices.read", "/admin/factures");
  if (!user) return <AccessDenied />;

  const [{ items, total, pageSize, totals }, chains, gaps] = await Promise.all([
    listDocuments(user, { filter, page }),
    verifyChains(),
    listReconciliationGaps(user),
  ]);
  const checkedAt = new Date().toISOString();
  const hrefFor = (next: { filter?: DocumentFilter; page?: number }) => {
    const sp = new URLSearchParams();
    const f = next.filter ?? filter;
    if (f !== "all") sp.set("filtre", f);
    if ((next.page ?? 1) > 1) sp.set("page", String(next.page));
    const s = sp.toString();
    return `/admin/factures${s ? `?${s}` : ""}`;
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="Facturé" value={formatMoney(totals.invoicedCents)} note={`${totals.invoices} facture${totals.invoices > 1 ? "s" : ""}`} />
        <StatTile label="Avoirs" value={formatMoney(totals.creditedCents)} note={`${totals.credit_notes} avoir${totals.credit_notes > 1 ? "s" : ""}`} />
        <StatTile label="Facturé net" value={formatMoney(totals.invoicedCents - totals.creditedCents)} note="Factures moins avoirs" />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
        <ChainIntegrityPanel initial={chains} checkedAt={checkedAt} canVerify={can(user, "invoices.verify")} />
        <section aria-labelledby="reco-title" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
          <h2 id="reco-title" className="font-semibold text-ink">
            Rapprochement
          </h2>
          <p className="text-[13px] leading-relaxed text-ink-3">Sur chaque réservation : encaissé moins remboursé égale facturé moins avoirs.</p>
          {gaps.length === 0 ? (
            <p className="flex items-center gap-2.5 rounded-lg bg-subtle/70 px-3.5 py-3 text-sm text-ink">
              <StatusGlyph kind="done" />
              Aucun écart : tout ce qui est encaissé est facturé.
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {gaps.map((g) => (
                <li key={g.reference} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="flex items-center gap-2.5">
                    <StatusGlyph kind="attention" />
                    <Link href={`/admin/reservations/${g.reference}`} className="font-semibold text-accent hover:text-accent-hover">
                      {g.reference}
                    </Link>
                    <span className="text-ink-3">{bookingStatusMeta[g.status as BookingStatus]?.label ?? g.status}</span>
                  </span>
                  <span className="tabular text-right text-[13px] text-ink-2">
                    encaissé {formatMoney(g.netCollectedCents)} · facturé {formatMoney(g.netInvoicedCents)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="flex flex-col gap-4" aria-label="Documents émis">
        <FilterTabs
          label="Filtrer par type de document"
          current={filter}
          tabs={(Object.keys(documentFilters) as DocumentFilter[]).map((key) => ({
            key,
            label: documentFilters[key].label,
            count: totals[key],
            href: hrefFor({ filter: key }),
          }))}
        />
        {items.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface">
            <EmptyState icon={ReceiptText} title="Aucun document" description="Les factures apparaissent ici dès qu'un paiement est confirmé." />
          </div>
        ) : (
          <>
            <DocumentsTable items={items} />
            <DocumentsCards items={items} />
            <Pagination page={page} pageSize={pageSize} total={total} hrefFor={(p) => hrefFor({ page: p })} />
          </>
        )}
      </section>
    </div>
  );
}

function origin(d: DocumentListItem) {
  if (d.correctsNumber) return `${documentCauseLabels[d.cause]} · sur ${d.correctsNumber}`;
  return documentCauseLabels[d.cause];
}

function DocumentsTable({ items }: { items: DocumentListItem[] }) {
  return (
    <div className="hidden overflow-hidden rounded-xl border border-line bg-surface md:block">
      <table className="w-full text-sm">
        <caption className="sr-only">Documents émis, du plus récent au plus ancien</caption>
        <thead className="bg-subtle/70 text-left text-[10.5px] tracking-[0.14em] text-ink-3 uppercase">
          <tr>
            <th scope="col" className="px-4 py-2.5 font-medium">Numéro</th>
            <th scope="col" className="px-4 py-2.5 font-medium">Émis le</th>
            <th scope="col" className="px-4 py-2.5 font-medium">Client</th>
            <th scope="col" className="px-4 py-2.5 font-medium">Origine</th>
            <th scope="col" className="px-4 py-2.5 text-right font-medium">Montant</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {items.map((d) => (
            <tr key={d.id} className="group relative hover:bg-subtle/60">
              <td className="px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <Link href={`/admin/factures/${d.displayNumber}`} className="tabular font-semibold text-accent after:absolute after:inset-0 group-hover:text-accent-hover">
                    {d.displayNumber}
                  </Link>
                  <DocumentKindTag kind={d.kind} />
                </div>
                <p className="mt-0.5 text-xs text-ink-3">
                  {d.bookingReference}
                  {d.replacedBy && <> · remplacée par {d.replacedBy}</>}
                </p>
              </td>
              <td className="tabular px-4 py-3 whitespace-nowrap text-ink-2">{formatTimestamp(d.issuedAt)}</td>
              <td className="max-w-52 px-4 py-3">
                <p className="truncate text-ink">{d.billToName ?? "—"}</p>
              </td>
              <td className="max-w-64 px-4 py-3 text-ink-2">
                <p className="truncate">{origin(d)}</p>
              </td>
              <td className="tabular px-4 py-3 text-right font-medium whitespace-nowrap text-ink">
                {d.kind === "credit_note" ? `−${formatMoney(d.totalCents)}` : formatMoney(d.totalCents)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DocumentsCards({ items }: { items: DocumentListItem[] }) {
  return (
    <ul className="flex flex-col gap-3 md:hidden">
      {items.map((d) => (
        <li key={d.id}>
          <Link href={`/admin/factures/${d.displayNumber}`} className="flex flex-col gap-2 rounded-xl bg-surface p-4 shadow-card ring-1 ring-line">
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <span className="tabular font-semibold text-accent">{d.displayNumber}</span>
                <DocumentKindTag kind={d.kind} />
              </span>
              <span className="tabular font-semibold whitespace-nowrap text-ink">
                {d.kind === "credit_note" ? `−${formatMoney(d.totalCents)}` : formatMoney(d.totalCents)}
              </span>
            </div>
            <p className="truncate text-sm text-ink">
              {d.billToName ?? "—"} <span className="text-ink-3">· {d.bookingReference}</span>
            </p>
            <p className="truncate text-[13px] text-ink-2">{origin(d)}</p>
            <p className="tabular text-xs text-ink-3">{formatTimestamp(d.issuedAt)}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
