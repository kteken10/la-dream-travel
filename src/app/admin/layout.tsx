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
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex h-16 items-center border-b border-line px-5">
          <Link href="/admin" aria-label="Tableau de bord" className="rounded-md">
            <Logo />
          </Link>
        </div>
        <AdminSidebarNav />
        <div className="mt-auto border-t border-line p-4">{account}</div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminMobileBar account={account} />
        <main id="contenu" className="flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          <div className="mx-auto flex max-w-6xl flex-col gap-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
