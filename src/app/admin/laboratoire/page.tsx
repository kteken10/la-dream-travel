import type { Metadata } from "next";
import { Suspense } from "react";
import { AccessDenied } from "@/components/admin/access-denied";
import { LabScenarioCard } from "@/components/admin/lab-scenario-card";
import { Alert, PageHeader, Skeleton } from "@/components/ui/surfaces";
import { requirePermission } from "@/modules/auth";
import { labScenarios } from "@/modules/payments";
import { isStripeConfigured } from "@/shared/env";

export const metadata: Metadata = { title: "Laboratoire de paiement" };

export default function LabPage() {
  return (
    <>
      <PageHeader
        eyebrow="Agence"
        title="Laboratoire de paiement"
        description="Les six scénarios de l'exercice 2, rejoués sur des réservations créées pour l'occasion. Chaque résultat est vérifié en base."
      />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <Lab />
      </Suspense>
    </>
  );
}

async function Lab() {
  const user = await requirePermission("payments.lab", "/admin/laboratoire");
  if (!user) return <AccessDenied />;
  const stripe = isStripeConfigured();
  return (
    <>
      {stripe ? (
        <Alert tone="info" title="Stripe, mode test">
          Le laboratoire effectue de vraies opérations Stripe en mode test, avec les cartes de test de Stripe. Les notifications arrivent par
          le webhook, signées par Stripe. Pour le scénario 3, la notification déjà reçue est renvoyée, signée avec le secret du webhook, comme
          le ferait une nouvelle tentative de Stripe.
        </Alert>
      ) : (
        <Alert tone="warning" title="Simulateur : Stripe n'est pas configuré sur cette instance">
          Les notifications sont produites par le simulateur et appliquées par la même fonction SQL que celles de Stripe. Aucune banque
          n&apos;est contactée. Avec une clé Stripe de test, ces scénarios passent par Stripe.
        </Alert>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {labScenarios.map((scenario) => (
          <LabScenarioCard key={scenario.key} scenario={scenario} stripe={stripe} />
        ))}
      </div>
      <p className="text-[13px] text-ink-3">
        Test manuel du scénario 6 avec Stripe : créez un lien de paiement depuis une réservation en attente, payez avec la carte 4242 4242
        4242 4242, puis fermez l&apos;onglet avant la page de retour. La réservation passe « Payée » quand même.
      </p>
    </>
  );
}
