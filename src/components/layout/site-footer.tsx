import { ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/logo";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-surface">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-start lg:justify-between lg:px-8">
        <div className="flex max-w-sm flex-col gap-3">
          <Logo />
          <p className="text-sm text-ink-2">
            Prototype réalisé pour le test technique de L.A Dream Travel. Les vols proviennent de l&apos;environnement de
            test de Duffel et d&apos;un fournisseur de démonstration ; aucune réservation réelle n&apos;est émise.
          </p>
        </div>
        <div className="flex max-w-sm items-start gap-3 rounded-lg bg-subtle p-4 ring-1 ring-line">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
          <p className="text-sm text-ink-2">
            Paiements traités par Stripe <strong className="font-semibold text-ink">en mode test</strong> : aucune somme
            n&apos;est prélevée. Carte de test : 4242 4242 4242 4242.
          </p>
        </div>
      </div>
    </footer>
  );
}
