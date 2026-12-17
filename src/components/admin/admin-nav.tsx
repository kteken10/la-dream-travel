"use client";

import { Bell, FlaskConical, LayoutDashboard, Menu, PlaneTakeoff, ReceiptText, Settings, Ticket, Users, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";

type Item = { href: string; label: string; icon: LucideIcon; exact?: boolean; roles?: readonly string[] };
type Space = "admin" | "entreprise";

const SUPERVISORS = ["manager", "org_admin"] as const;

/** Les deux espaces connectés partagent le même cadre ; seules leurs entrées changent. */
const spaces: Record<Space, { label: string; home: string; items: Item[] }> = {
  admin: {
    label: "Back-office",
    home: "/admin",
    items: [
      { href: "/admin", label: "Tableau de bord", icon: LayoutDashboard, exact: true },
      { href: "/admin/reservations", label: "Réservations", icon: Ticket },
      { href: "/admin/factures", label: "Factures et avoirs", icon: ReceiptText },
      { href: "/admin/notifications", label: "Notifications de paiement", icon: Bell },
      { href: "/admin/laboratoire", label: "Laboratoire de paiement", icon: FlaskConical },
      { href: "/admin/reglages", label: "Réglages", icon: Settings },
    ],
  },
  entreprise: {
    label: "Espace entreprise",
    home: "/entreprise",
    items: [
      { href: "/entreprise", label: "Tableau de bord", icon: LayoutDashboard, exact: true },
      { href: "/entreprise/demandes", label: "Demandes de voyage", icon: PlaneTakeoff },
      { href: "/entreprise/reservations", label: "Réservations et dépenses", icon: Wallet, roles: SUPERVISORS },
      { href: "/entreprise/membres", label: "Membres", icon: Users, roles: ["org_admin"] },
    ],
  },
};

const visibleItems = (space: Space, role?: string | null) =>
  spaces[space].items.filter((i) => !i.roles || (role != null && i.roles.includes(role)));

function NavLinks({ items, pathname, onNavigate }: { items: Item[]; pathname: string | null; onNavigate?: () => void }) {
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

function CurrentNavLinks(props: { items: Item[]; onNavigate?: () => void }) {
  return <NavLinks pathname={usePathname()} {...props} />;
}

type NavProps = { space?: Space; role?: string | null };

/** Navigation latérale (ordinateur). Le lien actif dépend de l'URL : rendu dans un Suspense. */
export function AdminSidebarNav({ space = "admin", role }: NavProps) {
  const items = visibleItems(space, role);
  return (
    <nav aria-label={spaces[space].label} className="px-4 py-3">
      <Suspense fallback={<NavLinks items={items} pathname={null} />}>
        <CurrentNavLinks items={items} />
      </Suspense>
    </nav>
  );
}

/** Barre supérieure (téléphone et tablette) : la navigation s'ouvre dans une feuille. */
export function AdminMobileBar({ account, space = "admin", role, subtitle }: NavProps & { account: ReactNode; subtitle?: string }) {
  const [open, setOpen] = useState(false);
  const { label, home } = spaces[space];
  const items = visibleItems(space, role);
  return (
    <div className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-line bg-white/85 px-5 backdrop-blur-xl lg:hidden print:hidden">
      <Link href={home} aria-label="Tableau de bord">
        <Logo />
      </Link>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="grid size-10 place-items-center rounded-full text-ink-2 hover:bg-subtle hover:text-ink"
        aria-label={`Ouvrir le menu : ${label.toLowerCase()}`}
      >
        <Menu className="size-5" aria-hidden />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={label} description={subtitle ?? "Agence L.A Dream Travel"}>
          <nav aria-label={label}>
            <Suspense fallback={<NavLinks items={items} pathname={null} />}>
              <CurrentNavLinks items={items} onNavigate={() => setOpen(false)} />
            </Suspense>
          </nav>
          <div className="mt-4 border-t border-line pt-4">{account}</div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
