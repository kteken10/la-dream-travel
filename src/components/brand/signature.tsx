import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Éléments de signature de la marque, à employer avec retenue :
 * - Eyebrow : un filet champagne suivi d'un sur-titre en capitales espacées ;
 * - Horizon : un filet fin ponctué d'un soleil, pour séparer deux temps d'une page.
 */
export function Eyebrow({ children, className, inverse }: { children: ReactNode; className?: string; inverse?: boolean }) {
  return (
    <p
      className={cn(
        "inline-flex items-center gap-3 text-[11.5px] font-medium tracking-[0.2em] uppercase",
        inverse ? "text-white/90" : "text-gold-ink",
        className,
      )}
    >
      <span aria-hidden className="h-px w-7 bg-gold" />
      {children}
    </p>
  );
}

export function Horizon({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("flex items-center gap-3", className)}>
      <span className="h-px flex-1 bg-gradient-to-r from-transparent to-gold-line" />
      <span className="size-1.5 rounded-full bg-gold" />
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-gold-line" />
    </div>
  );
}
