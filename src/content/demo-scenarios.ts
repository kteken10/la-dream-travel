import type { SearchQuery } from "@/modules/flights/domain/types";
import { searchQueryToParams } from "@/modules/search/domain/query";
import { addDays } from "@/shared/format";

/**
 * Scénarios que le fournisseur simulé rejoue à l'identique.
 * Chacun a une adresse stable (/demo/<slug>) : la recherche réelle est calculée à la requête,
 * pour que ses dates restent toujours dans le futur, et les résultats s'ouvrent filtrés sur la compagnie du scénario.
 */
export const demoScenarios = [
  {
    slug: "prix-modifie",
    tone: "sun" as const,
    tag: "Changement de prix",
    route: "Paris → Lisbonne",
    text: "Le vol X1 430 de 07 h 05 est affiché à 430 €. À la vérification, la compagnie le propose à 495 € : vous décidez, sans ressaisir vos informations.",
    destination: "LIS",
    airline: "X1",
  },
  {
    slug: "vol-complet",
    tone: "neutral" as const,
    tag: "Vol complet",
    route: "Paris → Rome",
    text: "Le vol X2 412 de 12 h 30 n'a plus de place au moment de la vérification. Le parcours le signale et propose les autres vols du trajet.",
    destination: "ROM",
    airline: "X2",
  },
] as const;

export type DemoScenario = (typeof demoScenarios)[number];

/** Aller-retour d'une semaine, trois semaines après `today`, pour un adulte en économique. */
export function roundTrip(destination: string, today: string, origin = "PAR"): SearchQuery {
  const departureDate = addDays(today, 21);
  return {
    origin,
    destination,
    departureDate,
    returnDate: addDays(departureDate, 7),
    passengers: { adults: 1, children: 0, infants: 0 },
    cabin: "economy",
  };
}

/** Adresse des résultats ; `airline` (code IATA) les ouvre filtrés sur cette compagnie. */
export function searchHref(q: SearchQuery, airline?: string): string {
  const params = searchQueryToParams(q);
  if (airline) params.set(AIRLINE_PARAM, airline);
  return `/vols?${params}`;
}

/** Paramètre d'URL du filtre compagnie initial, ignoré par la validation de la recherche. */
export const AIRLINE_PARAM = "cie";

/** Code compagnie lu dans l'URL, ou null s'il n'a pas la forme d'un code IATA. */
export function airlineParam(value: string | string[] | undefined): string | null {
  return typeof value === "string" && /^[A-Z0-9]{2}$/.test(value) ? value : null;
}
