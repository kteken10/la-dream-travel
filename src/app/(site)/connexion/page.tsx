import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignInForm } from "@/components/auth/sign-in-form";
import { Container, Skeleton } from "@/components/ui/surfaces";
import { DEMO_PASSWORD, demoAccounts } from "@/content/demo-accounts";
import { homePathFor, roleLabels, safeNextPath } from "@/modules/access/permissions";
import { currentUser } from "@/modules/auth";
import { serverEnv } from "@/shared/env";

export const metadata: Metadata = { title: "Connexion", robots: { index: false } };

export default function SignInPage({ searchParams }: PageProps<"/connexion">) {
  return (
    <Container className="flex justify-center py-10 sm:py-16">
      <div className="flex w-full max-w-md flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-display text-[28px] leading-tight font-medium tracking-tight text-ink">Connexion</h1>
          <p className="text-[15px] text-ink-2">
            Espace agence et espace entreprise. Vous avez réservé un vol{"\u00a0"}?{" "}
            <Link href="/ma-reservation" className="font-medium text-accent hover:text-accent-hover">
              Retrouvez votre réservation
            </Link>{" "}
            sans compte.
          </p>
        </div>
        <Suspense fallback={<Skeleton className="h-72 rounded-xl" />}>
          <SignIn searchParams={searchParams} />
        </Suspense>
      </div>
    </Container>
  );
}

async function SignIn({ searchParams }: Pick<PageProps<"/connexion">, "searchParams">) {
  const { suite } = await searchParams;
  const next = typeof suite === "string" ? suite : undefined;
  const user = await currentUser();
  if (user) redirect(safeNextPath(next, homePathFor(user)));

  const demo = serverEnv().SHOW_DEMO_ACCOUNTS
    ? {
        password: DEMO_PASSWORD,
        accounts: demoAccounts.map((a) => ({
          email: a.email,
          fullName: a.fullName,
          roleLabel: roleLabels[a.platformRole ?? a.org!.role],
          scope: a.platformRole ? "Agence" : a.org!.slug,
        })),
      }
    : null;
  return <SignInForm next={next} demo={demo} />;
}
