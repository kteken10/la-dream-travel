import Image from "next/image";
import type { Carrier } from "@/modules/flights/domain/types";
import { cn } from "@/lib/cn";

/** Teintes de la charte pour les compagnies sans logo : une couleur stable par compagnie, jamais aléatoire. */
const tints = ["bg-accent", "bg-lagoon", "bg-sky-ink"] as const;

function tintFor(iata: string) {
  const sum = [...iata].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return tints[sum % tints.length];
}

/**
 * Marque de la compagnie : son logo quand le fournisseur en donne un (Duffel), sinon une dérive d'avion stylisée
 * dans une teinte de la charte, avec le code de la compagnie.
 */
export function CarrierMark({ carrier, className }: { carrier: Carrier; className?: string }) {
  const logo = carrier.logoUrl?.startsWith("https://assets.duffel.com/") ? carrier.logoUrl : undefined;
  if (logo) {
    return (
      <span aria-hidden className={cn("flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-surface ring-1 ring-line", className)}>
        <Image src={logo} alt="" width={26} height={26} unoptimized className="size-[26px] object-contain" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={cn("relative flex size-10 shrink-0 items-end overflow-hidden rounded-[12px] p-1.5", tintFor(carrier.iata), className)}
    >
      <svg viewBox="0 0 40 40" className="absolute inset-0 size-full" aria-hidden>
        <path d="M14 40 L26 6 Q28 2 32 3 L33 3 L30 40 Z" className="fill-white/15" />
        <path d="M30 40 L32.6 14 L40 40 Z" className="fill-sky/60" />
      </svg>
      <span className="relative text-[10.5px] leading-none font-bold tracking-[0.04em] text-white">{carrier.iata}</span>
    </span>
  );
}
