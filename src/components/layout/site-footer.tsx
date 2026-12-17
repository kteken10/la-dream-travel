import { Lock } from "lucide-react";
import Link from "next/link";
import { LogoBadge } from "@/components/brand/logo";
import { FlightArc } from "@/components/brand/signature";

/**
 * Pied de page aux couleurs de la marque (bloc marine, comme sur le site officiel).
 * Ce qui relève de l'évaluation (scénarios, état des branchements) vit dans le bandeau de démonstration.
 */
export function SiteFooter() {
  return (
    <footer className="mt-auto pt-24">
      <div className="relative overflow-hidden bg-accent text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 -right-40 size-[520px] rounded-full bg-[radial-gradient(circle,rgb(50_168_221/0.22),transparent_65%)]"
        />
        <div className="relative mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="grid gap-12 pt-16 pb-14 md:grid-cols-12">
            <div className="flex flex-col gap-5 md:col-span-5">
              <div className="flex items-center gap-4">
                <LogoBadge inverse className="size-[72px]" title="L.A Dream Travel" />
                <FlightArc className="hidden opacity-80 sm:block" />
              </div>
              <p className="max-w-sm text-[14.5px] leading-relaxed text-white/70">
                Des vols comparés, des prix reconfirmés avant le paiement, des réservations confirmées par la compagnie. Rien de caché.
              </p>
            </div>
            <nav aria-label="Liens du pied de page" className="grid grid-cols-2 gap-8 md:col-span-7 md:grid-cols-3">
              <FooterColumn
                title="Voyager"
                links={[
                  { href: "/", label: "Rechercher un vol" },
                  { href: "/ma-reservation", label: "Retrouver ma réservation" },
                ]}
              />
              <FooterColumn
                title="Professionnels"
                links={[
                  { href: "/connexion", label: "Espace pro" },
                  { href: "/design-system", label: "Design system" },
                ]}
              />
              <div className="col-span-2 flex flex-col gap-3 md:col-span-1">
                <p className="text-[12px] font-semibold tracking-[0.16em] text-sky uppercase">Paiement</p>
                <p className="flex items-start gap-2 text-[14px] leading-relaxed text-white/70">
                  <Lock className="mt-1 size-3.5 shrink-0 text-sky" aria-hidden />
                  Le montant affiché au moment de payer est celui qui est débité, jamais davantage.
                </p>
              </div>
            </nav>
          </div>

          <div className="flex flex-col gap-2 border-t border-white/10 py-6 text-[12.5px] text-white/55 sm:flex-row sm:items-center sm:justify-between">
            <p>© 2026 L.A Dream Travel · Prototype réalisé pour un test technique : aucune réservation réelle n&apos;est émise.</p>
            <p>
              Photographies{" "}
              <a
                href="https://unsplash.com/?utm_source=la_dream_travel&utm_medium=referral"
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-white/30 underline-offset-4 hover:text-white"
              >
                Unsplash
              </a>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[12px] font-semibold tracking-[0.16em] text-sky uppercase">{title}</p>
      <ul className="flex flex-col gap-2.5">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="text-[14px] text-white/75 transition-colors hover:text-white">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
