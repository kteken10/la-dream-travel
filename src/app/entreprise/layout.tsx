import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { AccountCard } from "@/components/admin/account-card";
import { AdminMobileBar, AdminSidebarNav } from "@/components/admin/admin-nav";
import { Logo } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui/surfaces";
import { currentUser } from "@/modules/auth";

export const metadata: Metadata = {
  title: { default: "Espace entreprise", template: "%s · Espace entreprise L.A Dream Travel" },
  robots: { index: false },
};

/**
 * Cadre de l'espace entreprise. Comme le back-office, il n'autorise rien : chaque page et chaque action
 * vérifient la session et le rôle, et la base borne toute lecture à l'entreprise du compte (RLS).
 */
export default function CompanyLayout({ children }: LayoutProps<"/entreprise">) {
  const account = (
    <Suspense fallback={<Skeleton className="h-16" />}>
      <AccountCard />
    </Suspense>
  );
  return (
    <div className="flex flex-1">
      <div className="hidden w-[272px] shrink-0 border-r border-line bg-subtle lg:block print:hidden">
        <aside className="sticky top-0 flex h-dvh flex-col">
          <div className="flex h-[72px] items-center px-6">
            <Link href="/entreprise" aria-label="Tableau de bord" className="rounded-md">
              <Logo />
            </Link>
          </div>
          <Suspense fallback={<Skeleton className="mx-6 mt-4 h-40" />}>
            <CompanySidebar />
          </Suspense>
          <div className="mt-auto p-4">
            <div className="rounded-2xl border border-line bg-surface p-4">{account}</div>
          </div>
        </aside>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense fallback={<div className="h-16 border-b border-line lg:hidden" />}>
          <CompanyMobileBar account={account} />
        </Suspense>
        <main id="contenu" className="flex-1 px-5 py-8 sm:px-8 lg:px-12 lg:py-12 print:p-0">
          <div className="mx-auto flex max-w-6xl flex-col gap-8">{children}</div>
        </main>
      </div>
    </div>
  );
}

async function CompanySidebar() {
  const user = await currentUser();
  return (
    <>
      <div className="mt-4 flex flex-col gap-1 px-6">
        <p className="text-[10.5px] font-medium tracking-[0.2em] text-ink-3 uppercase">Espace entreprise</p>
        {user?.org && <p className="truncate text-[15px] font-semibold text-ink">{user.org.name}</p>}
      </div>
      <AdminSidebarNav space="entreprise" role={user?.orgRole} />
    </>
  );
}

async function CompanyMobileBar({ account }: { account: ReactNode }) {
  const user = await currentUser();
  return <AdminMobileBar account={account} space="entreprise" role={user?.orgRole} subtitle={user?.org?.name} />;
}
