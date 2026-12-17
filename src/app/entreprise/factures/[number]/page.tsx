import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DocumentKindTag } from "@/components/billing/document-kind-tag";
import { InvoiceSheet } from "@/components/billing/invoice-sheet";
import { PrintButton } from "@/components/billing/print-button";
import { CompanyAccessDenied } from "@/components/b2b/company-access-denied";
import { Skeleton } from "@/components/ui/surfaces";
import { can } from "@/modules/access/permissions";
import { requireUser } from "@/modules/auth";
import { loadDocument } from "@/modules/invoicing";
import { isDocumentNumber } from "@/modules/invoicing/domain/documents";

type Props = PageProps<"/entreprise/factures/[number]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await params).number };
}

export default function CompanyDocumentPage({ params }: Props) {
  return (
    <>
      <Link href="/entreprise/reservations" className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-ink-2 hover:text-ink print:hidden">
        <ArrowLeft className="size-4" aria-hidden />
        Réservations et dépenses
      </Link>
      <Suspense fallback={<Skeleton className="h-[48rem] rounded-2xl" />}>
        <CompanyDocument params={params} />
      </Suspense>
    </>
  );
}

async function CompanyDocument({ params }: Pick<Props, "params">) {
  const { number } = await params;
  const user = await requireUser(`/entreprise/factures/${number}`);
  if (!user.org || !can(user, "org.spending.read")) return <CompanyAccessDenied reason="Les factures de l'entreprise sont réservées aux managers et à l'administrateur." />;
  if (!isDocumentNumber(number)) notFound();
  // Lecture sous la session : une facture d'une autre entreprise, ou d'un particulier, n'existe pas pour ce compte.
  const doc = await loadDocument(user, number);
  if (!doc || doc.booking.channel !== "b2b") notFound();
  const href = (n: string) => `/entreprise/factures/${n}`;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="tabular font-display text-[28px] leading-tight tracking-[-0.025em] text-ink sm:text-[32px]">{doc.displayNumber}</h1>
          <DocumentKindTag kind={doc.kind} />
        </div>
        <PrintButton />
      </header>
      <div className="max-w-4xl">
        <InvoiceSheet
          doc={{
            ...doc,
            bookingReference: doc.booking.reference,
            corrects: doc.corrects ? { displayNumber: doc.corrects.displayNumber, href: href(doc.corrects.displayNumber) } : null,
            replaces: doc.replaces ? { displayNumber: doc.replaces, href: href(doc.replaces) } : null,
          }}
        />
      </div>
    </div>
  );
}
