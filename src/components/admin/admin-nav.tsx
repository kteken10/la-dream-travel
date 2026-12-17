"use client";

import { Bell, FlaskConical, LayoutDashboard, Menu, Settings, Ticket, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";

type Item = { href: string; label: string; icon: LucideIcon; exact?: boolean };

const items: Item[] = [
  { href: "/admin", label: "Tableau de bord", icon: LayoutDashboard, exact: true },
  { href: "/admin/reservations", label: "Réservations", icon: Ticket },
  { href: "/admin/notifications", label: "Notifications de paiement", icon: Bell },
  { href: "/admin/laboratoire", label: "Laboratoire de paiement", icon: FlaskConical },
  { href: "/admin/reglages", label: "Réglages", icon: Settings },
];

function NavLinks({ pathname, onNavigate }: { pathname: string | null; onNavigate?: () => void }) {
  return (
    <ul className="flex flex-col gap-0.5">
      {items.map(({ href, label, icon: Icon, exact }) => {
        const active = pathname !== null && (exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                active ? "bg-accent-soft text-accent-ink" : "text-ink-2 hover:bg-muted hover:text-ink",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function CurrentNavLinks(props: { onNavigate?: () => void }) {
  return <NavLinks pathname={usePathname()} {...props} />;
}

/** Navigation latérale (ordinateur). Le lien actif dépend de l'URL : rendu dans un Suspense. */
export function AdminSidebarNav() {
  return (
    <nav aria-label="Back-office" className="px-3 py-4">
      <Suspense fallback={<NavLinks pathname={null} />}>
        <CurrentNavLinks />
      </Suspense>
    </nav>
  );
}

/** Barre supérieure (téléphone et tablette) : la navigation s'ouvre dans une feuille. */
export function AdminMobileBar({ account }: { account: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-canvas/90 px-4 backdrop-blur-md lg:hidden">
      <Link href="/admin" aria-label="Tableau de bord">
        <Logo />
      </Link>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="grid size-10 place-items-center rounded-md text-ink-2 hover:bg-muted hover:text-ink"
        aria-label="Ouvrir le menu du back-office"
      >
        <Menu className="size-5" aria-hidden />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Back-office" description="Agence L.A Dream Travel">
          <nav aria-label="Back-office">
            <Suspense fallback={<NavLinks pathname={null} />}>
              <CurrentNavLinks onNavigate={() => setOpen(false)} />
            </Suspense>
          </nav>
          <div className="mt-4 border-t border-line pt-4">{account}</div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
