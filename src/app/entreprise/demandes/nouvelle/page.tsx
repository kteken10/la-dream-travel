import type { Metadata } from "next";
import { ArrowLeft, Search } from "lucide-react";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { CompanyAccessDenied } from "@/components/b2b/company-access-denied";
import { RequestForm } from "@/components/b2b/request-form";
import { BookingSummary } from "@/components/booking/booking-summary";
import { buttonVariants } from "@/components/ui/button";
import { Alert, EmptyState, Skeleton } from "@/components/ui/surfaces";
import { can } from "@/modules/access/permissions";
import { requireUser } from "@/modules/auth";
import { findOffer, isOfferId, isPast } from "@/modules/booking";
import { searchQueryToParams } from "@/modules/search/domain/query";
import { db } from "@/shared/db";
import { todayIso } from "@/shared/format";

export const metadata: Metadata = { title: "Nouvelle demande" };

type Props = PageProps<"/entreprise/demandes/nouvelle">;

export default function NewRequestPage({ searchParams }: Props) {
  return (
    <>
      <div className="flex flex-col gap-2">
        <Link href="/entreprise/demandes" className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden />
          Demandes de voyage
        </Link>
        <h1 className="font-display text-display-sm text-ink sm:text-display-md">Demander l&apos;approbation</h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-ink-2">Indiquez le voyageur et le motif : un manager de votre entreprise décide.</p>
      </div>
      <Suspense fallback={<Skeleton className="h-[32rem] rounded-xl" />}>
        <NewRequest searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function NewRequest({ searchParams }: Pick<Props, "searchParams">) {
  const { offre } = await searchParams;
  const offerId = typeof offre === "string" ? offre : "";
  const user = await requireUser(`/entreprise/demandes/nouvelle?offre=${encodeURIComponent(offerId)}`);
  if (!user.org || !can(user, "travel_request.create")) return <CompanyAccessDenied reason="Seuls les membres d'une entreprise cliente peuvent demander un voyage." />;
  const offer = isOfferId(offerId) ? await findOffer(db(), offerId) : null;
  if (!offer) return <NoOffer />;
  await io();
  const searchHref = `/vols?${searchQueryToParams(offer.query)}`;
  const [givenName = "", ...rest] = user.fullName.split(" ");

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem] lg:gap-8">
      <div className="flex flex-col gap-6">
        {isPast(offer.expiresAt) ? (
          <Alert tone="warning" title="Cette offre a expiré" action={<Link href={searchHref} className={buttonVariants({ size: "sm" })}>Relancer la recherche</Link>}>
            Les compagnies ne garantissent un tarif que quelques minutes. Relancez la recherche pour obtenir le prix du moment.
          </Alert>
        ) : offer.providerPassengers.length !== 1 ? (
          <Alert tone="info" title="Une demande couvre un seul voyageur">
            Chaque voyageur fait sa propre demande, approuvée séparément. <Link href={searchHref}>Revenir aux résultats</Link> et rechercher pour 1 adulte.
          </Alert>
        ) : (
          <RequestForm
            offerId={offer.id}
            today={todayIso()}
            initial={{ givenName: givenName.slice(0, 20), familyName: rest.join(" ").slice(0, 20) }}
            managerHint={user.orgRole === "collaborator" ? "votre manager" : "un autre manager"}
          />
        )}
      </div>
      <div className="lg:sticky lg:top-8">
        <BookingSummary
          itinerary={offer.itinerary}
          passengerTypes={offer.providerPassengers.map((p) => p.type)}
          isDemo={offer.provider === "demo"}
          providerAmountCents={offer.providerAmountCents}
          marginCents={offer.marginCents}
          totalCents={offer.totalCents}
          collapsible
        />
      </div>
    </div>
  );
}

function NoOffer() {
  return (
    <div className="rounded-xl border border-line bg-surface">
      <EmptyState
        icon={Search}
        title="Choisissez d'abord un vol"
        description="Une demande part d'une offre précise : recherchez votre trajet, ouvrez le vol, puis « Demander l'approbation »."
        action={
          <Link href="/#recherche" className={buttonVariants({ size: "sm" })}>
            Rechercher un vol
          </Link>
        }
      />
    </div>
  );
}
