import { cn } from "@/lib/cn";
import { logoPaths } from "./logo-paths";

/**
 * Logo officiel de L.A Dream Travel, redessiné en vecteur à partir de la version publiée
 * sur la-dreamtravel.com : même dessin, couleurs de la charte appliquées à plat pour rester net
 * de 16 px (favicon) à 200 px (page de connexion).
 *
 * - LogoMark : l'avion et son arc, seuls (en-tête compact, avatar, favicon) ;
 * - LogoBadge : le badge circulaire complet, tel que la marque l'emploie ;
 * - Wordmark : le nom, avec les lettres du badge ;
 * - Logo : le symbole suivi du nom, composition de l'en-tête et du pied de page.
 */

type Tone = { inverse?: boolean };

function markFills({ inverse }: Tone) {
  return inverse ? { swoosh: "fill-white", plane: "fill-white" } : { swoosh: "fill-accent", plane: "fill-sky" };
}

/** Repère 720 × 720 recadré sur l'arc et l'avion. */
export function LogoMark({ className, inverse }: { className?: string } & Tone) {
  const f = markFills({ inverse });
  return (
    <svg viewBox="96 66 500 400" className={cn("h-8 w-auto", className)} aria-hidden>
      <path fillRule="evenodd" className={f.swoosh} d={logoPaths.swoosh} />
      <path fillRule="evenodd" className={f.plane} d={logoPaths.plane} />
    </svg>
  );
}

/** Badge circulaire complet ; `inverse` pour une surface sombre ou une photo. */
export function LogoBadge({ className, inverse, title }: { className?: string; title?: string } & Tone) {
  const f = markFills({ inverse });
  const text = inverse ? "fill-white" : "fill-accent";
  return (
    <svg
      viewBox="0 0 720 720"
      className={cn("size-16", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      {!inverse && <circle cx="360" cy="360" r="352" className="fill-white" />}
      <circle cx="360" cy="360" r="349" fill="none" strokeWidth="20" className={inverse ? "stroke-white" : "stroke-sky"} />
      <path fillRule="evenodd" className={f.swoosh} d={logoPaths.swoosh} />
      <path fillRule="evenodd" className={f.plane} d={logoPaths.plane} />
      <path fillRule="evenodd" className={text} d={logoPaths.dream} />
      <path fillRule="evenodd" className={text} d={logoPaths.travel} />
    </svg>
  );
}

/**
 * Nom de la marque avec ses propres lettres (celles du badge) : « L.A.Dream » au-dessus de « Travel »,
 * centrés comme sur le logo d'origine.
 */
export function Wordmark({ className, inverse }: { className?: string } & Tone) {
  return (
    <svg viewBox="100 470 510 164" className={cn("h-8 w-auto", className)} aria-hidden>
      <path fillRule="evenodd" className={inverse ? "fill-white" : "fill-accent"} d={logoPaths.dream} />
      <path fillRule="evenodd" className={inverse ? "fill-white/80" : "fill-sky-ink"} d={logoPaths.travel} />
    </svg>
  );
}

export function Logo({ className, compact, inverse }: { className?: string; compact?: boolean } & Tone) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark inverse={inverse} className="h-9" />
      {!compact && <Wordmark inverse={inverse} className="h-[30px]" />}
      <span className="sr-only">L.A Dream Travel</span>
    </span>
  );
}
