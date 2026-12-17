import type { Metadata } from "next";
import { Suspense } from "react";
import { CompanyAccessDenied } from "@/components/b2b/company-access-denied";
import { MemberEditor } from "@/components/b2b/member-editor";
import { Status } from "@/components/ui/status";
import { PageHeader, Skeleton } from "@/components/ui/surfaces";
import { can, roleLabels } from "@/modules/access/permissions";
import { requireUser } from "@/modules/auth";
import { listMembers } from "@/modules/b2b";
import { formatMoney } from "@/shared/money";

export const metadata: Metadata = { title: "Membres" };

export default function MembersPage() {
  return (
    <>
      <PageHeader title="Membres" description="Qui peut demander, approuver et régler les voyages de l'entreprise." />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <Members />
      </Suspense>
    </>
  );
}

const rights = [
  { role: "Collaborateur", can: "Demande un voyage, suit ses propres demandes." },
  { role: "Manager", can: "Voit les demandes de l'entreprise, approuve ou refuse jusqu'à son plafond, règle les réservations, consulte factures et dépenses." },
  { role: "Administrateur", can: "Tout ce que fait un manager, et gère les membres : rôle, plafond, accès." },
];

async function Members() {
  const user = await requireUser("/entreprise/membres");
  if (!user.org || !can(user, "org.members.manage") || user.orgRole !== "org_admin") {
    return <CompanyAccessDenied reason="La gestion des membres est réservée à l'administrateur de l'entreprise." />;
  }
  const members = await listMembers(user);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
      <ul className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface">
        {members.map((m) => {
          const self = m.userId === user.id;
          return (
            <li key={m.membershipId} className="grid gap-3 border-b border-line px-5 py-4 last:border-b-0 sm:grid-cols-[1fr_auto] sm:items-center">
              <div className="flex min-w-0 items-center gap-3.5">
                <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-subtle text-[13px] font-semibold text-ink-2 ring-1 ring-line">
                  {m.fullName
                    .split(" ")
                    .map((w) => w[0])
                    .slice(0, 2)
                    .join("")}
                </span>
                <div className="flex min-w-0 flex-col">
                  <p className="truncate font-medium text-ink">
                    {m.fullName}
                    {self && <span className="ml-2 text-[13px] font-normal text-ink-3">(vous)</span>}
                  </p>
                  <p className="truncate text-[13px] text-ink-3">{m.email}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pl-[54px] sm:pl-0">
                <div className="flex flex-col text-[13.5px] sm:w-44 sm:text-right">
                  <span className="font-medium text-ink">{roleLabels[m.role]}</span>
                  <span className="tabular text-[12.5px] text-ink-3">
                    {m.role === "collaborator" ? "Ne décide pas" : m.approvalLimitCents === null ? "Sans plafond" : `Plafond ${formatMoney(m.approvalLimitCents)}`}
                  </span>
                </div>
                <Status kind={m.active ? "done" : "closed"} className="sm:w-24">
                  {m.active ? "Actif" : "Désactivé"}
                </Status>
                <MemberEditor member={m} self={self} />
              </div>
            </li>
          );
        })}
      </ul>
      <aside className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5" aria-labelledby="rights-title">
        <h2 id="rights-title" className="font-semibold text-ink">
          Qui peut faire quoi
        </h2>
        <dl className="flex flex-col gap-3.5 text-sm">
          {rights.map((r) => (
            <div key={r.role} className="flex flex-col gap-0.5">
              <dt className="font-medium text-ink">{r.role}</dt>
              <dd className="leading-relaxed text-ink-2">{r.can}</dd>
            </div>
          ))}
        </dl>
        <p className="border-t border-line pt-3 text-[12.5px] leading-relaxed text-ink-3">
          Personne n&apos;approuve sa propre demande. Ces règles sont vérifiées par la base de données elle-même, pas seulement par l&apos;interface.
        </p>
      </aside>
    </div>
  );
}
