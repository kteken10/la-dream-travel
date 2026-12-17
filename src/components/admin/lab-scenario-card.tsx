"use client";

import { CircleCheck, CircleX, Play, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { runLabScenarioAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Alert, Badge } from "@/components/ui/surfaces";
import { cn } from "@/lib/cn";
import type { LabRun } from "@/modules/payments";

type Props = { scenario: { key: string; n: number; title: string; does: string; expected: string }; stripe: boolean };

export function LabScenarioCard({ scenario, stripe }: Props) {
  const [run, setRun] = useState<LabRun | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const launch = () =>
    start(async () => {
      setError(null);
      const r = await runLabScenarioAction(scenario.key);
      if (r.ok) setRun(r.data);
      else setError(r.error.message);
    });

  return (
    <section
      aria-labelledby={`lab-${scenario.key}`}
      className={cn(
        "flex flex-col gap-4 rounded-xl bg-surface p-5 shadow-card ring-1",
        run ? (run.passed ? "ring-success/40" : "ring-danger/40") : "ring-line",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Badge tone="accent" className="self-start">
            Scénario {scenario.n}
          </Badge>
          <h2 id={`lab-${scenario.key}`} className="font-semibold text-ink">
            {scenario.title}
          </h2>
        </div>
        <Button type="button" size="sm" variant={run ? "secondary" : "primary"} onClick={launch} loading={pending}>
          {!pending && (run ? <RotateCcw aria-hidden /> : <Play aria-hidden />)}
          {run ? "Relancer" : "Lancer"}
        </Button>
      </div>
      <dl className="flex flex-col gap-2 text-sm">
        <div>
          <dt className="text-[11px] font-medium tracking-[0.16em] text-ink-3 uppercase">Ce que fait le laboratoire</dt>
          <dd className="text-ink-2">{scenario.does}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-medium tracking-[0.16em] text-ink-3 uppercase">Résultat attendu</dt>
          <dd className="text-ink-2">{scenario.expected}</dd>
        </div>
      </dl>
      {pending && (
        <p className="text-sm text-ink-2" role="status">
          {stripe ? "Opérations Stripe en cours, puis attente de la notification…" : "Exécution en cours…"}
        </p>
      )}
      {error && <Alert tone="danger">{error}</Alert>}
      {run && !pending && (
        <div className="flex flex-col gap-3 border-t border-line pt-4" aria-live="polite">
          <p className={cn("flex items-start gap-2 text-sm font-semibold", run.passed ? "text-success" : "text-danger")}>
            {run.passed ? (
              <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
            ) : (
              <CircleX className="mt-0.5 size-4 shrink-0" aria-hidden />
            )}
            {run.verdict}
          </p>
          <ol className="flex list-decimal flex-col gap-1 pl-5 text-[13px] text-ink-2 marker:text-ink-3">
            {run.steps.map((s, i) => (
              <li key={i} className="break-words">
                {s}
              </li>
            ))}
          </ol>
          {run.reference && (
            <Link
              href={`/admin/reservations/${run.reference}`}
              className="self-start text-sm font-medium text-accent hover:text-accent-hover"
            >
              Voir {run.reference} et son historique
            </Link>
          )}
          {run.key === "orphan" && (
            <Link
              href="/admin/notifications?filtre=attention"
              className="self-start text-sm font-medium text-accent hover:text-accent-hover"
            >
              Voir la notification sans réservation
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
