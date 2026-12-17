import { Plane } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Éléments de signature de la marque, à employer avec retenue :
 * - Eyebrow : un sur-titre en capitales espacées, ciel lisible (comme « Choisissez votre place » sur le site officiel) ;
 * - FlightPath : une trajectoire en pointillés qui se termine par l'avion du logo, pour séparer deux temps d'une page.
 */
export function Eyebrow({ children, className, inverse }: { children: ReactNode; className?: string; inverse?: boolean }) {
  return (
    <p
      className={cn(
        "text-[12px] font-semibold tracking-[0.18em] uppercase",
        inverse ? "text-sky-soft" : "text-sky-ink",
        className,
      )}
    >
      {children}
    </p>
  );
}

/**
 * Arc en pointillés : le geste du logo, repris comme trajectoire.
 * `stretch` l'étire sur la largeur disponible (trait et pointillés gardent leur épaisseur).
 */
export function FlightArc({ className, stretch }: { className?: string; stretch?: boolean }) {
  return (
    <svg
      viewBox="0 0 120 28"
      preserveAspectRatio={stretch ? "none" : undefined}
      className={cn("h-7 w-[120px] overflow-visible", className)}
      aria-hidden
    >
      <path
        d="M2 24 C 34 2, 82 2, 108 14"
        fill="none"
        className="stroke-sky"
        strokeWidth="1.5"
        strokeDasharray="1 6"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function FlightPath({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("flex items-center gap-4", className)}>
      <span className="h-px flex-1 bg-gradient-to-r from-transparent to-line" />
      <span className="flex items-end">
        <FlightArc />
        <Plane className="-mb-0.5 -ml-2 size-4 rotate-[20deg] fill-sky text-sky" strokeWidth={1.5} />
      </span>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-line" />
    </div>
  );
}
