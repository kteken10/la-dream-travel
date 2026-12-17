"use client";

import { RefreshCw } from "lucide-react";
import { useState, useTransition } from "react";
import { verifyChainsAction } from "@/app/admin/billing-actions";
import { Button } from "@/components/ui/button";
import { StatusGlyph } from "@/components/ui/status";
import { Alert } from "@/components/ui/surfaces";
import type { ChainStatus } from "@/modules/invoicing";
import { formatTimestamp } from "@/shared/format";

const seriesLabel = { F: "Factures", AV: "Avoirs" } as const;

/**
 * Intégrité de la numérotation : chaque série est recalculée maillon par maillon (empreintes chaînées,
 * aucun numéro manquant, compteur cohérent). « Revérifier » inscrit le contrôle au journal, avec son auteur.
 */
export function ChainIntegrityPanel({ initial, checkedAt, canVerify }: { initial: ChainStatus[]; checkedAt: string; canVerify: boolean }) {
  const [chains, setChains] = useState(initial);
  const [at, setAt] = useState(checkedAt);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const valid = chains.every((c) => c.valid);

  const verify = () =>
    start(async () => {
      setError(null);
      const r = await verifyChainsAction();
      if (r.ok) {
        setChains(r.data.chains);
        setAt(r.data.checkedAt);
      } else setError(r.error.message);
    });

  return (
    <section aria-labelledby="integrity-title" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="integrity-title" className="font-semibold text-ink">
            Intégrité de la numérotation
          </h2>
          <p className="max-w-prose text-[13px] leading-relaxed text-ink-3">
            Chaque document porte l&apos;empreinte du précédent. Une modification faite en contournant la base rompt la chaîne et apparaît ici.
          </p>
        </div>
        {canVerify && (
          <Button type="button" variant="secondary" size="sm" onClick={verify} loading={pending}>
            {!pending && <RefreshCw aria-hidden />}
            Revérifier
          </Button>
        )}
      </div>

      {error && <Alert tone="danger">{error}</Alert>}

      {chains.length === 0 ? (
        <p className="text-sm text-ink-2">Aucun document émis pour l&apos;instant.</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2" aria-live="polite">
          {chains.map((c) => (
            <li key={`${c.series}-${c.year}`} className="flex items-start gap-3 rounded-lg bg-subtle/70 px-3.5 py-3">
              <StatusGlyph kind={c.valid ? "done" : "failed"} className="mt-0.5" />
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-sm font-medium text-ink">
                  {seriesLabel[c.series]} {c.year}
                  <span className="font-normal text-ink-2">
                    {" "}
                    · {c.documents} document{c.documents > 1 ? "s" : ""}
                  </span>
                </p>
                <p className="text-[13px] text-ink-2">
                  {c.valid
                    ? `${c.series}-${c.year}-000001 à ${c.series}-${c.year}-${String(c.documents).padStart(6, "0")}, sans trou, empreintes conformes`
                    : `${c.problem ?? "Chaîne rompue"}${c.firstInvalid ? ` : ${c.firstInvalid}` : ""}`}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="tabular text-[12px] text-ink-3" suppressHydrationWarning>
        {valid ? "Contrôle réussi" : "Anomalie détectée"} ·{" "}
        {formatTimestamp(at)}
      </p>
    </section>
  );
}
