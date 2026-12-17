"use client";

import { Save } from "lucide-react";
import { useActionState, useState } from "react";
import { updatePricingAction, type PricingState } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Alert } from "@/components/ui/surfaces";
import { computeMargin, formatMoney } from "@/shared/money";

const EXAMPLE_PROVIDER_CENTS = 40_000;

const toNumber = (v: string) => {
  const n = Number(v.trim().replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Réglage de la marge, avec un exemple calculé en direct par la même fonction que la recherche. */
export function PricingForm({ marginBp, fixedCents, editable }: { marginBp: number; fixedCents: number; editable: boolean }) {
  const [state, action, pending] = useActionState<PricingState, FormData>(updatePricingAction, {});
  const [percent, setPercent] = useState((marginBp / 100).toLocaleString("fr-FR"));
  const [fixed, setFixed] = useState((fixedCents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2 }));

  const p = toNumber(percent);
  const f = toNumber(fixed);
  const margin =
    p !== null && f !== null && p <= 50 && f <= 1000
      ? computeMargin(EXAMPLE_PROVIDER_CENTS, 1, { marginBp: Math.round(p * 100), marginFixedPerPaxCents: Math.round(f * 100) })
      : null;

  return (
    <form action={action} className="flex flex-col gap-5">
      {state.error && <Alert tone="danger">{state.error}</Alert>}
      {state.saved && <Alert tone="success">Marge enregistrée. Elle s&apos;applique aux prochaines recherches.</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Pourcentage du prix fournisseur" hint="Entre 0 et 50 %">
          <Input name="percent" inputMode="decimal" value={percent} onChange={(e) => setPercent(e.target.value)} disabled={!editable} />
        </Field>
        <Field label="Montant fixe par voyageur (€)" hint="Entre 0 et 1 000 €">
          <Input name="fixed" inputMode="decimal" value={fixed} onChange={(e) => setFixed(e.target.value)} disabled={!editable} />
        </Field>
      </div>
      <div className="rounded-lg bg-subtle p-4 text-sm ring-1 ring-line">
        <p className="mb-2 font-medium text-ink">Exemple : vol à {formatMoney(EXAMPLE_PROVIDER_CENTS)} chez le fournisseur, 1 voyageur</p>
        {margin === null ? (
          <p className="text-ink-3">Saisie incomplète.</p>
        ) : (
          <dl className="tabular grid grid-cols-[1fr_auto] gap-y-1 text-ink-2">
            <dt>Tarif du fournisseur</dt>
            <dd className="text-right">{formatMoney(EXAMPLE_PROVIDER_CENTS)}</dd>
            <dt>Frais de service</dt>
            <dd className="text-right">{formatMoney(margin)}</dd>
            <dt className="font-semibold text-ink">Prix affiché au client</dt>
            <dd className="text-right font-semibold text-ink">{formatMoney(EXAMPLE_PROVIDER_CENTS + margin)}</dd>
          </dl>
        )}
      </div>
      {editable ? (
        <Button type="submit" loading={pending} className="self-start">
          {!pending && <Save aria-hidden />}
          Enregistrer la marge
        </Button>
      ) : (
        <p className="text-sm text-ink-3">Seul l&apos;administrateur plateforme peut modifier la marge.</p>
      )}
    </form>
  );
}
