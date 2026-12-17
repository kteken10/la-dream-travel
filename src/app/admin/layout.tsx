import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccountCard } from "@/components/admin/account-card";
import { AdminMobileBar, AdminSidebarNav } from "@/components/admin/admin-nav";
import { Logo } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui/surfaces";

export const metadata: Metadata = {
  title: { default: "Back-office", template: "%s · Back-office L.A Dream Travel" },
  robots: { index: false },
};

/**
 * Cadre du back-office. Il n'autorise rien : chaque page et chaque action vérifient elles-mêmes
 * la session et le rôle (un layout n'est pas réévalué à chaque navigation).
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  const account = (
    <Suspense fallback={<Skeleton className="h-16" />}>
      <AccountCard />
    </Suspense>
  );
  return (
    <div className="flex flex-1">
      {/* La colonne porte le fond sur toute la hauteur de la page ; le panneau, lui, reste visible au défilement. */}
      <div className="hidden w-[272px] shrink-0 border-r border-line bg-subtle lg:block print:hidden">
        <aside className="sticky top-0 flex h-dvh flex-col">
          <div className="flex h-[72px] items-center px-6">
            <Link href="/admin" aria-label="Tableau de bord" className="rounded-md">
              <Logo />
            </Link>
          </div>
          <p className="mt-4 px-6 text-[10.5px] font-medium tracking-[0.2em] text-ink-3 uppercase">Espace agence</p>
          <AdminSidebarNav />
          <div className="mt-auto p-4">
            <div className="rounded-2xl border border-line bg-surface p-4">{account}</div>
          </div>
        </aside>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminMobileBar account={account} />
        <main id="contenu" className="flex-1 px-5 py-8 sm:px-8 lg:px-12 lg:py-12 print:p-0">
          <div className="mx-auto flex max-w-6xl flex-col gap-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
