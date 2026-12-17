"use client";

import { Bell, FlaskConical, LayoutDashboard, Menu, ReceiptText, Settings, Ticket, type LucideIcon } from "lucide-react";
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
  { href: "/admin/factures", label: "Factures et avoirs", icon: ReceiptText },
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
                "group flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition-[background-color,color,box-shadow] duration-200",
                active
                  ? "bg-surface text-ink shadow-[0_1px_3px_rgb(12_26_43/0.08),0_0_0_1px_rgb(12_26_43/0.04)]"
                  : "text-ink-2 hover:bg-white/70 hover:text-ink",
              )}
            >
              <Icon className={cn("size-4 shrink-0", active ? "text-sky-ink" : "text-ink-3 group-hover:text-ink-2")} aria-hidden />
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
    <nav aria-label="Back-office" className="px-4 py-3">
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
    <div className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-line bg-white/85 px-5 backdrop-blur-xl lg:hidden print:hidden">
      <Link href="/admin" aria-label="Tableau de bord">
        <Logo />
      </Link>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="grid size-10 place-items-center rounded-full text-ink-2 hover:bg-subtle hover:text-ink"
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
