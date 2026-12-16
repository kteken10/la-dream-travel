import type { Cents } from "@/shared/money";

export type ProviderId = "duffel" | "demo";
export type PassengerType = "adult" | "child" | "infant";
export type CabinClass = "economy" | "premium_economy" | "business" | "first";

export const cabinLabels: Record<CabinClass, string> = {
  economy: "Économique",
  premium_economy: "Premium économique",
  business: "Affaires",
  first: "Première",
};

export type PassengerCounts = { adults: number; children: number; infants: number };

export type SearchQuery = {
  origin: string; // code IATA (aéroport ou ville)
  destination: string;
  departureDate: string; // AAAA-MM-JJ
  returnDate?: string;
  passengers: PassengerCounts;
  cabin: CabinClass;
};

export type Carrier = { iata: string; name: string; logoUrl?: string };

export type Segment = {
  marketingCarrier: Carrier;
  operatingCarrier?: Carrier;
  flightNumber: string; // « AF 1234 »
  origin: string;
  destination: string;
  departingAt: string; // heure locale, « 2026-12-19T07:05:00 »
  arrivingAt: string;
  durationMinutes: number;
  aircraft?: string;
};

export type Layover = { airport: string; durationMinutes: number };

export type Slice = {
  origin: string;
  destination: string;
  departingAt: string;
  arrivingAt: string;
  durationMinutes: number;
  segments: Segment[];
  layovers: Layover[];
};

export type Itinerary = {
  owner: Carrier;
  cabin: CabinClass;
  slices: Slice[];
  baggage: { checked: number; carryOn: number } | null;
  conditions: { refundable: boolean | null; changeable: boolean | null };
  fareName?: string;
};

/** Offre telle que livrée par un fournisseur, au prix fournisseur (sans marge). */
export type ProviderOffer = {
  provider: ProviderId;
  providerOfferId: string;
  itinerary: Itinerary;
  providerAmountCents: Cents;
  expiresAt: string;
  /** Identifiants des voyageurs chez le fournisseur (nécessaires pour émettre la commande). */
  providerPassengers: { id: string; type: PassengerType }[];
  /** Prix tel que formulé par le fournisseur (montant et devise d'origine), pour émettre la commande. */
  providerMeta?: { amount: string; currency: string };
};

/** Offre proposée au client : prix fournisseur + marge (R-PRIX-1). */
export type PricedOffer = ProviderOffer & {
  marginCents: Cents;
  totalCents: Cents;
  /** Autres fournisseurs qui proposaient le même vol, plus cher (R-FOURN-2). */
  alsoOfferedBy: ProviderId[];
};

export type ProviderStatus = {
  provider: ProviderId;
  label: string;
  isDemo: boolean;
  outcome: "ok" | "empty" | "timeout" | "error" | "disabled";
  offerCount: number;
  durationMs: number;
  message?: string;
};

export type RepriceResult =
  | { status: "available"; providerAmountCents: Cents; expiresAt: string }
  | { status: "unavailable"; reason: string };

export type OrderPassenger = {
  providerPassengerId: string;
  type: PassengerType;
  title: "mr" | "ms" | "mrs";
  gender: "m" | "f";
  givenName: string;
  familyName: string;
  bornOn: string;
  email: string;
  phone: string;
};

export type OrderResult =
  | { status: "confirmed"; providerOrderId: string; bookingReference: string }
  | { status: "failed"; reason: string; priceChanged?: boolean };

export interface FlightProvider {
  readonly id: ProviderId;
  readonly label: string;
  readonly isDemo: boolean;
  search(query: SearchQuery, opts: { signal: AbortSignal }): Promise<ProviderOffer[]>;
  reprice(offer: { providerOfferId: string; providerAmountCents: Cents }): Promise<RepriceResult>;
  createOrder(input: {
    providerOfferId: string;
    providerAmountCents: Cents;
    providerMeta?: { amount: string; currency: string };
    passengers: OrderPassenger[];
  }): Promise<OrderResult>;
}

export const passengerCount = (p: PassengerCounts) => p.adults + p.children + p.infants;
