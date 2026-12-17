"use client";

import { Check, CreditCard, X } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { acceptPriceAction, cancelRequestAction, decideRequestAction, payRequestAction } from "@/app/entreprise/actions";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { Alert } from "@/components/ui/surfaces";
import { formatMoney } from "@/shared/money";

/** Décision d'un encadrant : le prix est revérifié auprès de la compagnie au moment d'approuver. */
export function DecisionPanel({ reference, totalCents, limitCents }: { reference: string; totalCents: number; limitCents: number | null }) {
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"approve" | "reject" | null>(null);
  const [, start] = useTransition();
  const overLimit = limitCents !== null && totalCents > limitCents;

  const decide = (approve: boolean) =>
    start(async () => {
      setError(null);
      setPending(approve ? "approve" : "reject");
      const r = await decideRequestAction(reference, approve, comment);
      setPending(null);
      if (!r.ok) return setError(r.error.message);
      setComment("");
      const messages: Record<string, string> = {
        approved: "Demande approuvée au prix revérifié",
        rejected: "Demande refusée : le demandeur voit votre motif",
        price_changed: "Le prix a changé chez la compagnie : la demande revient au demandeur pour accord",
        expired: "L'offre n'existe plus chez la compagnie : la demande a expiré",
      };
      (r.data.status === "approved" || r.data.status === "rejected" ? toast.success : toast.warning)(messages[r.data.status] ?? "Décision enregistrée");
    });

  return (
    <section aria-labelledby="decision-title" className="flex flex-col gap-4 rounded-xl bg-surface p-5 shadow-raised ring-1 ring-line">
      <div className="flex flex-col gap-1">
        <h2 id="decision-title" className="font-semibold text-ink">
          Votre décision
        </h2>
        <p className="text-[13px] leading-relaxed text-ink-3">
          En approuvant, le prix est revérifié auprès de la compagnie. S&apos;il a changé, la demande revient au demandeur avant toute réservation.
        </p>
      </div>
      {overLimit && (
        <Alert tone="warning">
          {formatMoney(totalCents)} dépasse votre plafond de {formatMoney(limitCents!)} : l&apos;administrateur de l&apos;entreprise doit approuver.
        </Alert>
      )}
      {error && <Alert tone="danger">{error}</Alert>}
      <Field label="Commentaire" hint="Obligatoire pour un refus ; visible par le demandeur et dans l'historique." optional>
        <Textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={500} placeholder="Ex. : OK, pensez à prendre le train pour l'aéroport" />
      </Field>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" onClick={() => decide(true)} loading={pending === "approve"} disabled={pending !== null || overLimit} className="sm:flex-1">
          {pending !== "approve" && <Check aria-hidden />}
          Approuver
        </Button>
        <Button type="button" variant="secondary" onClick={() => decide(false)} loading={pending === "reject"} disabled={pending !== null} className="sm:flex-1">
          {pending !== "reject" && <X aria-hidden />}
          Refuser
        </Button>
      </div>
    </section>
  );
}

function useRun() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: { message: string } } | void>, success?: string) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r && !r.ok) setError(r.error?.message ?? "Action impossible");
      else if (success) toast.success(success);
    });
  return { pending, error, run };
}

/** Actions de l'auteur : accepter le nouveau prix, ou annuler sa demande. */
export function AuthorActions({ reference, canAccept, canCancel, newTotalCents }: { reference: string; canAccept: boolean; canCancel: boolean; newTotalCents: number }) {
  const accept = useRun();
  const cancel = useRun();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {canAccept && (
          <Button type="button" size="sm" loading={accept.pending} onClick={() => accept.run(() => acceptPriceAction(reference), "Nouveau prix accepté : la demande repart en approbation")}>
            Accepter {formatMoney(newTotalCents)}
          </Button>
        )}
        {canCancel && (
          <Button type="button" size="sm" variant="secondary" loading={cancel.pending} onClick={() => cancel.run(() => cancelRequestAction(reference), "Demande annulée")}>
            Annuler la demande
          </Button>
        )}
      </div>
      {(accept.error || cancel.error) && <Alert tone="danger">{accept.error ?? cancel.error}</Alert>}
    </div>
  );
}

/** Paiement par l'entreprise : ouvre la page de paiement (Stripe en mode test, ou simulateur). */
export function PayRequestButton({ reference, totalCents }: { reference: string; totalCents: number }) {
  const pay = useRun();
  return (
    <div className="flex flex-col gap-2">
      <Button type="button" loading={pay.pending} onClick={() => pay.run(() => payRequestAction(reference))}>
        {!pay.pending && <CreditCard aria-hidden />}
        Régler {formatMoney(totalCents)}
      </Button>
      {pay.error && <Alert tone="danger">{pay.error}</Alert>}
    </div>
  );
}
