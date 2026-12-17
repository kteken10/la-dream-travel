"use client";

import { Briefcase, Menu, Plane, Search } from "lucide-react";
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
 * En-tête. Sur l'accueil, il se pose en transparence sur la photo d'ouverture (logo blanc) ;
 * ailleurs, il reste collé en haut sur fond blanc.
 * Le lien actif dépend de l'URL, connue seulement à la requête sur les pages dynamiques : l'en-tête est donc
 * rendu dans un <Suspense> dont la version de repli (fond blanc, sans lien actif) fait partie de la page pré-rendue.
 */
export function SiteHeader() {
  return (
    <Suspense fallback={<HeaderBar pathname={null} />}>
      <CurrentHeader />
    </Suspense>
  );
}

function CurrentHeader() {
  return <HeaderBar pathname={usePathname()} />;
}

function HeaderBar({ pathname }: { pathname: string | null }) {
  const overlay = pathname === "/";
  return (
    <header
      className={cn(
        "z-40",
        overlay
          ? "absolute inset-x-0 top-0"
          : "sticky top-0 border-b border-line/80 bg-white/90 backdrop-blur-xl backdrop-saturate-150",
      )}
    >
      <div className="mx-auto flex h-[76px] w-full max-w-7xl items-center justify-between gap-6 px-5 sm:px-8 lg:px-10">
        <Link href="/" className="rounded-md" aria-label="L.A Dream Travel, accueil">
          <Logo inverse={overlay} />
        </Link>
        <HeaderNav pathname={pathname} overlay={overlay} />
      </div>
    </header>
  );
}

function HeaderNav({ pathname, overlay }: { pathname: string | null; overlay: boolean }) {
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
                  "relative py-2 text-[14.5px] font-semibold transition-colors",
                  "after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-sky after:transition-transform after:duration-300",
                  overlay
                    ? active
                      ? "text-white after:scale-x-100"
                      : "text-white/80 hover:text-white hover:after:scale-x-100"
                    : active
                      ? "text-ink after:scale-x-100"
                      : "text-ink-2 hover:text-ink hover:after:scale-x-100",
                )}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        <Link
          href="/admin"
          aria-current={isActive((p) => p.startsWith("/admin")) ? "page" : undefined}
          className={cn(
            "inline-flex h-10 items-center gap-2 rounded-full px-4.5 text-[14px] font-semibold transition-colors",
            overlay
              ? "bg-white/12 text-white ring-1 ring-white/35 backdrop-blur-md hover:bg-white/20"
              : "bg-accent text-white hover:bg-accent-hover",
          )}
        >
          <Briefcase className="size-4 text-sky" aria-hidden />
          Espace pro
        </Link>
      </div>

      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "flex size-10 items-center justify-center rounded-full md:hidden",
          overlay ? "text-white hover:bg-white/15" : "text-ink-2 hover:bg-subtle hover:text-ink",
        )}
        aria-label="Ouvrir le menu"
      >
        <Menu className="size-5" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Menu" className="md:hidden">
          <nav aria-label="Navigation principale" className="-mx-2 flex flex-col pb-2">
            {[
              ...links,
              { href: "/admin", label: "Espace pro", icon: Briefcase, match: (p: string) => p.startsWith("/admin") },
            ].map(({ href, label, icon: Icon, match }) => (
              <Link
                key={href}
                href={href}
                onNavigate={() => setOpen(false)}
                aria-current={isActive(match) ? "page" : undefined}
                className="flex items-center gap-3 rounded-xl px-3 py-3.5 text-[15px] font-semibold text-ink hover:bg-subtle aria-[current=page]:bg-accent-soft"
              >
                <Icon className="size-4 text-sky-ink" aria-hidden />
                {label}
              </Link>
            ))}
          </nav>
        </DialogContent>
      </Dialog>
    </>
  );
}
