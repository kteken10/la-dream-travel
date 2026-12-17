import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/surfaces";
import { requireUser } from "@/modules/auth";
import { findRequestByBooking } from "@/modules/b2b";

type Props = PageProps<"/entreprise/paiement/[reference]">;

/**
 * Retour de la page de paiement (Stripe ou simulateur) : on rejoint la demande correspondante.
 * Rien n'est confirmé ici ; seule la notification du prestataire fait passer la réservation à « payée ».
 */
export default function CompanyPaymentReturn({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
      <Return params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Return({ params, searchParams }: Props): Promise<never> {
  const [{ reference }, query] = await Promise.all([params, searchParams]);
  const user = await requireUser(`/entreprise/paiement/${reference}`);
  const request = /^RES-\d{3,}$/.test(reference) ? await findRequestByBooking(user, reference) : null;
  if (!request) redirect("/entreprise/demandes");
  redirect(`/entreprise/demandes/${request}?paiement=${query.annule === "1" ? "annule" : "retour"}`);
}
