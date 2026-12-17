"use client";

import { Search } from "lucide-react";
import { useActionState } from "react";
import { lookupBookingAction, type LookupState } from "@/app/(site)/ma-reservation/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Alert } from "@/components/ui/surfaces";

export function LookupForm({ initialReference }: { initialReference: string }) {
  const [state, action, pending] = useActionState<LookupState, FormData>(lookupBookingAction, { reference: initialReference });
  return (
    <form action={action} className="flex flex-col gap-4">
      {state.error && <Alert tone="danger">{state.error}</Alert>}
      <Field label="Référence de réservation" hint="Par exemple RES-004">
        <Input name="reference" defaultValue={state.reference} required autoComplete="off" className="tabular uppercase" placeholder="RES-…" />
      </Field>
      <Field label="Email utilisé pour la réservation">
        <Input name="email" type="email" defaultValue={state.email} required autoComplete="email" inputMode="email" />
      </Field>
      <Button type="submit" size="lg" loading={pending}>
        {!pending && <Search aria-hidden />}
        Retrouver ma réservation
      </Button>
    </form>
  );
}
