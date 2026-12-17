import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Statuts : un pictogramme qui dit où en est le dossier, suivi d'un mot. Pas de pastille colorée.
 *
 * Le cycle normal parle la langue de la marque : un cercle qui se remplit en marine, du brouillon à la confirmation.
 * Seules les exceptions prennent une couleur : le soleil de la marque pour ce qui demande un regard humain,
 * le rouge pour l'échec. Forme + couleur + mot : un statut reste lisible sans la couleur (daltonisme, impression).
 */
export type StatusKind =
  | "draft" // brouillon, en préparation : cercle pointillé
  | "waiting" // en attente (paiement ouvert) : un quart rempli
  | "progress" // en cours de traitement : moitié
  | "secured" // argent reçu, confirmation à venir : trois quarts
  | "done" // terminé : disque plein, coche
  | "attention" // à vérifier par un humain : disque soleil, point d'exclamation
  | "failed" // échec : disque rouge, croix
  | "closed" // annulé : cercle barré
  | "expired" // expiré : cercle et aiguilles
  | "returned" // remboursé : cercle et flèche de retour
  | "neutral"; // sans effet : cercle simple

const R = 6.25;

/** Part de disque (0 à 1) partant de midi, dans le sens des aiguilles : la progression du dossier. */
function pie(fraction: number, r = 3.4) {
  const angle = fraction * 2 * Math.PI;
  const x = 8 + r * Math.sin(angle);
  const y = 8 - r * Math.cos(angle);
  const large = fraction > 0.5 ? 1 : 0;
  return `M8 8 L8 ${8 - r} A${r} ${r} 0 ${large} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`;
}

export function StatusGlyph({ kind, className }: { kind: StatusKind; className?: string }) {
  const ring = (stroke: string, dashed = false) => (
    <circle cx="8" cy="8" r={R} fill="none" strokeWidth="1.5" className={stroke} strokeDasharray={dashed ? "2.1 2.1" : undefined} />
  );
  let body: ReactNode;
  switch (kind) {
    case "draft":
      body = ring("stroke-ink-3", true);
      break;
    case "waiting":
      body = (
        <>
          {ring("stroke-sky-ink")}
          <path d={pie(0.25)} className="fill-sky-ink" />
        </>
      );
      break;
    case "progress":
      body = (
        <>
          {ring("stroke-sky-ink")}
          <path d={pie(0.5)} className="fill-sky-ink" />
        </>
      );
      break;
    case "secured":
      body = (
        <>
          {ring("stroke-accent")}
          <path d={pie(0.75)} className="fill-accent" />
        </>
      );
      break;
    case "done":
      body = (
        <>
          <circle cx="8" cy="8" r="7" className="fill-accent" />
          <path d="M5.1 8.2 7.1 10.1 10.9 6.1" fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="stroke-white" />
        </>
      );
      break;
    case "attention":
      body = (
        <>
          <circle cx="8" cy="8" r="7" className="fill-sun" />
          <path d="M8 4.6v4.1" strokeWidth="1.7" strokeLinecap="round" className="stroke-accent" />
          <circle cx="8" cy="11.15" r="0.95" className="fill-accent" />
        </>
      );
      break;
    case "failed":
      body = (
        <>
          <circle cx="8" cy="8" r="7" className="fill-danger" />
          <path d="M5.7 5.7l4.6 4.6M10.3 5.7l-4.6 4.6" strokeWidth="1.6" strokeLinecap="round" className="stroke-white" />
        </>
      );
      break;
    case "closed":
      body = (
        <>
          {ring("stroke-ink-3")}
          <path d="M3.8 12.2 12.2 3.8" strokeWidth="1.5" strokeLinecap="round" className="stroke-ink-3" />
        </>
      );
      break;
    case "expired":
      body = (
        <>
          {ring("stroke-ink-3")}
          <path d="M8 4.9V8l2.1 1.4" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="stroke-ink-3" />
        </>
      );
      break;
    case "returned":
      body = (
        <>
          {ring("stroke-ink-2")}
          <path d="M10.6 8H5.6M7.6 6 5.6 8l2 2" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="stroke-ink-2" />
        </>
      );
      break;
    default:
      body = ring("stroke-ink-3");
  }
  return (
    <svg viewBox="0 0 16 16" aria-hidden className={cn("size-4 shrink-0", className)}>
      {body}
    </svg>
  );
}

type StatusProps = {
  kind: StatusKind;
  children: ReactNode;
  /** Explication au survol (le mot reste toujours affiché). */
  title?: string;
  className?: string;
};

/** Statut en ligne : pictogramme + mot, dans l'encre du texte. Pour les tableaux et les listes. */
export function Status({ kind, children, title, className }: StatusProps) {
  return (
    <span title={title} className={cn("inline-flex items-center gap-2 text-[13.5px] font-medium whitespace-nowrap text-ink", className)}>
      <StatusGlyph kind={kind} />
      {children}
    </span>
  );
}

/** Statut détaché (en-tête d'une fiche) : même pictogramme, posé sur une étiquette blanche cerclée. */
export function StatusTag({ kind, children, title, className }: StatusProps) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-2 rounded-full bg-surface py-1.5 pr-3.5 pl-2 text-[13.5px] font-semibold whitespace-nowrap text-ink shadow-card ring-1 ring-line",
        className,
      )}
    >
      <StatusGlyph kind={kind} />
      {children}
    </span>
  );
}
