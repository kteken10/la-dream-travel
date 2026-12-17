import { z } from "zod";
import type { OrgRole } from "@/modules/access/permissions";
import { ageError, NAME_PATTERN } from "@/modules/booking/domain/travellers";

/**
 * Demandes de voyage en entreprise (docs/03-reservations-et-paiements.md) : statuts, saisie, et ce que chacun peut faire.
 * Ces règles servent l'affichage ; la base les revérifie toutes (docs/02-donnees-et-securite.md).
 */
export type TravelRequestStatus = "pending_approval" | "price_changed" | "approved" | "booked" | "rejected" | "cancelled" | "expired";

export const requestStatusLabels: Record<TravelRequestStatus, string> = {
  pending_approval: "En attente d'approbation",
  price_changed: "Prix modifié",
  approved: "Approuvée",
  booked: "Réservée",
  rejected: "Refusée",
  cancelled: "Annulée",
  expired: "Expirée",
};

const name = (label: string) =>
  z.string().trim().min(1, `${label} requis`).max(20, "20 caractères au maximum").regex(NAME_PATTERN, "Lettres, espaces, apostrophes et tirets uniquement");

const requestInputSchema = z.object({
  title: z.enum(["mr", "ms"], { error: "Civilité requise" }),
  givenName: name("Prénom"),
  familyName: name("Nom"),
  bornOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date de naissance requise"),
  justification: z.string().trim().min(3, "Expliquez en quelques mots le motif du déplacement").max(500, "500 caractères au maximum"),
});
export type RequestInput = z.input<typeof requestInputSchema>;

/** Validation complète, âge compris (adulte au départ, comme pour un billet). */
export function validateRequestInput(raw: RequestInput, departureDate: string, lastFlightDate: string) {
  const parsed = requestInputSchema.safeParse(raw);
  const errors: Record<string, string> = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message;
    return { ok: false as const, errors };
  }
  const age = ageError("adult", parsed.data.bornOn, departureDate, lastFlightDate);
  if (age) return { ok: false as const, errors: { bornOn: age } };
  return { ok: true as const, data: parsed.data };
}

export type RequestActor = { userId: string; orgRole: OrgRole | null };
export type RequestFacts = { requesterId: string; status: TravelRequestStatus; bookingStatus: string | null };

/** Ce que l'utilisateur peut faire sur une demande : l'interface n'affiche que cela. */
export function requestActions(actor: RequestActor, r: RequestFacts) {
  const supervisor = actor.orgRole === "manager" || actor.orgRole === "org_admin";
  const author = actor.userId === r.requesterId;
  return {
    decide: supervisor && !author && r.status === "pending_approval",
    acceptPrice: author && r.status === "price_changed",
    cancel: author && (r.status === "pending_approval" || r.status === "price_changed"),
    pay: supervisor && r.status === "approved" && (r.bookingStatus === null || ["pending_payment", "payment_failed"].includes(r.bookingStatus)),
  };
}

export const requestFilters = {
  to_decide: { label: "À décider", supervisorsOnly: true },
  mine: { label: "Mes demandes", supervisorsOnly: false },
  all: { label: "Toutes", supervisorsOnly: true },
} as const;
export type RequestFilter = keyof typeof requestFilters;
export const isRequestFilter = (v: unknown): v is RequestFilter => typeof v === "string" && v in requestFilters;
