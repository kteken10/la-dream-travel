import { z } from "zod";
import { findAirport } from "@/modules/flights/domain/airports";
import type { CabinClass, SearchQuery } from "@/modules/flights/domain/types";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide");

/** Règles de la recherche, partagées par le formulaire (client) et la page de résultats (serveur). */
export const searchQuerySchema = z
  .object({
    origin: z.string().length(3, "Choisissez un aéroport de départ").transform((s) => s.toUpperCase()),
    destination: z.string().length(3, "Choisissez une destination").transform((s) => s.toUpperCase()),
    departureDate: isoDate,
    returnDate: isoDate.optional(),
    adults: z.coerce.number().int().min(1, "Au moins un adulte").max(9),
    children: z.coerce.number().int().min(0).max(8),
    infants: z.coerce.number().int().min(0).max(4),
    cabin: z.enum(["economy", "premium_economy", "business", "first"]),
  })
  .superRefine((q, ctx) => {
    if (!findAirport(q.origin)) ctx.addIssue({ code: "custom", path: ["origin"], message: "Aéroport de départ inconnu" });
    if (!findAirport(q.destination)) ctx.addIssue({ code: "custom", path: ["destination"], message: "Destination inconnue" });
    const sameCity = findAirport(q.origin)?.city === findAirport(q.destination)?.city;
    if (q.origin === q.destination || sameCity) {
      ctx.addIssue({ code: "custom", path: ["destination"], message: "La destination doit différer du départ" });
    }
    if (q.adults + q.children + q.infants > 9) {
      ctx.addIssue({ code: "custom", path: ["adults"], message: "9 voyageurs au maximum" });
    }
    if (q.infants > q.adults) {
      ctx.addIssue({ code: "custom", path: ["infants"], message: "Un bébé voyage sur les genoux d'un adulte : pas plus de bébés que d'adultes" });
    }
    const today = new Date().toISOString().slice(0, 10);
    if (q.departureDate < today) ctx.addIssue({ code: "custom", path: ["departureDate"], message: "La date de départ est passée" });
    if (q.returnDate && q.returnDate < q.departureDate) {
      ctx.addIssue({ code: "custom", path: ["returnDate"], message: "Le retour doit suivre l'aller" });
    }
  });

export type SearchForm = z.input<typeof searchQuerySchema>;

export function toSearchQuery(parsed: z.output<typeof searchQuerySchema>): SearchQuery {
  return {
    origin: parsed.origin,
    destination: parsed.destination,
    departureDate: parsed.departureDate,
    returnDate: parsed.returnDate,
    passengers: { adults: parsed.adults, children: parsed.children, infants: parsed.infants },
    cabin: parsed.cabin as CabinClass,
  };
}

/** Paramètres d'URL courts et lisibles : /vols?de=PAR&a=LIS&aller=2027-01-15&ret=…&adt=1&enf=0&bb=0&cabine=economy */
export function searchQueryToParams(q: SearchQuery): URLSearchParams {
  const p = new URLSearchParams({
    de: q.origin,
    a: q.destination,
    aller: q.departureDate,
    adt: String(q.passengers.adults),
    enf: String(q.passengers.children),
    bb: String(q.passengers.infants),
    cabine: q.cabin,
  });
  if (q.returnDate) p.set("ret", q.returnDate);
  return p;
}

export function parseSearchParams(params: Record<string, string | string[] | undefined>) {
  const get = (k: string) => (Array.isArray(params[k]) ? params[k]![0] : params[k]) || undefined;
  return searchQuerySchema.safeParse({
    origin: get("de") ?? "",
    destination: get("a") ?? "",
    departureDate: get("aller") ?? "",
    returnDate: get("ret"),
    adults: get("adt") ?? "1",
    children: get("enf") ?? "0",
    infants: get("bb") ?? "0",
    cabin: get("cabine") ?? "economy",
  });
}
