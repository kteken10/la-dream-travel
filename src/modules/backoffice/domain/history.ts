import { bookingStatusMeta, type BookingStatus, type StatusTone } from "@/modules/booking/domain/status";
import { formatMoney } from "@/shared/money";

/** Statuts d'une tentative de paiement (table payments). */
export const paymentStatusMeta: Record<string, { label: string; tone: StatusTone }> = {
  creating: { label: "En préparation", tone: "neutral" },
  open: { label: "Page de paiement ouverte", tone: "info" },
  failed: { label: "Refusé", tone: "danger" },
  processing: { label: "En cours de traitement", tone: "info" },
  succeeded: { label: "Réussi", tone: "success" },
  expired: { label: "Expiré", tone: "neutral" },
  canceled: { label: "Annulé", tone: "neutral" },
  partially_refunded: { label: "Remboursé en partie", tone: "info" },
  refunded: { label: "Remboursé", tone: "info" },
};

/** Résultat du traitement d'une notification de paiement (table payment_events). */
export const eventOutcomeMeta: Record<string, { label: string; tone: StatusTone; help: string }> = {
  processed: { label: "Traitée", tone: "success", help: "La réservation a été mise à jour." },
  orphan: { label: "Sans réservation", tone: "danger", help: "Aucune réservation ne correspond : conservée pour vérification." },
  mismatch: { label: "Montant différent", tone: "danger", help: "Le montant ou la devise ne correspond pas : réservation à vérifier." },
  stale: { label: "Arrivée trop tard", tone: "warning", help: "La réservation avait déjà avancé : la notification n'a rien changé." },
  ignored: { label: "Sans effet", tone: "neutral", help: "Type de notification enregistré sans action." },
  failed: { label: "Paiement refusé", tone: "warning", help: "Le refus de la banque a été enregistré sur la réservation." },
};

export const channelLabels: Record<"b2c" | "b2b" | "agency", string> = { b2c: "Site", b2b: "Entreprise", agency: "Agence" };

export const actorLabels: Record<string, string> = {
  user: "Utilisateur",
  guest: "Client",
  system: "Système",
  provider: "Prestataire de paiement",
};

export type AuditRow = {
  action: string;
  entityType: string;
  fromStatus: string | null;
  toStatus: string | null;
  data: Record<string, unknown>;
};

const bookingLabel = (s: string | null) => (s && s in bookingStatusMeta ? bookingStatusMeta[s as BookingStatus].label : s ?? "?");
const paymentLabel = (s: string | null) => (s ? paymentStatusMeta[s]?.label ?? s : "?");
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** « Stripe · payment_intent.succeeded » (motif posé par la base) → « Notification Stripe : paiement réussi ». */
function readableReason(reason: string | null): string | null {
  const match = reason ? /^(Stripe|Simulator) · ([a-z_.]+)$/.exec(reason) : null;
  if (!match) return reason;
  const label = eventTypeLabels[match[2]!];
  return `Notification ${match[1] === "Stripe" ? "Stripe" : "du simulateur"} : ${label ? label.toLowerCase() : match[2]}`;
}

/** Phrase lisible d'une ligne d'historique, et son éventuel motif. */
export function describeAudit(row: AuditRow): { title: string; detail: string | null } {
  const reason = readableReason(str(row.data.reason));
  switch (row.action) {
    case "booking.created":
      return { title: `Réservation créée (${bookingLabel(row.toStatus).toLowerCase()})`, detail: reason };
    case "booking.status_changed":
      return { title: `${bookingLabel(row.fromStatus)} → ${bookingLabel(row.toStatus)}`, detail: reason };
    case "payment.created":
      return { title: "Tentative de paiement ouverte", detail: reason };
    case "payment.status_changed":
      return { title: `Paiement : ${paymentLabel(row.fromStatus).toLowerCase()} → ${paymentLabel(row.toStatus).toLowerCase()}`, detail: reason };
    case "booking.price_accepted": {
      const from = num(row.data.from_cents);
      const to = num(row.data.to_cents);
      return { title: "Nouveau prix accepté par le client", detail: from !== null && to !== null ? `${formatMoney(from)} → ${formatMoney(to)}` : reason };
    }
    case "booking.price_decreased": {
      const from = num(row.data.from_cents);
      const to = num(row.data.to_cents);
      return { title: "Baisse de prix appliquée", detail: from !== null && to !== null ? `${formatMoney(from)} → ${formatMoney(to)}` : reason };
    }
    case "payment_event.duplicate": {
      const count = num(row.data.delivery_count);
      return {
        title: "Notification reçue en double, ignorée",
        detail: `${str(row.data.type) ?? "notification"}${count ? `, reçue ${count} fois` : ""} : rien n'a été rejoué`,
      };
    }
    case "payment_event.orphan":
      return { title: "Notification sans réservation correspondante", detail: str(row.data.type) };
    case "payment.link_created":
      return { title: "Lien de paiement créé", detail: reason };
    case "pricing.updated":
      return { title: "Marge commerciale modifiée", detail: reason };
    default:
      return { title: row.action, detail: reason };
  }
}

/** Types de notification Stripe (et du simulateur, qui produit les mêmes). */
export const eventTypeLabels: Record<string, string> = {
  "checkout.session.completed": "Session de paiement terminée",
  "checkout.session.expired": "Session de paiement expirée",
  "payment_intent.succeeded": "Paiement réussi",
  "payment_intent.payment_failed": "Paiement refusé",
  "payment_intent.processing": "Paiement en cours de traitement",
  "charge.refunded": "Remboursement effectué",
};

export const providerLabels: Record<string, string> = { stripe: "Stripe (mode test)", simulator: "Simulateur" };
