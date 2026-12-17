import { StatusGlyph, type StatusKind } from "@/components/ui/status";
import type { ProviderStatus } from "@/modules/flights/domain/types";
import { pluralize } from "@/shared/format";

const display: Record<ProviderStatus["outcome"], { kind: StatusKind; text: (s: ProviderStatus) => string }> = {
  ok: { kind: "done", text: (s) => pluralize(s.offerCount, "offre") },
  empty: { kind: "neutral", text: () => "aucune offre" },
  timeout: { kind: "attention", text: () => "délai dépassé" },
  error: { kind: "failed", text: () => "indisponible" },
  disabled: { kind: "closed", text: () => "non configuré" },
};

/** Réponse de chaque fournisseur à cette recherche : état, nombre d'offres, temps de réponse. */
export function ProviderStatuses({ statuses }: { statuses: ProviderStatus[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-2" aria-label="Fournisseurs interrogés">
      <li className="font-semibold text-ink-3">Fournisseurs</li>
      {statuses.map((s) => {
        const d = display[s.outcome];
        return (
          <li key={s.provider} className="flex items-center gap-1.5" title={s.message}>
            <StatusGlyph kind={d.kind} className="size-3.5" />
            <span className="font-medium text-ink">{s.isDemo ? "Démo (vols fictifs)" : s.label}</span>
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
