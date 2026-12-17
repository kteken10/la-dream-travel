import { ExternalLink, LogOut } from "lucide-react";
import Link from "next/link";
import { signOutAction } from "@/app/(site)/connexion/actions";
import { roleLabels } from "@/modules/access/permissions";
import { currentUser } from "@/modules/auth";

/** Compte connecté et déconnexion. Lit la session : à rendre dans un Suspense. */
export async function AccountCard() {
  const user = await currentUser();
  if (!user) return null;
  const role = user.platformRole ?? user.orgRole;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-full bg-accent font-display text-[17px] text-white ring-2 ring-gold-line ring-offset-2 ring-offset-surface"
        >
          {user.fullName
            .split(/\s+/)
            .map((part) => part[0])
            .join("")
            .slice(0, 2)
            .toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[14px] font-semibold text-ink">{user.fullName}</p>
          <p className="truncate text-[12px] text-gold-ink">{role ? roleLabels[role] : "Sans rôle"}</p>
        </div>
      </div>
      <div className="-mx-1 flex flex-col border-t border-line pt-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-[12.5px] font-medium text-ink-2 hover:bg-subtle hover:text-ink"
        >
          <ExternalLink className="size-3.5" aria-hidden />
          Voir le site
        </Link>
        <form action={signOutAction}>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-[12.5px] font-medium text-ink-2 hover:bg-subtle hover:text-ink"
          >
            <LogOut className="size-3.5" aria-hidden />
            Se déconnecter
          </button>
        </form>
      </div>
    </div>
  );
}
