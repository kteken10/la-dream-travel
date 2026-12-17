import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignInForm } from "@/components/auth/sign-in-form";
import { Eyebrow } from "@/components/brand/signature";
import { Photo, PhotoCredit } from "@/components/media/photo";
import { Container, Skeleton } from "@/components/ui/surfaces";
import { DEMO_PASSWORD, demoAccounts, demoOrgName } from "@/content/demo-accounts";
import { curatedImage } from "@/content/images";
import { homePathFor, roleLabels, safeNextPath } from "@/modules/access/permissions";
import { currentUser } from "@/modules/auth";
import { serverEnv } from "@/shared/env";

export const metadata: Metadata = { title: "Connexion", robots: { index: false } };

export default function SignInPage({ searchParams }: PageProps<"/connexion">) {
  const photo = curatedImage("signin");
  return (
    <Container className="grid items-stretch gap-12 py-10 sm:py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16">
      <div className="mx-auto flex w-full max-w-md flex-col gap-8 lg:py-6">
        <div className="flex flex-col gap-4">
          <Eyebrow>Espace professionnel</Eyebrow>
          <h1 className="font-display text-display-md text-ink sm:text-display-lg">Bon retour parmi nous.</h1>
          <p className="text-[15px] leading-relaxed text-ink-2">
            Espace agence et espace entreprise. Vous avez réservé un vol{"\u00a0"}?{" "}
            <Link
              href="/ma-reservation"
              className="font-medium text-ink underline decoration-sky/60 underline-offset-4 hover:decoration-accent"
            >
              Retrouvez votre réservation
            </Link>{" "}
            sans compte.
          </p>
        </div>
        <Suspense fallback={<Skeleton className="h-72 rounded-xl" />}>
          <SignIn searchParams={searchParams} />
        </Suspense>
      </div>
      <figure className="relative hidden min-h-[620px] overflow-hidden rounded-[28px] bg-muted lg:block">
        <Photo image={photo} sizes="(min-width: 1280px) 620px, 50vw" preload decorative />
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,transparent_45%,rgb(9_21_50/0.72)_100%)]" />
        <figcaption className="absolute inset-x-10 bottom-10 flex flex-col gap-4 text-white">
          <Eyebrow inverse>L.A Dream Travel</Eyebrow>
          <p className="font-display text-[34px] leading-[1.1]">
            Chaque réservation suivie, <span className="text-sky">du premier clic au dernier euro.</span>
          </p>
        </figcaption>
        <PhotoCredit image={photo} className="absolute top-4 right-4 rounded-full bg-black/30 px-2.5 py-1 text-white/90 backdrop-blur-sm" />
      </figure>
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
        accounts: demoAccounts
          .filter((a) => a.listed)
          .map((a) => ({
            email: a.email,
            fullName: a.fullName,
            roleLabel: roleLabels[a.platformRole ?? a.org!.role],
            scope: a.platformRole ? "L.A Dream Travel" : demoOrgName(a.org!.slug),
          })),
      }
    : null;
  return <SignInForm next={next} demo={demo} />;
}
