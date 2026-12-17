import { Lock } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/surfaces";

/** Compte connecté mais sans le rôle requis : on le dit, sans rien révéler de la page demandée. */
export function CompanyAccessDenied({ reason }: { reason?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface">
      <EmptyState
        icon={Lock}
        title="Accès réservé"
        description={reason ?? "Votre rôle dans l'entreprise ne donne pas accès à cette page."}
        action={
          <Link href="/entreprise" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            Retour au tableau de bord
          </Link>
        }
      />
    </div>
  );
}
