"use client";

import { Building2, LayoutDashboard, Menu, Plane, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";

const links = [
  { href: "/", label: "Vols", icon: Plane, match: (p: string) => p === "/" || p.startsWith("/vols") || p.startsWith("/reservation/") },
  { href: "/ma-reservation", label: "Retrouver une réservation", icon: Search, match: (p: string) => p.startsWith("/ma-reservation") },
  { href: "/entreprise", label: "Espace entreprise", icon: Building2, match: (p: string) => p.startsWith("/entreprise") },
  { href: "/admin", label: "Agence", icon: LayoutDashboard, match: (p: string) => p.startsWith("/admin") },
];

/**
 * En-tête : le lien actif dépend de l'URL, connue seulement à la requête. La navigation est donc rendue
 * dans un <Suspense> dont la version de repli (sans lien actif) fait partie de la page pré-rendue.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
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
      <nav aria-label="Navigation principale" className="hidden items-center gap-1 md:flex">
        {links.map(({ href, label, match }) => {
          const active = isActive(match);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-2 text-sm font-medium transition-colors",
                active ? "bg-surface text-ink shadow-card ring-1 ring-line" : "text-ink-2 hover:bg-muted hover:text-ink",
              )}
            >
              {label}
            </Link>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex size-10 items-center justify-center rounded-md text-ink-2 hover:bg-muted hover:text-ink md:hidden"
        aria-label="Ouvrir le menu"
      >
        <Menu className="size-5" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Menu" className="md:hidden">
          <nav aria-label="Navigation principale" className="-mx-2 flex flex-col pb-2">
            {links.map(({ href, label, icon: Icon, match }) => (
              <Link
                key={href}
                href={href}
                onNavigate={() => setOpen(false)}
                aria-current={isActive(match) ? "page" : undefined}
                className="flex items-center gap-3 rounded-md px-3 py-3 text-[15px] font-medium text-ink hover:bg-muted aria-[current=page]:bg-accent-soft aria-[current=page]:text-accent-ink"
              >
                <Icon className="size-4 text-ink-3" aria-hidden />
                {label}
              </Link>
            ))}
          </nav>
        </DialogContent>
      </Dialog>
    </>
  );
}
