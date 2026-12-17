"use client";

import { Checkbox, Field, Input } from "@/components/ui/field";

/**
 * États des champs pour la page du design system. Rendu côté client comme dans les vrais formulaires :
 * `Field` relie l'étiquette et les messages au champ qu'il enveloppe, ce qui suppose un enfant client.
 */
export function FieldSpecimens() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Prénom" hint="Tel qu'il figure sur la pièce d'identité">
        <Input defaultValue="Camille" />
      </Field>
      <Field label="Email" error="Adresse email invalide">
        <Input defaultValue="camille@" />
      </Field>
      <Field label="Référence" optional>
        <Input placeholder="RES-001" />
      </Field>
      <Field label="Montant">
        <Input defaultValue="450,00 €" disabled />
      </Field>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 sm:col-span-2">
        <label className="flex items-center gap-2.5 text-sm text-ink">
          <Checkbox defaultChecked />
          Azur Démo
        </label>
        <label className="flex items-center gap-2.5 text-sm text-ink">
          <Checkbox />
          Brise Démo
        </label>
        <label className="flex items-center gap-2.5 text-sm text-ink-3">
          <Checkbox disabled />
          Indisponible
        </label>
      </div>
    </div>
  );
}
