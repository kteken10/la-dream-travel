import { ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { isDuffelConfigured, isStripeConfigured } from "@/shared/env";

/**
 * Le pied de page dit ce qui est réellement branché : il ne doit jamais annoncer Stripe ou Duffel
 * quand c'est le simulateur ou le seul fournisseur de démonstration qui répond.
 */
export function SiteFooter() {
  const stripe = isStripeConfigured();
  const duffel = isDuffelConfigured();
  return (
    <footer className="mt-auto border-t border-line bg-surface">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-start lg:justify-between lg:px-8">
        <div className="flex max-w-sm flex-col gap-3">
          <Logo />
          <p className="text-sm text-ink-2">
            Prototype réalisé pour le test technique de L.A Dream Travel.{" "}
            {duffel
              ? "Les vols proviennent de l'environnement de test de Duffel et d'un fournisseur de démonstration ;"
              : "Les vols proviennent d'un fournisseur de démonstration (Duffel n'est pas branché sur cette instance) ;"}{" "}
            aucune réservation réelle n&apos;est émise.
          </p>
        </div>
        <div className="flex max-w-sm items-start gap-3 rounded-lg bg-subtle p-4 ring-1 ring-line">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
          {stripe ? (
            <p className="text-sm text-ink-2">
              Paiements traités par Stripe <strong className="font-semibold text-ink">en mode test</strong> : aucune somme
              n&apos;est prélevée. Carte de test : 4242 4242 4242 4242.
            </p>
          ) : (
            <p className="text-sm text-ink-2">
              Paiements <strong className="font-semibold text-ink">simulés</strong> : Stripe n&apos;est pas branché sur cette
              instance, aucune banque n&apos;est contactée.
            </p>
          )}
        </div>
      </div>
    </footer>
  );
}
