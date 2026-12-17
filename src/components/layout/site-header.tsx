"use client";

import { LayoutDashboard, Menu, Plane, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";

const links = [
  { href: "/", label: "Vols", icon: Plane, match: (p: string) => p === "/" || p.startsWith("/vols") || p.startsWith("/reservation/") },
  { href: "/ma-reservation", label: "Ma réservation", icon: Search, match: (p: string) => p.startsWith("/ma-reservation") },
];

/**
 * En-tête : le lien actif dépend de l'URL, connue seulement à la requête. La navigation est donc rendue
 * dans un <Suspense> dont la version de repli (sans lien actif) fait partie de la page pré-rendue.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-white/85 backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex h-[72px] w-full max-w-7xl items-center justify-between gap-6 px-5 sm:px-8 lg:px-10">
        <Link href="/" className="rounded-md" aria-label="L.A Dream Travel, accueil">
          <Logo />
        </Link>
        <Suspense fallback={<HeaderNav pathname={null} />}>
          <CurrentHeaderNav />
        </Suspense>
      </div>
    </header>
  );
}

function CurrentHeaderNav() {
  return <HeaderNav pathname={usePathname()} />;
}

function HeaderNav({ pathname }: { pathname: string | null }) {
  const [open, setOpen] = useState(false);
  const isActive = (match: (p: string) => boolean) => pathname !== null && match(pathname);

  return (
    <>
      <div className="hidden items-center gap-8 md:flex">
        <nav aria-label="Navigation principale" className="flex items-center gap-7">
          {links.map(({ href, label, match }) => {
            const active = isActive(match);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative py-2 text-[14px] font-medium transition-colors",
                  "after:absolute after:inset-x-0 after:-bottom-px after:h-px after:origin-left after:scale-x-0 after:bg-gold after:transition-transform after:duration-300",
                  active ? "text-ink after:scale-x-100" : "text-ink-2 hover:text-ink hover:after:scale-x-100",
                )}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        <span aria-hidden className="h-5 w-px bg-line" />
        <Link
          href="/admin"
          aria-current={isActive((p) => p.startsWith("/admin")) ? "page" : undefined}
          className="inline-flex h-9 items-center gap-2 rounded-full border border-line-strong/80 px-4 text-[13.5px] font-medium text-ink transition-colors hover:border-accent/40 hover:bg-subtle"
        >
          <LayoutDashboard className="size-3.5 text-gold-ink" aria-hidden />
          Espace agence
        </Link>
      </div>

      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex size-10 items-center justify-center rounded-full text-ink-2 hover:bg-subtle hover:text-ink md:hidden"
        aria-label="Ouvrir le menu"
      >
        <Menu className="size-5" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Menu" className="md:hidden">
          <nav aria-label="Navigation principale" className="-mx-2 flex flex-col pb-2">
            {[
              ...links,
              { href: "/admin", label: "Espace agence", icon: LayoutDashboard, match: (p: string) => p.startsWith("/admin") },
            ].map(({ href, label, icon: Icon, match }) => (
              <Link
                key={href}
                href={href}
                onNavigate={() => setOpen(false)}
                aria-current={isActive(match) ? "page" : undefined}
                className="flex items-center gap-3 rounded-xl px-3 py-3.5 text-[15px] font-medium text-ink hover:bg-subtle aria-[current=page]:bg-accent-soft"
              >
                <Icon className="size-4 text-gold-ink" aria-hidden />
                {label}
              </Link>
            ))}
          </nav>
        </DialogContent>
      </Dialog>
    </>
  );
}
