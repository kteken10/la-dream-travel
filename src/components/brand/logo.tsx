import { cn } from "@/lib/cn";

/** Symbole : un soleil qui se lève sur l'horizon du Pacifique. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <rect width="32" height="32" rx="9" className="fill-accent" />
      <path d="M8 19a8 8 0 0 1 16 0" className="fill-white" />
      <path d="M6 22.5h20" className="stroke-white" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M10 26h12" className="stroke-white/70" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!compact && (
        <span className="flex items-baseline gap-1.5 leading-none">
          <span className="font-display text-[19px] font-semibold tracking-tight text-ink">L.A Dream</span>
          <span className="text-[13px] font-medium tracking-[0.14em] text-ink-3 uppercase">Travel</span>
        </span>
      )}
    </span>
  );
}
