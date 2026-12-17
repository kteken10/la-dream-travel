import type { Metadata } from "next";
import { PlaneTakeoff, Search } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { FilterTabs } from "@/components/admin/filter-tabs";
import { CompanyAccessDenied } from "@/components/b2b/company-access-denied";
import { RequestList } from "@/components/b2b/request-list";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState, PageHeader, Skeleton } from "@/components/ui/surfaces";
import { requireUser } from "@/modules/auth";
import { listRequests } from "@/modules/b2b";
import { isRequestFilter, requestFilters, type RequestFilter } from "@/modules/b2b/domain/requests";

export const metadata: Metadata = { title: "Demandes de voyage" };

type Props = PageProps<"/entreprise/demandes">;

export default function RequestsPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        title="Demandes de voyage"
        description="Demandées par l'équipe, approuvées au prix revérifié, réglées par l'entreprise."
        actions={
          <Link href="/#recherche" className={buttonVariants({ size: "md" })}>
            <Search aria-hidden />
            Nouvelle demande
          </Link>
        }
      />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <Requests searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Requests({ searchParams }: Pick<Props, "searchParams">) {
  const params = await searchParams;
  const user = await requireUser("/entreprise/demandes");
  if (!user.org || !user.orgRole) return <CompanyAccessDenied reason="Ce compte n'est rattaché à aucune entreprise cliente." />;
  const supervisor = user.orgRole === "manager" || user.orgRole === "org_admin";
  const fallback: RequestFilter = supervisor ? "to_decide" : "mine";
  const requested = isRequestFilter(params.filtre) ? params.filtre : fallback;
  const filter: RequestFilter = !supervisor && requestFilters[requested].supervisorsOnly ? "mine" : requested;
  const { items, counts } = await listRequests(user, filter);
  const tabs = (Object.keys(requestFilters) as RequestFilter[]).filter((k) => supervisor || !requestFilters[k].supervisorsOnly);

  return (
    <section className="flex flex-col gap-4">
      {tabs.length > 1 && (
        <FilterTabs
          label="Filtrer les demandes"
          current={filter}
          tabs={tabs.map((key) => ({ key, label: requestFilters[key].label, count: counts[key], href: `/entreprise/demandes?filtre=${key}` }))}
        />
      )}
      {items.length ? (
        <RequestList items={items} showRequester={supervisor} />
      ) : (
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState
            icon={PlaneTakeoff}
            title={filter === "to_decide" ? "Rien à décider" : "Aucune demande"}
            description={
              filter === "to_decide"
                ? "Les demandes de votre équipe apparaîtront ici dès qu'elles seront envoyées."
                : "Recherchez un vol, choisissez-le, puis « Demander l'approbation »."
            }
          />
        </div>
      )}
    </section>
  );
}
