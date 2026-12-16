import { z } from "zod";
import type { PassengerType } from "@/modules/flights/domain/types";

/**
 * Règles de saisie des voyageurs (R-RES-3), partagées par le formulaire et le serveur.
 * Les compagnies n'acceptent que des noms en caractères latins, de 1 à 20 caractères.
 */
const LETTERS = "A-Za-zÀ-ÖØ-öø-ÿ";
export const NAME_PATTERN = new RegExp(`^[${LETTERS}]+(?:[ '\\-][${LETTERS}]+)*$`);

const name = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} requis`)
    .max(20, "20 caractères au maximum")
    .regex(NAME_PATTERN, "Lettres, espaces, apostrophes et tirets uniquement");

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date de naissance requise");

export const titles = { mr: "M.", ms: "Mme", mrs: "Mme" } as const;
export type Title = keyof typeof titles;

export const passengerSchema = z.object({
  type: z.enum(["adult", "child", "infant"]),
  title: z.enum(["mr", "ms"], { error: "Civilité requise" }),
  givenName: name("Prénom"),
  familyName: name("Nom"),
  bornOn: isoDate,
});
export type PassengerInput = z.infer<typeof passengerSchema>;

export const passengerTypeLabels: Record<PassengerType, string> = {
  adult: "Adulte",
  child: "Enfant (2 à 11 ans)",
  infant: "Bébé (moins de 2 ans)",
};

/** Âge en années révolues à une date donnée (dates calendaires AAAA-MM-JJ). */
export function ageOn(bornOn: string, date: string): number {
  const [by, bm, bd] = bornOn.split("-").map(Number) as [number, number, number];
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

/** Âge cohérent avec le type de voyageur : adulte ≥ 12 ans, enfant 2–11 ans au départ, bébé < 2 ans pendant tout le voyage. */
export function ageError(type: PassengerType, bornOn: string, departureDate: string, lastFlightDate: string): string | null {
  if (bornOn > departureDate) return "La date de naissance doit précéder le voyage";
  const age = ageOn(bornOn, departureDate);
  if (age > 120) return "Date de naissance invalide";
  if (type === "adult" && age < 12) return "Un adulte a au moins 12 ans le jour du départ";
  if (type === "child" && (age < 2 || age > 11)) return "Un enfant a de 2 à 11 ans le jour du départ";
  if (type === "infant" && ageOn(bornOn, lastFlightDate) >= 2) return "Un bébé a moins de 2 ans pendant tout le voyage";
  return null;
}

/** « 06 12 34 56 78 » → « +33612345678 » ; « 0044 20… » → « +4420… ». Format E.164 exigé par les compagnies. */
export function normalizePhone(raw: string): string {
  let s = raw.replace(/[\s().\-]/g, "");
  if (s.startsWith("00")) s = `+${s.slice(2)}`;
  if (/^0[1-9]\d{8}$/.test(s)) s = `+33${s.slice(1)}`;
  return s;
}

export const contactSchema = z.object({
  email: z.email("Adresse email invalide").max(254).transform((v) => v.toLowerCase()),
  phone: z
    .string()
    .transform(normalizePhone)
    .refine((v) => /^\+[1-9]\d{6,14}$/.test(v), "Numéro au format international, par exemple +33 6 12 34 56 78"),
});
export type ContactInput = z.input<typeof contactSchema>;

export type TravellersInput = { passengers: PassengerInput[]; contact: ContactInput };

/** Schéma complet pour une offre donnée : types et nombre de voyageurs imposés par l'offre. */
export function travellersSchema(types: PassengerType[], departureDate: string, lastFlightDate: string) {
  return z
    .object({ passengers: z.array(passengerSchema), contact: contactSchema })
    .superRefine((v, ctx) => {
      if (v.passengers.length !== types.length) {
        ctx.addIssue({ code: "custom", path: ["passengers"], message: "Nombre de voyageurs différent de l'offre" });
        return;
      }
      v.passengers.forEach((p, i) => {
        if (p.type !== types[i]) {
          ctx.addIssue({ code: "custom", path: ["passengers", i, "type"], message: "Type de voyageur différent de l'offre" });
          return;
        }
        const error = ageError(p.type, p.bornOn, departureDate, lastFlightDate);
        if (error) ctx.addIssue({ code: "custom", path: ["passengers", i, "bornOn"], message: error });
      });
      const adults = v.passengers.filter((p) => p.type === "adult").length;
      const infants = v.passengers.filter((p) => p.type === "infant").length;
      if (infants > adults) ctx.addIssue({ code: "custom", path: ["passengers"], message: "Pas plus de bébés que d'adultes" });
    });
}

/** Clé de champ stable pour afficher une erreur sous le bon champ : « passengers.1.bornOn ». */
export const fieldKey = (path: PropertyKey[]) => path.map(String).join(".");

export const genderOf = (title: Title): "m" | "f" => (title === "mr" ? "m" : "f");
