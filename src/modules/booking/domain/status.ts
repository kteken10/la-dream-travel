/** Ton visuel d'un statut ; le domaine ne dépend pas des composants d'interface. */
export type StatusTone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";

export const bookingStatuses = [
  "draft",
  "pending_payment",
  "payment_failed",
  "paid",
  "confirmed",
  "needs_review",
  "expired",
  "cancelled",
  "partially_refunded",
  "refunded",
] as const;
export type BookingStatus = (typeof bookingStatuses)[number];

/** Libellé et ton de chaque statut (docs/04 §4.1). Toujours affichés avec une icône et un mot. */
export const bookingStatusMeta: Record<BookingStatus, { label: string; tone: StatusTone }> = {
  draft: { label: "Brouillon", tone: "neutral" },
  pending_payment: { label: "En attente de paiement", tone: "warning" },
  payment_failed: { label: "Paiement échoué", tone: "danger" },
  paid: { label: "Payée", tone: "success" },
  confirmed: { label: "Confirmée", tone: "success" },
  needs_review: { label: "À vérifier", tone: "danger" },
  expired: { label: "Expirée", tone: "neutral" },
  cancelled: { label: "Annulée", tone: "neutral" },
  partially_refunded: { label: "Remboursée en partie", tone: "info" },
  refunded: { label: "Remboursée", tone: "info" },
};

/** Étape du parcours invité où se trouve une réservation, selon son statut. */
export function guestStepFor(status: BookingStatus, hasPassengers: boolean): "voyageurs" | "verification" | "confirmation" {
  if (status === "draft") return hasPassengers ? "verification" : "voyageurs";
  return "confirmation";
}
