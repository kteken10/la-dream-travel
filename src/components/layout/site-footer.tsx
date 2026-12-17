import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { FlightPath } from "@/components/brand/signature";
import { isDuffelConfigured, isStripeConfigured } from "@/shared/env";

/**
 * Le pied de page dit ce qui est réellement branché : il ne doit jamais annoncer Stripe ou Duffel
 * quand c'est le simulateur ou le seul fournisseur de démonstration qui répond.
 */
export function SiteFooter() {
  const stripe = isStripeConfigured();
  const duffel = isDuffelConfigured();
  const status = [
    { label: "Vols", value: duffel ? "Duffel (test) et démonstration" : "Fournisseur de démonstration", live: duffel },
    { label: "Paiements", value: stripe ? "Stripe en mode test" : "Simulateur, aucune banque contactée", live: stripe },
  ];
  return (
    <footer className="mt-auto pt-20">
      <div className="mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-10">
        <FlightPath />
        <div className="grid gap-12 py-14 md:grid-cols-12">
          <div className="flex flex-col gap-4 md:col-span-5">
            <Logo />
            <p className="max-w-sm text-[14.5px] leading-relaxed text-ink-2">
              Des vols comparés, des prix vérifiés avant paiement, des réservations confirmées par la compagnie. Rien de caché.
            </p>
          </div>
          <nav aria-label="Liens du pied de page" className="grid grid-cols-2 gap-8 md:col-span-4">
            <FooterColumn
              title="Voyager"
              links={[
                { href: "/", label: "Rechercher un vol" },
                { href: "/ma-reservation", label: "Ma réservation" },
              ]}
            />
            <FooterColumn
              title="Agence"
              links={[
                { href: "/admin", label: "Espace agence" },
                { href: "/design-system", label: "Design system" },
              ]}
            />
          </nav>
          <div className="flex flex-col gap-3 md:col-span-3">
            <p className="text-[11px] font-medium tracking-[0.18em] text-ink-3 uppercase">Sur cette instance</p>
            <dl className="flex flex-col gap-2.5 text-[13.5px]">
              {status.map((s) => (
                <div key={s.label} className="flex items-start gap-2.5">
                  <span aria-hidden className={`mt-[7px] size-1.5 shrink-0 rounded-full ${s.live ? "bg-success" : "bg-sky"}`} />
                  <div>
                    <dt className="font-medium text-ink">{s.label}</dt>
                    <dd className="text-ink-2">{s.value}</dd>
                  </div>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <div className="flex flex-col gap-2 border-t border-line py-6 text-[12.5px] text-ink-3 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 L.A Dream Travel · Prototype réalisé pour un test technique : aucune réservation réelle n&apos;est émise.</p>
          <p>
            Photographies{" "}
            <a
              href="https://unsplash.com/?utm_source=la_dream_travel&utm_medium=referral"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-line-strong underline-offset-4 hover:text-ink"
            >
              Unsplash
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[11px] font-medium tracking-[0.18em] text-ink-3 uppercase">{title}</p>
      <ul className="flex flex-col gap-2.5">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="text-[14px] text-ink-2 transition-colors hover:text-ink">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
