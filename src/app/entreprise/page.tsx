import type { Metadata } from "next";
import { ArrowRight, PlaneTakeoff, Search } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { StatTile } from "@/components/admin/stat-tile";
import { CompanyAccessDenied } from "@/components/b2b/company-access-denied";
import { RequestList } from "@/components/b2b/request-list";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState, PageHeader, Skeleton } from "@/components/ui/surfaces";
import { roleLabels } from "@/modules/access/permissions";
import { requireUser } from "@/modules/auth";
import { loadOrgOverview } from "@/modules/b2b";
import { pluralize } from "@/shared/format";
import { formatMoney } from "@/shared/money";

export const metadata: Metadata = { title: "Tableau de bord" };

export default function CompanyHomePage() {
  return (
    <Suspense fallback={<Skeleton className="h-[32rem] rounded-xl" />}>
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const user = await requireUser("/entreprise");
  if (!user.org || !user.orgRole) return <CompanyAccessDenied reason="Ce compte n'est rattaché à aucune entreprise cliente." />;
  const supervisor = user.orgRole === "manager" || user.orgRole === "org_admin";
  const data = await loadOrgOverview(user);

  return (
    <>
      <PageHeader
        title={user.org.name}
        description={`Bonjour ${user.fullName.split(" ")[0]} · ${roleLabels[user.orgRole]}${supervisor && user.org.approvalLimitCents ? `, plafond d'approbation ${formatMoney(user.org.approvalLimitCents)}` : ""}`}
        actions={
          <Link href="/#recherche" className={buttonVariants({ size: "md" })}>
            <Search aria-hidden />
            Nouvelle demande
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {supervisor ? (
          <>
            <Link href="/entreprise/demandes?filtre=to_decide" className="rounded-xl transition-shadow hover:shadow-raised focus-visible:outline-none">
              <StatTile
                label="À décider"
                value={String(data.toDecide)}
                note={data.toDecide ? "En attente de votre décision" : "Rien en attente"}
                className={data.toDecide ? "ring-2 ring-sun/70" : undefined}
              />
            </Link>
            <Link href="/entreprise/reservations" className="rounded-xl transition-shadow hover:shadow-raised focus-visible:outline-none">
              <StatTile
                label="Dépenses réglées"
                value={formatMoney(data.spending?.settledCents ?? 0)}
                note={`${pluralize(data.spending?.bookings ?? 0, "voyage")} payé${(data.spending?.bookings ?? 0) > 1 ? "s" : ""}`}
              />
            </Link>
            <Link href="/entreprise/demandes?filtre=mine" className="rounded-xl transition-shadow hover:shadow-raised focus-visible:outline-none">
              <StatTile label="Mes demandes en cours" value={String(data.mine.pending)} note={`${data.mine.total} au total`} />
            </Link>
          </>
        ) : (
          <>
            <StatTile label="Mes demandes en cours" value={String(data.mine.pending)} note="En attente de décision" />
            <StatTile label="Approuvées ou réservées" value={String(data.mine.approved)} note="Prêtes à partir" />
            <StatTile label="Toutes mes demandes" value={String(data.mine.total)} note="Depuis la création du compte" />
          </>
        )}
      </div>

      <section className="flex flex-col gap-4" aria-labelledby="recent-title">
        <div className="flex items-end justify-between gap-4">
          <h2 id="recent-title" className="font-display text-[22px] leading-tight text-ink">
            Dernières demandes
          </h2>
          <Link href="/entreprise/demandes" className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:text-accent-hover">
            Tout voir
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        {data.recent.length ? (
          <RequestList items={data.recent} showRequester={supervisor} />
        ) : (
          <div className="rounded-xl border border-line bg-surface">
            <EmptyState
              icon={PlaneTakeoff}
              title="Aucune demande pour l'instant"
              description="Recherchez un vol, choisissez-le, puis « Demander l'approbation » : votre manager reçoit la demande."
              action={
                <Link href="/#recherche" className={buttonVariants({ variant: "secondary", size: "sm" })}>
                  Rechercher un vol
                </Link>
              }
            />
          </div>
        )}
      </section>
    </>
  );
}
