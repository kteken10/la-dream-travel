import type { SearchQuery } from "@/modules/flights/domain/types";
import { searchQueryToParams } from "@/modules/search/domain/query";
import { addDays } from "@/shared/format";

/**
 * Scénarios que le fournisseur de démonstration rejoue à l'identique (vols fictifs, signalés comme tels).
 * Chacun a une adresse stable (/demo/<slug>) : la recherche réelle est calculée à la requête,
 * pour que ses dates restent toujours dans le futur.
 */
export const demoScenarios = [
  {
    slug: "prix-modifie",
    tone: "warning" as const,
    tag: "Changement de prix",
    route: "Paris → Lisbonne",
    text: "Le vol X1 430 de 07 h 05 est affiché à 430 €. À la vérification, la compagnie le propose à 495 € : vous décidez, sans ressaisir vos informations.",
    destination: "LIS",
  },
  {
    slug: "vol-complet",
    tone: "danger" as const,
    tag: "Vol complet",
    route: "Paris → Rome",
    text: "Le vol X2 412 de 12 h 30 n'a plus de place au moment de la vérification. Le parcours le signale et propose les autres vols du trajet.",
    destination: "ROM",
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

export const searchHref = (q: SearchQuery) => `/vols?${searchQueryToParams(q)}`;
