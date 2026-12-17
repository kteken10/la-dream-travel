import type { Metadata } from "next";
import { Suspense } from "react";
import { AccessDenied } from "@/components/admin/access-denied";
import { PricingForm } from "@/components/admin/pricing-form";
import { PageHeader, Skeleton } from "@/components/ui/surfaces";
import { can } from "@/modules/access/permissions";
import { requirePermission } from "@/modules/auth";
import { loadPricing } from "@/modules/backoffice/application/queries";
import { formatTimestamp } from "@/shared/format";

export const metadata: Metadata = { title: "Réglages" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader eyebrow="Agence" title="Réglages" description="Marge commerciale appliquée aux tarifs des fournisseurs." />
      <Suspense fallback={<Skeleton className="h-80 rounded-xl" />}>
        <Settings />
      </Suspense>
    </>
  );
}

async function Settings() {
  const user = await requirePermission("bookings.read_all", "/admin/reglages");
  if (!user) return <AccessDenied />;
  const pricing = await loadPricing(user);
  return (
    <section className="flex max-w-2xl flex-col gap-4 rounded-xl bg-surface p-5 shadow-card ring-1 ring-line sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-semibold text-ink">Marge commerciale</h2>
        <p className="text-sm text-ink-2">
          Prix affiché = tarif du fournisseur + un pourcentage de ce tarif (arrondi au centime supérieur) + un montant fixe par voyageur.
          Une réservation garde la marge de sa recherche tant que le tarif du fournisseur ne change pas.
        </p>
        {pricing.updatedAt && (
          <p className="text-xs text-ink-3">
            Dernière modification : {formatTimestamp(pricing.updatedAt)}
            {pricing.updatedBy ? `, par ${pricing.updatedBy}` : ""}
          </p>
        )}
      </div>
      <PricingForm
        marginBp={pricing.marginBp}
        fixedCents={pricing.fixedCents}
        editable={can(user, "pricing.update")}
      />
    </section>
  );
}
