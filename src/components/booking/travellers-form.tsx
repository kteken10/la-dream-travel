"use client";

import { ArrowRight, Info } from "lucide-react";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { saveTravellersAction } from "@/app/(site)/reservation/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Alert } from "@/components/ui/surfaces";
import type { PassengerType } from "@/modules/flights/domain/types";
import {
  fieldKey,
  passengerTypeLabels,
  travellersSchema,
  type ContactInput,
  type PassengerInput,
} from "@/modules/booking/domain/travellers";
import { cn } from "@/lib/cn";

type DraftPassenger = { type: PassengerType; title: "mr" | "ms" | ""; givenName: string; familyName: string; bornOn: string };

type Props = {
  reference: string;
  passengerTypes: PassengerType[];
  departureDate: string;
  lastFlightDate: string;
  today: string;
  initialPassengers: { title: string; givenName: string; familyName: string; bornOn: string }[];
  initialContact: ContactInput;
  /** Les informations viennent d'une réservation abandonnée juste avant. */
  reused: boolean;
};

export function TravellersForm({
  reference,
  passengerTypes,
  departureDate,
  lastFlightDate,
  today,
  initialPassengers,
  initialContact,
  reused,
}: Props) {
  const [pending, start] = useTransition();
  const [passengers, setPassengers] = useState<DraftPassenger[]>(() =>
    passengerTypes.map((type, i) => {
      const p = initialPassengers[i];
      return {
        type,
        title: p ? (p.title === "mr" ? "mr" : "ms") : "",
        givenName: p?.givenName ?? "",
        familyName: p?.familyName ?? "",
        bornOn: p?.bornOn ?? "",
      };
    }),
  );
  const [contact, setContact] = useState<ContactInput>(initialContact);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // Après une validation en échec, le premier champ fautif reçoit le focus (clavier et lecteur d'écran).
  useEffect(() => {
    if (Object.keys(errors).length) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  const update = (i: number, patch: Partial<DraftPassenger>) =>
    setPassengers((list) => list.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const input = { passengers: passengers as PassengerInput[], contact };
    const parsed = travellersSchema(passengerTypes, departureDate, lastFlightDate).safeParse(input);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[fieldKey(issue.path)] ??= issue.message;
      setErrors(next);
      if (next.passengers) setFormError(next.passengers);
      return;
    }
    setErrors({});
    start(async () => {
      const result = await saveTravellersAction(reference, input);
      if (!result) return;
      if (!result.ok) setFormError(result.error.message);
      else if (Object.keys(result.data.fieldErrors).length) setErrors(result.data.fieldErrors);
    });
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {reused && (
        <Alert tone="info" title="Vos informations ont été conservées">
          Nous avons repris les voyageurs et les coordonnées saisis pour votre réservation précédente. Vérifiez-les avant de continuer.
        </Alert>
      )}
      {formError && <Alert tone="danger">{formError}</Alert>}

      {passengers.map((p, i) => {
        const err = (field: string) => errors[`passengers.${i}.${field}`];
        return (
          <fieldset key={i} className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 sm:p-6">
            <legend className="sr-only">
              Voyageur {i + 1}, {passengerTypeLabels[p.type]}
            </legend>
            <div className="flex items-baseline justify-between gap-3" aria-hidden>
              <h2 className="font-semibold text-ink">Voyageur {i + 1}</h2>
              <span className="text-sm text-ink-3">{passengerTypeLabels[p.type]}</span>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-ink" id={`title-${i}`}>
                Civilité
              </span>
              <div role="radiogroup" aria-labelledby={`title-${i}`} className="flex gap-2">
                {(["mr", "ms"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={p.title === t}
                    aria-invalid={err("title") && t === "mr" ? true : undefined}
                    onClick={() => update(i, { title: t })}
                    className={cn(
                      "h-11 min-w-20 rounded-full border px-5 text-[14px] font-medium transition-colors",
                      p.title === t
                        ? "border-accent bg-accent text-ink-inverse"
                        : "border-line-strong/80 bg-surface text-ink hover:border-ink-3/60",
                      err("title") && "border-danger",
                    )}
                  >
                    {t === "mr" ? "M." : "Mme"}
                  </button>
                ))}
              </div>
              {err("title") && <p className="text-[13px] font-medium text-danger">{err("title")}</p>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Prénom" error={err("givenName")}>
                <Input
                  value={p.givenName}
                  onChange={(e) => update(i, { givenName: e.target.value })}
                  autoComplete={i === 0 ? "given-name" : "off"}
                  maxLength={20}
                />
              </Field>
              <Field label="Nom" error={err("familyName")}>
                <Input
                  value={p.familyName}
                  onChange={(e) => update(i, { familyName: e.target.value })}
                  autoComplete={i === 0 ? "family-name" : "off"}
                  maxLength={20}
                />
              </Field>
            </div>
            <Field label="Date de naissance" error={err("bornOn")} className="sm:max-w-[calc(50%-0.5rem)]">
              <Input type="date" value={p.bornOn} max={today} onChange={(e) => update(i, { bornOn: e.target.value })} className="tabular" />
            </Field>
          </fieldset>
        );
      })}

      <fieldset className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 sm:p-6">
        <legend className="sr-only">Coordonnées</legend>
        <h2 className="font-semibold text-ink" aria-hidden>
          Coordonnées
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email" error={errors["contact.email"]} hint="Pour retrouver votre réservation">
            <Input
              type="email"
              value={contact.email}
              onChange={(e) => setContact({ ...contact, email: e.target.value })}
              autoComplete="email"
              inputMode="email"
            />
          </Field>
          <Field label="Téléphone" error={errors["contact.phone"]} hint="Exigé par la compagnie en cas de changement d'horaire">
            <Input
              type="tel"
              value={contact.phone}
              onChange={(e) => setContact({ ...contact, phone: e.target.value })}
              autoComplete="tel"
              inputMode="tel"
              placeholder="+33 6 12 34 56 78"
            />
          </Field>
        </div>
      </fieldset>

      <p className="flex items-start gap-2 text-[13px] text-ink-3">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Prénoms et noms tels qu&apos;ils figurent sur la pièce d&apos;identité utilisée pour le voyage. Vos informations sont enregistrées à
        chaque étape : vous pouvez revenir en arrière sans les perdre.
      </p>

      <Button type="submit" size="lg" loading={pending} className="self-stretch sm:self-end">
        Continuer vers la vérification
        {!pending && <ArrowRight aria-hidden />}
      </Button>
    </form>
  );
}
