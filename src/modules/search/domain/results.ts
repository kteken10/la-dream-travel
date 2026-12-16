import { computeMargin, type Cents, type MarginSettings } from "@/shared/money";
import type { Itinerary, PricedOffer, ProviderOffer, ProviderId } from "@/modules/flights/domain/types";

/** Ce dont le tri et les filtres ont besoin : vaut pour l'offre serveur comme pour celle envoyée au navigateur. */
export type Rankable = { itinerary: Itinerary; totalCents: Cents };

/** Applique la marge en vigueur (R-PRIX-1). */
export function priceOffer(offer: ProviderOffer, margin: MarginSettings): PricedOffer {
  const marginCents = computeMargin(offer.providerAmountCents, offer.providerPassengers.length, margin);
  return { ...offer, marginCents, totalCents: offer.providerAmountCents + marginCents, alsoOfferedBy: [] };
}

/** Clé d'un itinéraire : mêmes vols aux mêmes horaires = même offre, quel que soit le fournisseur. */
export function itineraryKey(offer: ProviderOffer): string {
  return offer.itinerary.slices
    .map((s) => s.segments.map((seg) => `${seg.flightNumber.replace(/\s/g, "")}@${seg.departingAt.slice(0, 16)}`).join(">"))
    .join("|") + `#${offer.itinerary.cabin}`;
}

/** Fusionne les doublons entre fournisseurs : la moins chère reste, la source des autres est indiquée (R-FOURN-2). */
export function mergeOffers(offers: PricedOffer[]): PricedOffer[] {
  const byKey = new Map<string, PricedOffer>();
  for (const offer of offers) {
    const key = itineraryKey(offer);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { ...offer, alsoOfferedBy: [] });
      continue;
    }
    const [keep, drop] = offer.totalCents < existing.totalCents ? [offer, existing] : [existing, offer];
    const providers = new Set<ProviderId>([...existing.alsoOfferedBy, ...keep.alsoOfferedBy, drop.provider]);
    providers.delete(keep.provider);
    byKey.set(key, { ...keep, alsoOfferedBy: [...providers] });
  }
  return [...byKey.values()];
}

export type SortKey = "price" | "duration" | "departure";

export const totalDuration = (o: Rankable) => o.itinerary.slices.reduce((sum, s) => sum + s.durationMinutes, 0);
export const maxStops = (o: Rankable) => Math.max(...o.itinerary.slices.map((s) => s.segments.length - 1));
const departure = (o: Rankable) => o.itinerary.slices[0]?.departingAt ?? "";

export function sortOffers<T extends Rankable>(offers: T[], key: SortKey = "price"): T[] {
  const copy = [...offers];
  const byPrice = (a: T, b: T) => a.totalCents - b.totalCents;
  copy.sort((a, b) => {
    if (key === "duration") return totalDuration(a) - totalDuration(b) || byPrice(a, b);
    if (key === "departure") return departure(a).localeCompare(departure(b)) || byPrice(a, b);
    return byPrice(a, b) || totalDuration(a) - totalDuration(b);
  });
  return copy;
}

export type TimeWindow = "night" | "morning" | "afternoon" | "evening";

export const timeWindows: { id: TimeWindow; label: string; from: number; to: number }[] = [
  { id: "night", label: "Nuit (0 h – 6 h)", from: 0, to: 6 },
  { id: "morning", label: "Matin (6 h – 12 h)", from: 6, to: 12 },
  { id: "afternoon", label: "Après-midi (12 h – 18 h)", from: 12, to: 18 },
  { id: "evening", label: "Soir (18 h – 24 h)", from: 18, to: 24 },
];

export type OfferFilters = {
  /** Nombre maximal d'escales par trajet ; null = indifférent. */
  maxStops: number | null;
  airlines: string[]; // codes IATA ; vide = toutes
  departureWindows: TimeWindow[]; // vide = toutes
  maxPriceCents: Cents | null;
};

export const emptyFilters: OfferFilters = { maxStops: null, airlines: [], departureWindows: [], maxPriceCents: null };

export function filterOffers<T extends Rankable>(offers: T[], f: OfferFilters): T[] {
  return offers.filter((o) => {
    if (f.maxStops !== null && maxStops(o) > f.maxStops) return false;
    if (f.airlines.length > 0 && !f.airlines.includes(o.itinerary.owner.iata)) return false;
    if (f.maxPriceCents !== null && o.totalCents > f.maxPriceCents) return false;
    if (f.departureWindows.length > 0) {
      const hour = Number(departure(o).slice(11, 13));
      const ok = f.departureWindows.some((w) => {
        const win = timeWindows.find((t) => t.id === w)!;
        return hour >= win.from && hour < win.to;
      });
      if (!ok) return false;
    }
    return true;
  });
}

/** Valeurs disponibles pour construire les filtres. */
export function facets(offers: Rankable[]) {
  const airlines = new Map<string, { iata: string; name: string; minCents: Cents }>();
  let min = Infinity;
  let max = 0;
  for (const o of offers) {
    const { iata, name } = o.itinerary.owner;
    const current = airlines.get(iata);
    if (!current || o.totalCents < current.minCents) airlines.set(iata, { iata, name, minCents: o.totalCents });
    min = Math.min(min, o.totalCents);
    max = Math.max(max, o.totalCents);
  }
  const stops = [0, 1, 2].map((n) => ({
    maxStops: n,
    count: offers.filter((o) => maxStops(o) <= n).length,
  }));
  return {
    airlines: [...airlines.values()].sort((a, b) => a.minCents - b.minCents),
    priceRange: offers.length ? { min, max } : null,
    stops,
  };
}
