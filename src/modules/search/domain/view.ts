import type { Itinerary, ProviderId, ProviderStatus } from "@/modules/flights/domain/types";

/** Ce que le navigateur reçoit d'une offre : jamais les identifiants internes du fournisseur. */
export type OfferView = {
  /** Identifiant de l'offre enregistrée chez nous (flight_offers.id). */
  id: string;
  provider: ProviderId;
  isDemo: boolean;
  itinerary: Itinerary;
  providerAmountCents: number;
  marginCents: number;
  totalCents: number;
  alsoOfferedBy: ProviderId[];
  expiresAt: string;
  passengerCount: number;
};

export type SearchResult = { searchId: string; offers: OfferView[]; statuses: ProviderStatus[] };

export const providerNames: Record<ProviderId, string> = {
  duffel: "Duffel (environnement de test)",
  demo: "Fournisseur de démonstration",
};
