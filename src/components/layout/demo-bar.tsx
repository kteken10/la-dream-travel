"use client";

import { ArrowRight, CircleAlert, FlaskConical, LayoutDashboard, Palette, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/surfaces";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { demoScenarios } from "@/content/demo-scenarios";

export type InstanceStatus = { label: string; value: string; live: boolean }[];

const scenarioIcons = { "prix-modifie": TrendingUp, "vol-complet": CircleAlert } as const;

/**
 * Bandeau de démonstration : il dit, sur chaque page publique, que rien n'est réellement émis,
 * et réunit ce qui ne sert qu'à l'évaluation (scénarios, état des branchements, accès agence)
 * hors des parcours client.
 */
export function DemoBar({ status }: { status: InstanceStatus }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative z-50 bg-accent text-white">
      <div className="mx-auto flex h-9 w-full max-w-7xl items-center justify-between gap-4 px-5 text-[12.5px] sm:px-8 lg:px-10">
        <p className="flex min-w-0 items-center gap-2 text-white/80">
          <FlaskConical className="size-3.5 shrink-0 text-sky" aria-hidden />
          <span className="truncate">
            <span className="font-semibold text-white">Démonstration technique</span>
            <span className="hidden sm:inline"> · aucun billet réel n&apos;est émis, aucun paiement réel n&apos;est encaissé</span>
          </span>
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 font-semibold text-white underline decoration-sky/70 underline-offset-4 transition-colors hover:decoration-white"
        >
          Scénarios de démo
          <ArrowRight className="size-3.5" aria-hidden />
        </button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title="Visite guidée"
          description="Ce site est un prototype réalisé dans le cadre d'un test technique. Les deux imprévus ci-dessous sont rejoués par un fournisseur simulé, sur des vols fictifs."
          className="sm:max-w-xl"
        >
          <div className="flex flex-col gap-6 pb-3">
            <section aria-labelledby="demo-scenarios" className="flex flex-col gap-3">
              <h3 id="demo-scenarios" className="text-[12px] font-semibold tracking-[0.16em] text-ink-3 uppercase">
                Deux imprévus, rejoués à volonté
              </h3>
              <ul className="flex flex-col gap-2.5">
                {demoScenarios.map((s) => {
                  const Icon = scenarioIcons[s.slug];
                  return (
                    <li key={s.slug}>
                      <a
                        href={`/demo/${s.slug}`}
                        className="group flex flex-col gap-2 rounded-2xl border border-line p-4 transition-colors hover:border-line-strong hover:bg-subtle"
                      >
                        <span className="flex items-center justify-between gap-3">
                          <span className="font-display text-[17px] text-ink">{s.route}</span>
                          <Badge tone={s.tone}>
                            <Icon aria-hidden />
                            {s.tag}
                          </Badge>
                        </span>
                        <span className="text-[13.5px] leading-relaxed text-ink-2">{s.text}</span>
                        <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-accent">
                          Lancer ce parcours
                          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section aria-labelledby="demo-instance" className="flex flex-col gap-3">
              <h3 id="demo-instance" className="text-[12px] font-semibold tracking-[0.16em] text-ink-3 uppercase">
                Sur cette instance
              </h3>
              <dl className="grid gap-2.5 sm:grid-cols-2">
                {status.map((s) => (
                  <div key={s.label} className="flex items-start gap-2.5 rounded-xl bg-subtle px-4 py-3">
                    <span aria-hidden className={`mt-[7px] size-1.5 shrink-0 rounded-full ${s.live ? "bg-sky" : "bg-sun"}`} />
                    <div className="text-[13.5px]">
                      <dt className="font-semibold text-ink">{s.label}</dt>
                      <dd className="text-ink-2">{s.value}</dd>
                    </div>
                  </div>
                ))}
              </dl>
            </section>

            <nav aria-label="Accès réservés à l'évaluation" className="grid gap-2.5 sm:grid-cols-2">
              <Link
                href="/connexion"
                onNavigate={() => setOpen(false)}
                className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-[14px] font-semibold text-ink transition-colors hover:border-line-strong hover:bg-subtle"
              >
                <LayoutDashboard className="size-4 text-sky-ink" aria-hidden />
                Espace agence (comptes de démo)
              </Link>
              <Link
                href="/design-system"
                onNavigate={() => setOpen(false)}
                className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-[14px] font-semibold text-ink transition-colors hover:border-line-strong hover:bg-subtle"
              >
                <Palette className="size-4 text-sky-ink" aria-hidden />
                Design system
              </Link>
            </nav>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
