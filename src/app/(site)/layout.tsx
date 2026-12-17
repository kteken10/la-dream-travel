import { DemoBar, type InstanceStatus } from "@/components/layout/demo-bar";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { isDuffelConfigured, isStripeConfigured } from "@/shared/env";

/** Site public : recherche, réservation, suivi. Le back-office a son propre cadre (app/admin). */
export default function SiteLayout({ children }: LayoutProps<"/">) {
  // Ce bandeau dit ce qui est réellement branché : jamais Stripe ou Duffel quand c'est le simulateur qui répond.
  const duffel = isDuffelConfigured();
  const stripe = isStripeConfigured();
  const status: InstanceStatus = [
    { label: "Vols", value: duffel ? "Duffel (mode test), fournisseur simulé sur les scénarios" : "Fournisseur simulé", live: duffel },
    { label: "Paiements", value: stripe ? "Stripe en mode test" : "Simulateur, aucune banque contactée", live: stripe },
  ];
  return (
    <>
      <DemoBar status={status} />
      <div className="relative flex flex-1 flex-col">
        <SiteHeader />
        <main id="contenu" className="flex flex-1 flex-col">
          {children}
        </main>
      </div>
      <SiteFooter />
    </>
  );
}
