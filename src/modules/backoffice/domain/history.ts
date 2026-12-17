import { bookingStatusMeta, type BookingStatus } from "@/modules/booking/domain/status";
import { requestStatusLabels, type TravelRequestStatus } from "@/modules/b2b/domain/requests";
import { formatMoney } from "@/shared/money";

/** Statuts d'une tentative de paiement (table payments). */
export const paymentStatusMeta: Record<string, { label: string }> = {
  creating: { label: "En préparation" },
  open: { label: "Page de paiement ouverte" },
  failed: { label: "Refusé" },
  processing: { label: "En cours de traitement" },
  succeeded: { label: "Réussi" },
  expired: { label: "Expiré" },
  canceled: { label: "Annulé" },
  partially_refunded: { label: "Remboursé en partie" },
  refunded: { label: "Remboursé" },
};

/** Résultat du traitement d'une notification de paiement (table payment_events). */
export const eventOutcomeMeta: Record<string, { label: string; help: string }> = {
  processed: { label: "Traitée", help: "La réservation a été mise à jour." },
  orphan: { label: "Sans réservation", help: "Aucune réservation ne correspond : conservée pour vérification." },
  mismatch: { label: "Montant différent", help: "Le montant ou la devise ne correspond pas : réservation à vérifier." },
  stale: { label: "Arrivée trop tard", help: "La réservation avait déjà avancé : la notification n'a rien changé." },
  ignored: { label: "Sans effet", help: "Type de notification enregistré sans action." },
  failed: { label: "Paiement refusé", help: "Le refus de la banque a été enregistré sur la réservation." },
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

const requestLabel = (s: string | null) => (s && s in requestStatusLabels ? requestStatusLabels[s as TravelRequestStatus] : s ?? "?");
const orgRoleLabels: Record<string, string> = { org_admin: "Administrateur", manager: "Manager", collaborator: "Collaborateur" };

/** « Manager, plafond 1 500,00 € » ; « Collaborateur, désactivé ». */
function describeMembership(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const m = value as { role?: unknown; limit_cents?: unknown; active?: unknown };
  const role = typeof m.role === "string" ? orgRoleLabels[m.role] ?? m.role : null;
  if (!role) return null;
  const limit = num(m.limit_cents);
  const parts = [role];
  if (m.role !== "collaborator") parts.push(limit !== null ? `plafond ${formatMoney(limit)}` : "sans plafond");
  if (m.active === false) parts.push("désactivé");
  return parts.join(", ");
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
    case "invoice.issued": {
      const replaces = str(row.data.replaces);
      return {
        title: `Facture ${str(row.data.number) ?? ""} émise`.replace("  ", " "),
        detail: [num(row.data.total_cents) !== null ? formatMoney(num(row.data.total_cents)!) : null, replaces ? `remplace ${replaces}` : null, str(row.data.reason)]
          .filter(Boolean)
          .join(" · ") || null,
      };
    }
    case "credit_note.issued":
      return {
        title: `Avoir ${str(row.data.number) ?? ""} émis${str(row.data.corrects) ? ` sur ${str(row.data.corrects)}` : ""}`,
        detail: [num(row.data.total_cents) !== null ? formatMoney(num(row.data.total_cents)!) : null, str(row.data.reason)].filter(Boolean).join(" · ") || null,
      };
    case "invoice.chain_verified": {
      const chains = Array.isArray(row.data.chains) ? (row.data.chains as { series?: string; year?: number; documents?: number; valid?: boolean }[]) : [];
      return {
        title: chains.every((c) => c.valid) ? "Intégrité des factures vérifiée" : "Anomalie détectée dans les factures",
        detail: chains.map((c) => `${c.series}-${c.year} : ${c.documents} document${c.documents === 1 ? "" : "s"}${c.valid ? "" : " (chaîne rompue)"}`).join(" · ") || null,
      };
    }
    case "refund.created":
      return { title: "Remboursement demandé", detail: reason };
    case "refund.status_changed":
      return {
        title: row.toStatus === "succeeded" ? "Remboursement confirmé par le prestataire" : row.toStatus === "failed" ? "Remboursement refusé" : "Remboursement mis à jour",
        detail: reason,
      };
    case "travel_request.created":
      return { title: "Demande envoyée pour approbation", detail: null };
    case "travel_request.status_changed":
      return { title: `Demande : ${requestLabel(row.fromStatus).toLowerCase()} → ${requestLabel(row.toStatus).toLowerCase()}`, detail: reason };
    case "membership.updated": {
      const from = describeMembership(row.data.from);
      const to = describeMembership(row.data.to);
      return { title: "Accès d'un membre modifié", detail: from && to ? `${from} → ${to}` : reason };
    }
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
  "refund.updated": "Remboursement mis à jour",
  "refund.failed": "Remboursement refusé",
};

export const providerLabels: Record<string, string> = { stripe: "Stripe (mode test)", simulator: "Simulateur" };
