import { describe, expect, it } from "vitest";
import { primaryAirport } from "@/modules/flights/domain/airports";
import { createDemoProvider, demoTotal } from "@/modules/flights/infrastructure/demo-provider";
import type { FlightProvider, ProviderOffer, SearchQuery } from "@/modules/flights/domain/types";
import { searchFlights } from "./application/search-flights";
import { filterOffers, emptyFilters, facets, mergeOffers, priceOffer, sortOffers } from "./domain/results";

const margin = { marginBp: 500, marginFixedPerPaxCents: 900 };
const demo = createDemoProvider({ getMargin: async () => margin, now: () => new Date("2026-12-16T12:00:00Z") });

const parisLisbon: SearchQuery = {
  origin: "PAR",
  destination: "LIS",
  departureDate: "2027-01-15",
  passengers: { adults: 1, children: 0, infants: 0 },
  cabin: "economy",
};

function fakeProvider(id: "duffel" | "demo", impl: FlightProvider["search"]): FlightProvider {
  return {
    id,
    label: id === "duffel" ? "Duffel" : "Démo",
    isDemo: id === "demo",
    search: impl,
    reprice: async () => ({ status: "unavailable", reason: "" }),
    createOrder: async () => ({ status: "failed", reason: "" }),
  };
}

describe("fournisseur de démonstration", () => {
  it("est déterministe : même recherche, mêmes offres", async () => {
    const a = await demo.search(parisLisbon, { signal: new AbortController().signal });
    const b = await demo.search(parisLisbon, { signal: new AbortController().signal });
    expect(a.map((o) => [o.providerOfferId, o.providerAmountCents])).toEqual(b.map((o) => [o.providerOfferId, o.providerAmountCents]));
    expect(a.length).toBeGreaterThanOrEqual(7);
  });

  it("propose le vol X1 430 à 430 € puis 495 € à la vérification (cas du test)", async () => {
    const offers = await demo.search(parisLisbon, { signal: new AbortController().signal });
    const volatile = offers.find((o) => o.itinerary.slices[0]!.segments[0]!.flightNumber === "X1 430")!;
    expect(volatile).toBeDefined();
    expect(demoTotal(volatile, margin)).toBe(43_000);

    const repriced = await demo.reprice(volatile);
    expect(repriced.status).toBe("available");
    if (repriced.status !== "available") return;
    expect(repriced.providerAmountCents + priceOffer({ ...volatile, providerAmountCents: repriced.providerAmountCents }, margin).marginCents).toBe(49_500);
  });

  it("annonce le vol X2 412 complet à la vérification", async () => {
    const offers = await demo.search({ ...parisLisbon, destination: "FCO" }, { signal: new AbortController().signal });
    const soldOut = offers.find((o) => o.itinerary.slices[0]!.segments[0]!.flightNumber === "X2 412")!;
    expect(soldOut).toBeDefined();
    expect((await demo.reprice(soldOut)).status).toBe("unavailable");
  });

  it("garde les autres offres au même prix à la vérification", async () => {
    const offers = await demo.search({ ...parisLisbon, destination: "BCN" }, { signal: new AbortController().signal });
    for (const offer of offers.slice(0, 3)) {
      const r = await demo.reprice(offer);
      expect(r).toMatchObject({ status: "available", providerAmountCents: offer.providerAmountCents });
    }
  });

  it("fait partir les vols d'un aéroport réel, jamais d'un code ville", async () => {
    const offers = await demo.search(parisLisbon, { signal: new AbortController().signal });
    for (const o of offers) {
      expect(o.itinerary.slices[0]!.origin).toBe("CDG");
      expect(o.itinerary.slices[0]!.segments[0]!.origin).toBe("CDG");
    }
    expect(primaryAirport("ROM")).toBe("FCO");
    expect(primaryAirport("ory")).toBe("ORY");
  });

  it("propose des vols avec escale pour que les filtres aient un sens", async () => {
    const offers = await demo.search(parisLisbon, { signal: new AbortController().signal });
    const stops = offers.map((o) => o.itinerary.slices[0]!.segments.length - 1);
    expect(stops).toContain(0);
    expect(stops.some((n) => n > 0)).toBe(true);
  });

  it("génère un aller-retour avec deux trajets cohérents", async () => {
    const offers = await demo.search({ ...parisLisbon, destination: "JFK", returnDate: "2027-01-22" }, { signal: new AbortController().signal });
    for (const o of offers) {
      expect(o.itinerary.slices).toHaveLength(2);
      expect(o.itinerary.slices[1]!.origin).toBe("JFK");
      for (const s of o.itinerary.slices) expect(s.arrivingAt > s.departingAt || s.durationMinutes > 0).toBe(true);
    }
  });
});

