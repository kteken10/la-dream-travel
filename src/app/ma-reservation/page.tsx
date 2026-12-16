import type { Metadata } from "next";
import { Suspense } from "react";
import { LookupForm } from "@/components/booking/lookup-form";
import { Container, PageHeader, Skeleton } from "@/components/ui/surfaces";

export const metadata: Metadata = { title: "Retrouver ma réservation" };

export default function LookupPage({ searchParams }: PageProps<"/ma-reservation">) {
  return (
    <Container className="max-w-lg py-10 sm:py-14">
      <PageHeader
        eyebrow="Voyageur invité"
        title="Retrouver ma réservation"
        description="Saisissez la référence reçue à la fin de votre réservation et l'email utilisé. L'accès reste ouvert 24 heures sur cet appareil."
        className="mb-6"
      />
      <div className="rounded-xl bg-surface p-5 shadow-card ring-1 ring-line sm:p-6">
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <Form searchParams={searchParams} />
        </Suspense>
      </div>
    </Container>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/ma-reservation">, "searchParams">) {
  const { ref } = await searchParams;
  const reference = typeof ref === "string" && /^RES-\d{3,}$/i.test(ref) ? ref.toUpperCase() : "";
  return <LookupForm initialReference={reference} />;
}
