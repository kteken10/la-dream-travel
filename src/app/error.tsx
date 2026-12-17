"use client";

import { RotateCcw } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button, buttonVariants } from "@/components/ui/button";

/** Erreur inattendue pendant le rendu d'une page : un message clair et l'identifiant à transmettre, jamais la trace. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="contenu" className="flex flex-1 flex-col">
      <div className="flex h-[72px] items-center px-5 sm:px-8 lg:px-10">
        <Link href="/" aria-label="L.A Dream Travel, accueil" className="rounded-md">
          <Logo />
        </Link>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 py-20 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-danger-soft text-danger ring-1 ring-danger/30">
          <RotateCcw className="size-6" aria-hidden />
        </span>
        <div className="flex max-w-md flex-col gap-2">
          <h1 className="font-display text-display-sm text-ink sm:text-display-md">Un problème est survenu</h1>
          <p className="text-[15px] leading-relaxed text-ink-2">
            La page n&apos;a pas pu s&apos;afficher. Réessayez dans un instant ; vos réservations et vos paiements ne sont pas affectés.
          </p>
          {error.digest ? <p className="text-[13px] text-ink-3">Référence de l&apos;incident : {error.digest}</p> : null}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button size="md" onClick={reset}>
            Réessayer
          </Button>
          <Link href="/" className={buttonVariants({ variant: "secondary", size: "md" })}>
            Retour à l&apos;accueil
          </Link>
        </div>
      </div>
    </main>
  );
}