describe("searchFlights", () => {
  it("trie par prix croissant, marge comprise", async () => {
    const result = await searchFlights(parisLisbon, { providers: [demo], margin, timeoutMs: 2000 });
    const totals = result.offers.map((o) => o.totalCents);
    expect(totals).toEqual([...totals].sort((a, b) => a - b));
    expect(result.offers.every((o) => o.totalCents === o.providerAmountCents + o.marginCents)).toBe(true);
    expect(result.statuses[0]).toMatchObject({ provider: "demo", outcome: "ok" });
  });

  it("affiche les résultats partiels quand un fournisseur dépasse le délai", async () => {
    const slow = fakeProvider("duffel", () => new Promise<ProviderOffer[]>(() => {})); // ne répond jamais
    const result = await searchFlights(parisLisbon, { providers: [slow, demo], margin, timeoutMs: 100 });
    expect(result.offers.length).toBeGreaterThan(0);
    expect(result.statuses.find((s) => s.provider === "duffel")).toMatchObject({ outcome: "timeout", offerCount: 0 });
  });

  it("isole l'erreur d'un fournisseur", async () => {
    const broken = fakeProvider("duffel", async () => {
      throw new Error("503");
    });
    const result = await searchFlights(parisLisbon, { providers: [broken, demo], margin, timeoutMs: 1000 });
    expect(result.statuses.find((s) => s.provider === "duffel")?.outcome).toBe("error");
    expect(result.offers.length).toBeGreaterThan(0);
  });

  it("ne renvoie aucun résultat, sans planter, si tous les fournisseurs échouent", async () => {
    const broken = fakeProvider("duffel", async () => {
      throw new Error("boom");
    });
    const result = await searchFlights(parisLisbon, { providers: [broken], margin, timeoutMs: 1000 });
    expect(result.offers).toEqual([]);
  });
});

describe("fusion, tri et filtres", () => {
  it("fusionne un même vol proposé par deux fournisseurs et garde le moins cher", async () => {
    const [offer] = await demo.search(parisLisbon, { signal: new AbortController().signal });
    const cheaper = priceOffer({ ...offer!, provider: "duffel", providerOfferId: "off_1", providerAmountCents: offer!.providerAmountCents - 1000 }, margin);
    const merged = mergeOffers([priceOffer(offer!, margin), cheaper]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ provider: "duffel", alsoOfferedBy: ["demo"] });
  });

  it("filtre par escales, compagnie et prix maximal", async () => {
    const result = await searchFlights({ ...parisLisbon, destination: "JFK" }, { providers: [demo], margin, timeoutMs: 2000 });
    const direct = filterOffers(result.offers, { ...emptyFilters, maxStops: 0 });
    expect(direct.every((o) => o.itinerary.slices.every((s) => s.segments.length === 1))).toBe(true);

    const f = facets(result.offers);
    const airline = f.airlines[0]!.iata;
    expect(filterOffers(result.offers, { ...emptyFilters, airlines: [airline] }).every((o) => o.itinerary.owner.iata === airline)).toBe(true);

    const cap = f.priceRange!.min;
    expect(filterOffers(result.offers, { ...emptyFilters, maxPriceCents: cap }).every((o) => o.totalCents <= cap)).toBe(true);
  });

  it("trie par durée", async () => {
    const result = await searchFlights({ ...parisLisbon, destination: "JFK" }, { providers: [demo], margin, timeoutMs: 2000 });
    const sorted = sortOffers(result.offers, "duration");
    const durations = sorted.map((o) => o.itinerary.slices.reduce((s, x) => s + x.durationMinutes, 0));
    expect(durations).toEqual([...durations].sort((a, b) => a - b));
  });
});
