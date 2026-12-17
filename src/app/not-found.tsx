import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { NotFoundPanel } from "@/components/layout/not-found-panel";

export const metadata: Metadata = { title: "Page introuvable", robots: { index: false } };

/** Adresse inconnue, hors de tout espace : le cadre minimal de la marque, et le chemin du retour. */
export default function NotFound() {
  return (
    <main id="contenu" className="flex flex-1 flex-col">
      <div className="flex h-[72px] items-center px-5 sm:px-8 lg:px-10">
        <Link href="/" aria-label="L.A Dream Travel, accueil" className="rounded-md">
          <Logo />
        </Link>
      </div>
      <NotFoundPanel backHref="/" backLabel="Retour à l'accueil" />
    </main>
  );
}
