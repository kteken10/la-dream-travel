import { ShieldX } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/surfaces";

export function AccessDenied({ what = "Cette page est réservée au personnel de l'agence." }: { what?: string }) {
  return (
    <div className="rounded-xl bg-surface shadow-card ring-1 ring-line">
      <EmptyState
        icon={ShieldX}
        title="Accès refusé"
        description={`${what} Votre compte n'a pas le rôle nécessaire.`}
        action={
          <Link href="/" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            Retour au site
          </Link>
        }
      />
    </div>
  );
}
