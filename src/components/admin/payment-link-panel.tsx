"use client";

import { Check, Copy, ExternalLink, Link2 } from "lucide-react";
import { useState, useTransition } from "react";
import { createPaymentLinkAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/surfaces";
import { formatMoney } from "@/shared/money";

type Props = {
  reference: string;
  amountCents: number;
  /** Lien d'une session encore ouverte, s'il y en a une. */
  existingUrl: string | null;
  canCreate: boolean;
  simulator: boolean;
};

/** Lien de paiement à envoyer au client : montant figé, page Stripe (ou simulateur), confirmation par notification. */
export function PaymentLinkPanel({ reference, amountCents, existingUrl, canCreate, simulator }: Props) {
  const [url, setUrl] = useState(existingUrl);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const create = () =>
    start(async () => {
      setError(null);
      const r = await createPaymentLinkAction(reference);
      if (r.ok) setUrl(r.data.url);
      else setError(r.error.message);
    });

  const copy = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
      <div className="flex items-center gap-2">
        <Link2 className="size-4 text-accent" aria-hidden />
        <h2 className="font-semibold text-ink">Lien de paiement</h2>
      </div>
      <p className="text-sm text-ink-2">
        À envoyer au client. Le montant est figé à <strong className="font-semibold text-ink">{formatMoney(amountCents)}</strong> ; la
        réservation passe « Payée » à la réception de la notification de paiement, pas au retour du client.
        {simulator && " Stripe n'étant pas configuré, le lien ouvre le simulateur de paiement."}
      </p>
      {error && <Alert tone="danger">{error}</Alert>}
      {url ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <label htmlFor={`link-${reference}`} className="sr-only">
            Lien de paiement
          </label>
          <input
            id={`link-${reference}`}
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            className="h-10 min-w-0 flex-1 truncate rounded-md border border-line bg-subtle px-3 font-mono text-[16px] text-ink-2 sm:text-[13px]"
          />
          <div className="flex gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={copy} className="h-10">
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? "Copié" : "Copier"}
            </Button>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-accent hover:bg-accent-soft"
            >
              <ExternalLink className="size-4" aria-hidden />
              Ouvrir
            </a>
          </div>
        </div>
      ) : canCreate ? (
        <Button type="button" onClick={create} loading={pending} className="self-start">
          {!pending && <Link2 aria-hidden />}
          Créer le lien de paiement
        </Button>
      ) : (
        <p className="text-sm text-ink-3">Votre rôle ne permet pas de créer un lien de paiement.</p>
      )}
    </section>
  );
}
