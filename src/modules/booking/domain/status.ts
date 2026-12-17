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

/** Libellé de chaque statut (docs/04 §4.1). Son pictogramme est choisi par l'interface (components/ui/status.tsx). */
export const bookingStatusMeta: Record<BookingStatus, { label: string }> = {
  draft: { label: "Brouillon" },
  pending_payment: { label: "En attente de paiement" },
  payment_failed: { label: "Paiement échoué" },
  paid: { label: "Payée" },
  confirmed: { label: "Confirmée" },
  needs_review: { label: "À vérifier" },
  expired: { label: "Expirée" },
  cancelled: { label: "Annulée" },
  partially_refunded: { label: "Remboursée en partie" },
  refunded: { label: "Remboursée" },
};

/** Étape du parcours invité où se trouve une réservation, selon son statut. */
export function guestStepFor(status: BookingStatus, hasPassengers: boolean): "voyageurs" | "verification" | "confirmation" {
  if (status === "draft") return hasPassengers ? "verification" : "voyageurs";
  return "confirmation";
}
