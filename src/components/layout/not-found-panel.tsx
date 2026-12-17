import { Compass } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

/**
 * Page introuvable. La même réponse vaut pour une adresse qui n'existe pas et pour une donnée d'un autre
 * compte ou d'une autre entreprise : rien ne permet de deviner qu'elle existe.
 */
export function NotFoundPanel({ backHref, backLabel }: { backHref: string; backLabel: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 py-20 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-sky-soft text-sky-ink ring-1 ring-sky-line">
        <Compass className="size-6" aria-hidden />
      </span>
      <div className="flex max-w-md flex-col gap-2">
        <h1 className="font-display text-display-sm text-ink sm:text-display-md">Page introuvable</h1>
        <p className="text-[15px] leading-relaxed text-ink-2">
          Cette page n&apos;existe pas, ou elle n&apos;est pas accessible avec votre compte. Vérifiez l&apos;adresse, ou repartez du lien ci-dessous.
        </p>
      </div>
      <Link href={backHref} className={buttonVariants({ size: "md" })}>
        {backLabel}
      </Link>
    </div>
  );
}
