"use client";

import { Info, Send } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { createRequestAction } from "@/app/entreprise/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Alert } from "@/components/ui/surfaces";
import { cn } from "@/lib/cn";
import type { RequestInput } from "@/modules/b2b/domain/requests";

type Props = { offerId: string; initial: Pick<RequestInput, "givenName" | "familyName">; today: string; managerHint: string };

/** Demande d'approbation : le voyageur (soi-même par défaut) et le motif. Le prix vient de l'offre, côté serveur. */
export function RequestForm({ offerId, initial, today, managerHint }: Props) {
  const [values, setValues] = useState<RequestInput>({ title: "" as RequestInput["title"], bornOn: "", justification: "", ...initial });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const set = (patch: Partial<RequestInput>) => setValues((v) => ({ ...v, ...patch }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      setMessage(null);
      const r = await createRequestAction(offerId, values);
      setErrors(r.errors ?? {});
      setMessage(r.message ?? null);
      if (r.errors) requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
    });
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      {message && <Alert tone="danger">{message}</Alert>}
      <fieldset className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 sm:p-6">
        <legend className="sr-only">Voyageur</legend>
        <div className="flex flex-col gap-1" aria-hidden>
          <h2 className="font-semibold text-ink">Voyageur</h2>
          <p className="text-[13px] text-ink-3">Vous, ou un collègue : nom tel qu&apos;il figure sur sa pièce d&apos;identité.</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-ink" id="title-label">
            Civilité
          </span>
          <div role="radiogroup" aria-labelledby="title-label" className="flex gap-2">
            {(["mr", "ms"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={values.title === t}
                aria-invalid={errors.title && t === "mr" ? true : undefined}
                onClick={() => set({ title: t })}
                className={cn(
                  "h-11 min-w-20 rounded-full border px-5 text-[14px] font-medium transition-colors",
                  values.title === t ? "border-accent bg-accent text-ink-inverse" : "border-line-strong/80 bg-surface text-ink hover:border-ink-3/60",
                  errors.title && "border-danger",
                )}
              >
                {t === "mr" ? "M." : "Mme"}
              </button>
            ))}
          </div>
          {errors.title && <p className="text-[13px] font-medium text-danger">{errors.title}</p>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Prénom" error={errors.givenName}>
            <Input value={values.givenName} onChange={(e) => set({ givenName: e.target.value })} maxLength={20} autoComplete="off" />
          </Field>
          <Field label="Nom" error={errors.familyName}>
            <Input value={values.familyName} onChange={(e) => set({ familyName: e.target.value })} maxLength={20} autoComplete="off" />
          </Field>
        </div>
        <Field label="Date de naissance" error={errors.bornOn} className="sm:max-w-[calc(50%-0.5rem)]">
          <Input type="date" value={values.bornOn} max={today} onChange={(e) => set({ bornOn: e.target.value })} className="tabular" />
        </Field>
      </fieldset>

      <fieldset className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 sm:p-6">
        <legend className="sr-only">Motif</legend>
        <h2 className="font-semibold text-ink" aria-hidden>
          Motif du déplacement
        </h2>
        <Field label="Pourquoi ce voyage ?" error={errors.justification} hint={`${values.justification.trim().length}/500 · lu par ${managerHint}`}>
          <Textarea
            value={values.justification}
            onChange={(e) => set({ justification: e.target.value })}
            rows={4}
            maxLength={500}
            placeholder="Ex. : atelier de lancement chez le client Nordlys, du lundi au mercredi"
          />
        </Field>
      </fieldset>

      <p className="flex items-start gap-2 text-[13px] text-ink-3">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Rien n&apos;est réservé ni débité à ce stade. Le manager approuve au prix revérifié auprès de la compagnie ; s&apos;il a changé, la demande vous
        revient pour accord.
      </p>

      <Button type="submit" size="lg" loading={pending} className="self-stretch sm:self-end">
        {!pending && <Send aria-hidden />}
        Envoyer pour approbation
      </Button>
    </form>
  );
}
