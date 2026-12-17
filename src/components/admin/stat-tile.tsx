import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Indicateur chiffré (dataviz : « stat tile »). Libellé discret, valeur en grand dans la typographie de titre de la marque
 * (chiffres proportionnels : pas de `tabular` sur un grand nombre isolé), précision dans les encres de texte.
 */
export function StatTile({ label, value, note, className }: { label: string; value: string; note?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-3 rounded-xl border border-line bg-surface p-6", className)}>
      <p className="text-[13.5px] font-medium text-ink-2">{label}</p>
      <p className="font-display text-[40px] leading-none text-ink sm:text-[46px]">{value}</p>
      {note && <p className="text-[13px] leading-snug text-ink-3">{note}</p>}
    </div>
  );
}

/**
 * Jauge d'un ratio unique (dataviz : « meter ») : remplissage dans la teinte d'accent,
 * piste dans un ton plus clair de la même teinte ; la valeur est aussi écrite en toutes lettres.
 */
export function Meter({ label, value, caption }: { label: string; value: number; caption: string }) {
  const percent = Math.round(Math.min(Math.max(value, 0), 1) * 100);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium text-ink-2">{label}</span>
        <span className="font-display text-[22px] leading-none text-ink">{percent} %</span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent} %, ${caption}`}
        className="h-1.5 overflow-hidden rounded-full bg-accent-tint"
      >
        <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-[13px] text-ink-3">{caption}</p>
    </div>
  );
}
