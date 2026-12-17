"use client";

import { RotateCcw, Undo2, BadgeCheck, FilePenLine } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { acceptReviewAction, correctInvoiceAction, refundPaymentAction, retryRefundAction } from "@/app/admin/billing-actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Alert } from "@/components/ui/surfaces";
import { formatMoney } from "@/shared/money";

/** Montant en euros pour un champ de saisie : « 495,00 ». */
const euros = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

/* ------------------------------------------------------------------ Remboursement */

export function RefundDialog({
  paymentId,
  refundableCents,
  invoiced,
  providerLabel,
  triggerLabel = "Rembourser",
}: {
  paymentId: string;
  refundableCents: number;
  /** La réservation a-t-elle une facture en vigueur ? Annonce l'avoir qui suivra. */
  invoiced: boolean;
  providerLabel: string;
  triggerLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(euros(refundableCents));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    start(async () => {
      setError(null);
      const r = await refundPaymentAction({ paymentId, amount, reason });
      if (!r.ok) return setError(r.error.message);
      setOpen(false);
      setReason("");
      if (r.data.status === "succeeded") {
        toast.success(`Remboursement confirmé par le prestataire${r.data.creditNote ? ` · avoir ${r.data.creditNote} émis` : ""}`);
      } else if (r.data.status === "pending") {
        toast.info("Remboursement en cours chez le prestataire : sa notification le confirmera.");
      } else {
        toast.error(r.data.failureReason ?? "Remboursement refusé par le prestataire.");
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => (setOpen(o), o && (setAmount(euros(refundableCents)), setError(null)))}>
      <DialogTrigger asChild>
        <Button type="button" variant="secondary" size="sm">
          <Undo2 aria-hidden />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Rembourser le client"
        description={`Remboursement sur le moyen de paiement d'origine, via ${providerLabel}. ${formatMoney(refundableCents)} remboursables au plus.`}
        footer={
          <>
            <DialogClose asChild>
              <Button type="button" variant="ghost">Annuler</Button>
            </DialogClose>
            <Button type="submit" form={`refund-${paymentId}`} loading={pending}>
              Rembourser {amount ? `${amount} €` : ""}
            </Button>
          </>
        }
      >
        <form id={`refund-${paymentId}`} onSubmit={submit} className="flex flex-col gap-5">
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Montant à rembourser" hint="En euros, deux décimales au plus.">
            <Input inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} required className="tabular" />
          </Field>
          <Field label="Motif" hint="Figure dans l'historique et, le cas échéant, sur l'avoir.">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={300} required placeholder="Vol annulé par la compagnie, double paiement…" />
          </Field>
          <p className="text-[13px] leading-relaxed text-ink-3">
            {invoiced
              ? "Si la part facturée n'est plus couverte par l'encaissé, un avoir du montant correspondant est émis automatiquement, lié à la facture et à ce remboursement."
              : "Aucune facture n'a été émise sur cette réservation : le remboursement ne crée aucun document comptable."}
          </p>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RetryRefundButton({ refundId }: { refundId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="link"
      size="sm"
      loading={pending}
      onClick={() =>
        start(async () => {
          const r = await retryRefundAction(refundId);
          if (!r.ok) toast.error(r.error.message);
          else if (r.data.status === "succeeded") toast.success("Remboursement confirmé");
          else if (r.data.status === "pending") toast.info("Toujours en cours chez le prestataire");
          else toast.error(r.data.failureReason ?? "Remboursement refusé");
        })
      }
    >
      {!pending && <RotateCcw aria-hidden />}
      Relancer
    </Button>
  );
}

/* ------------------------------------------------------------------ Validation d'une réservation à vérifier */

export function AcceptReviewDialog({ bookingId, amountCents }: { bookingId: string; amountCents: number }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    start(async () => {
      setError(null);
      const r = await acceptReviewAction({ bookingId, reason });
      if (!r.ok) return setError(r.error.message);
      setOpen(false);
      toast.success(`Encaissement validé · facture ${r.data.invoiceNumber} émise`);
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm">
          <BadgeCheck aria-hidden />
          Valider l&apos;encaissement
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Valider l'encaissement"
        description={`L'encaissé net correspond aux ${formatMoney(amountCents)} attendus. La réservation passe « Payée », la facture est émise et le billet est demandé au fournisseur.`}
        footer={
          <>
            <DialogClose asChild>
              <Button type="button" variant="ghost">Annuler</Button>
            </DialogClose>
            <Button type="submit" form={`accept-${bookingId}`} loading={pending}>
              Valider et facturer
            </Button>
          </>
        }
      >
        <form id={`accept-${bookingId}`} onSubmit={submit} className="flex flex-col gap-5">
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Motif de la décision" hint="Inscrit dans l'historique, avec votre nom.">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={300} required placeholder="Client joint par téléphone, vol toujours disponible au même tarif" />
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ Correction de facturation */

export function CorrectInvoiceDialog({ invoiceId, displayNumber, name, email }: { invoiceId: string; displayNumber: string; name: string; email: string }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name, email, reason: "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    start(async () => {
      setError(null);
      const r = await correctInvoiceAction({ invoiceId, ...form });
      if (!r.ok) return setError(r.error.message);
      setOpen(false);
      toast.success(`Avoir total émis · facture ${r.data.replacementNumber} émise en remplacement`);
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="secondary" size="sm">
          <FilePenLine aria-hidden />
          Corriger la facturation
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Corriger la facturation"
        description={`${displayNumber} ne sera pas modifiée : un avoir total l'annule, puis une nouvelle facture est émise avec les bonnes coordonnées. Les trois documents restent liés.`}
        footer={
          <>
            <DialogClose asChild>
              <Button type="button" variant="ghost">Annuler</Button>
            </DialogClose>
            <Button type="submit" form={`correct-${invoiceId}`} loading={pending}>
              Émettre l&apos;avoir et la nouvelle facture
            </Button>
          </>
        }
      >
        <form id={`correct-${invoiceId}`} onSubmit={submit} className="flex flex-col gap-5">
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Facturer à">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={160} required autoComplete="off" />
          </Field>
          <Field label="Email de facturation" optional>
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="off" />
          </Field>
          <Field label="Motif de la correction" hint="Repris sur l'avoir et sur la facture de remplacement.">
            <Textarea value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} rows={2} maxLength={300} required placeholder="Raison sociale du client manquante" />
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}
