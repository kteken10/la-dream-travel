import { CircleAlert, CircleCheck, CircleMinus, CircleSlash, Clock } from "lucide-react";
import type { ProviderStatus } from "@/modules/flights/domain/types";
import { cn } from "@/lib/cn";
import { pluralize } from "@/shared/format";

const display: Record<ProviderStatus["outcome"], { icon: typeof CircleCheck; className: string; text: (s: ProviderStatus) => string }> = {
  ok: { icon: CircleCheck, className: "text-success", text: (s) => pluralize(s.offerCount, "offre") },
  empty: { icon: CircleMinus, className: "text-ink-3", text: () => "aucune offre" },
  timeout: { icon: Clock, className: "text-warning", text: () => "délai dépassé" },
  error: { icon: CircleAlert, className: "text-danger", text: () => "indisponible" },
  disabled: { icon: CircleSlash, className: "text-ink-3", text: () => "non configuré" },
};

/** Réponse de chaque fournisseur à cette recherche : état, nombre d'offres, temps de réponse. */
export function ProviderStatuses({ statuses }: { statuses: ProviderStatus[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-2" aria-label="Fournisseurs interrogés">
      <li className="font-semibold text-ink-3">Fournisseurs</li>
      {statuses.map((s) => {
        const d = display[s.outcome];
        const Icon = d.icon;
        return (
          <li key={s.provider} className="flex items-center gap-1.5" title={s.message}>
            <Icon className={cn("size-3.5", d.className)} aria-hidden />
            <span className="font-medium text-ink">{s.isDemo ? "Démo" : s.label}</span>
            <span>{d.text(s)}</span>
            {s.outcome !== "disabled" && (
              <span className="tabular text-ink-3">· {(s.durationMs / 1000).toFixed(1).replace(".", ",")} s</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
