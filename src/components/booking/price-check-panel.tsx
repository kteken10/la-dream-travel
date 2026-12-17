"use client";

import { ArrowRight, CircleCheck, Lock, RefreshCw, ShieldCheck, TrendingDown, TrendingUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { acceptPriceAction, cancelBookingAction, payAction } from "@/app/(site)/reservation/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/surfaces";
import type { PriceCheck } from "@/modules/booking";
import { formatMoney } from "@/shared/money";

type Props = {
  reference: string;
  check: PriceCheck;
  /** Montant actuellement retenu pour la réservation (après une éventuelle baisse). */
  totalCents: number;
  gatewayLabel: string;
  paymentCancelled: boolean;
  previousFailure: string | null;
};

type Busy = "accept" | "search" | "abandon" | "pay" | "retry" | null;

/**
 * Résultat de la vérification du prix et décision du client (cas imposé : 430 € → 495 €).
 * Une hausse ouvre une fenêtre avec trois issues explicites ; le paiement n'est proposé
 * qu'une fois le prix confirmé, et toujours pour le montant affiché sur le bouton.
 */
export function PriceCheckPanel({ reference, check: initial, totalCents, gatewayLabel, paymentCancelled, previousFailure }: Props) {
  const router = useRouter();
  const [check, setCheck] = useState(initial);
  // Montant du bouton « Payer » : celui que le serveur vient de calculer (voir showCheck).
  const amount = totalCents;
  const [dialogOpen, setDialogOpen] = useState(initial.status === "increased");
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();

  const run = (kind: Busy, fn: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    start(async () => {
      try {
        await fn();
      } finally {
        setBusy(null);
      }
    });
  };

  /*
   * Règle d'affichage : le montant du bouton « Payer » et celui du récapitulatif changent dans le même rendu.
   * Ils viennent donc tous deux du serveur (page recalculée, ce panneau remonté par sa clé) ; aucun montant
   * n'est mis à jour localement après un `await`, car une telle mise à jour s'afficherait un rendu avant
   * le récapitulatif. Seule exception : une hausse s'affiche dans la fenêtre de décision, sans rien changer
   * au montant à payer tant qu'elle n'est pas acceptée.
   */
  const showCheck = (next: PriceCheck) => {
    if (next.status === "increased") {
      setCheck(next);
      setDialogOpen(true);
    } else {
      router.refresh();
    }
  };

  // L'action appelle refresh() : la page revient recalculée dans la même réponse, récapitulatif compris.
  const accept = (seen: number) =>
    run("accept", async () => {
      const r = await acceptPriceAction(reference, seen);
      if (!r.ok) setError(r.error.message);
    });

  const leave = (then: "search" | "home") =>
    run(then === "search" ? "search" : "abandon", async () => {
      const r = await cancelBookingAction(reference, then);
      if (r && !r.ok) setError(r.error.message);
    });

  const pay = () =>
    run("pay", async () => {
      const r = await payAction(reference, amount);
      if (!r) return; // redirection vers la page de paiement
      if (!r.ok) return setError(r.error.message);
      showCheck(r.data.priceCheck);
    });

  const otherFlights = (
    <Button variant="secondary" onClick={() => leave("search")} loading={busy === "search"} disabled={busy !== null && busy !== "search"}>
      Voir d&apos;autres vols
    </Button>
  );
  const abandon = (className?: string) => (
    <Button
      variant="ghost"
      className={className}
      onClick={() => leave("home")}
      loading={busy === "abandon"}
      disabled={busy !== null && busy !== "abandon"}
    >
      Abandonner la réservation
    </Button>
  );

  return (
    <div className="flex flex-col gap-4">
      {paymentCancelled && check.status !== "increased" && (
        <Alert tone="info" title="Paiement interrompu">
          Vous êtes revenu sans payer : aucun montant n&apos;a été débité. Vous pouvez reprendre le paiement.
        </Alert>
      )}
      {previousFailure && (
        <Alert tone="danger" title="Le paiement précédent a été refusé">
          {previousFailure}. Vous pouvez réessayer avec une autre carte.
        </Alert>
      )}
      {error && <Alert tone="danger">{error}</Alert>}

      {check.status === "unchanged" && (
        <Alert tone="success" title="Tarif confirmé par la compagnie">
          Nous venons de vérifier ce vol : il est disponible au prix de {formatMoney(check.totalCents)}.
        </Alert>
      )}
      {check.status === "decreased" && (
        <Alert tone="success" title="Bonne nouvelle : le prix a baissé">
          La compagnie propose désormais ce vol à {formatMoney(check.toCents)} au lieu de {formatMoney(check.fromCents)}. Le nouveau prix
          est appliqué.
        </Alert>
      )}
      {check.status === "increased" && !dialogOpen && (
        <Alert
          tone="warning"
          title={`Le prix est passé de ${formatMoney(check.fromCents)} à ${formatMoney(check.toCents)}`}
          action={
            <Button size="sm" variant="secondary" onClick={() => setDialogOpen(true)}>
              Choisir
            </Button>
          }
        >
          Rien ne sera débité tant que vous n&apos;aurez pas accepté le nouveau prix.
        </Alert>
      )}
      {check.status === "unavailable" && (
        <Alert tone="danger" title="Ce vol n'est plus disponible">
          {check.message} Vos voyageurs et vos coordonnées sont conservés : ils seront repris si vous choisissez un autre vol.
          <div className="mt-3 flex flex-wrap gap-2">
            {otherFlights}
            {abandon()}
          </div>
        </Alert>
      )}
      {check.status === "expired" && (
        <Alert tone="warning" title="Cette offre a expiré">
          Les tarifs des compagnies ne sont garantis que pour une durée limitée. Relancez la recherche : vos voyageurs seront repris.
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => leave("search")} loading={busy === "search"}>
              Relancer la recherche
            </Button>
          </div>
        </Alert>
      )}
      {check.status === "error" && (
        <Alert
          tone="danger"
          title="Impossible de vérifier le prix"
          action={
            <Button size="sm" variant="secondary" loading={busy === "retry"} onClick={() => run("retry", async () => router.refresh())}>
              {busy !== "retry" && <RefreshCw aria-hidden />}
              Réessayer
            </Button>
          }
        >
          {check.message} Par sécurité, le paiement n&apos;est proposé qu&apos;après une vérification réussie.
        </Alert>
      )}

      {(check.status === "unchanged" || check.status === "decreased") && (
        <div className="flex flex-col gap-6 rounded-xl border border-line bg-surface p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="flex flex-col gap-2">
            <p className="text-[10.5px] font-medium tracking-[0.16em] text-ink-3 uppercase">Montant à payer</p>
            <p className="tabular font-display text-[44px] leading-none text-ink">{formatMoney(amount)}</p>
            <p className="flex items-start gap-1.5 text-[13px] leading-snug text-ink-3">
              <ShieldCheck className="mt-px size-3.5 shrink-0 text-sky-ink" aria-hidden />
              <span>{gatewayLabel}. Vous serez débité de ce montant, ni plus ni moins.</span>
            </p>
          </div>
          <Button
            size="lg"
            onClick={pay}
            loading={busy === "pay"}
            disabled={busy !== null && busy !== "pay"}
            className="w-full shrink-0 sm:w-auto sm:min-w-56"
          >
            {busy !== "pay" && <Lock aria-hidden />}
            Payer {formatMoney(amount)}
          </Button>
        </div>
      )}

      {check.status === "increased" && (
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent
            hideClose
            className="sm:max-w-2xl"
            title="Le prix de ce vol a changé"
            description="La compagnie a modifié son tarif depuis votre recherche. Rien n'a été débité."
            onInteractOutside={(e) => e.preventDefault()}
            footer={
              <>
                {abandon("sm:mr-auto")}
                {otherFlights}
                <Button onClick={() => accept(check.toCents)} loading={busy === "accept"} disabled={busy !== null && busy !== "accept"}>
                  {busy !== "accept" && <CircleCheck aria-hidden />}
                  Accepter {formatMoney(check.toCents)}
                </Button>
              </>
            }
          >
            <PriceDelta fromCents={check.fromCents} toCents={check.toCents} />
            <ul className="mt-4 flex flex-col gap-2 text-sm text-ink-2">
              <li className="flex gap-2">
                <ArrowRight className="mt-0.5 size-4 shrink-0 text-sky-ink" aria-hidden />
                <span>
                  <strong className="font-semibold text-ink">Accepter</strong> : vous paierez {formatMoney(check.toCents)} ; vos voyageurs
                  sont déjà enregistrés.
                </span>
              </li>
              <li className="flex gap-2">
                <ArrowRight className="mt-0.5 size-4 shrink-0 text-sky-ink" aria-hidden />
                <span>
                  <strong className="font-semibold text-ink">Voir d&apos;autres vols</strong> : même recherche, et vos informations seront
                  reprises sur le vol choisi.
                </span>
              </li>
            </ul>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function PriceDelta({ fromCents, toCents }: { fromCents: number; toCents: number }) {
  const diff = toCents - fromCents;
  const percent = Math.round((diff / fromCents) * 100);
  const Icon = diff > 0 ? TrendingUp : TrendingDown;
  return (
    <div className="grid grid-cols-2 items-center gap-3 rounded-xl bg-subtle p-4 text-center ring-1 ring-line ring-inset sm:grid-cols-3 sm:p-5">
      <div>
        <p className="text-[11px] font-medium tracking-[0.16em] text-ink-3 uppercase">Prix affiché</p>
        <p className="tabular mt-1 font-display text-[20px] leading-tight text-ink-3 line-through decoration-ink-3/60 decoration-1 sm:text-[24px]">
          {formatMoney(fromCents)}
        </p>
      </div>
      {/* Sur téléphone, l'écart passe sous les deux prix pour leur laisser toute la largeur. */}
      <div className="order-last col-span-2 flex items-center justify-center gap-2 text-sun-ink sm:order-none sm:col-span-1 sm:flex-col sm:gap-1">
        <Icon className="size-5" aria-hidden />
        <p className="tabular text-sm font-semibold">
          {diff > 0 ? "+" : "−"}
          {formatMoney(Math.abs(diff))} ({diff > 0 ? "+" : "−"}
          {Math.abs(percent)} %)
        </p>
      </div>
      <div>
        <p className="text-[11px] font-medium tracking-[0.16em] text-ink-3 uppercase">Nouveau prix</p>
        <p className="tabular mt-1 font-display text-[26px] leading-tight text-ink sm:text-[30px]">{formatMoney(toCents)}</p>
      </div>
    </div>
  );
}
