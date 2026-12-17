import { cn } from "@/lib/cn";

/**
 * Symbole : un soleil champagne qui se couche sur l'horizon, dans un disque bleu nuit.
 * Le reflet sous l'horizon rappelle l'océan du Pacifique, à Los Angeles.
 */
export function LogoMark({ className, inverse }: { className?: string; inverse?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <circle cx="16" cy="16" r="16" className={inverse ? "fill-white" : "fill-accent"} />
      <path d="M9.25 18.25a6.75 6.75 0 0 1 13.5 0Z" className="fill-gold" />
      <path d="M6.5 18.25h19" className={inverse ? "stroke-accent" : "stroke-white"} strokeWidth="1.25" strokeLinecap="round" />
      <path d="M10.5 21.5h11" className="stroke-gold" strokeWidth="1.25" strokeLinecap="round" opacity=".75" />
      <path d="M13.5 24.5h5" className="stroke-gold" strokeWidth="1.25" strokeLinecap="round" opacity=".45" />
    </svg>
  );
}

/** Logotype : « L.A Dream » en serif d'édition, « Travel » en capitales espacées champagne. */
export function Logo({ className, compact, inverse }: { className?: string; compact?: boolean; inverse?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark inverse={inverse} />
      {!compact && (
        <span className="flex items-baseline gap-2 leading-none">
          <span className={cn("font-display text-[25px] tracking-[-0.01em]", inverse ? "text-white" : "text-ink")}>L.A Dream</span>
          <span className={cn("text-[10.5px] font-medium tracking-[0.32em] uppercase", inverse ? "text-gold" : "text-gold-ink")}>
            Travel
          </span>
        </span>
      )}
    </span>
  );
}
