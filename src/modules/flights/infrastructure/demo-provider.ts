import { computeMargin, providerPriceForTotal, type Cents, type MarginSettings } from "@/shared/money";
import { distanceKm, findAirport, primaryAirport } from "../domain/airports";
import type {
  CabinClass,
  Carrier,
  FlightProvider,
  Itinerary,
  OrderResult,
  PassengerCounts,
  ProviderOffer,
  RepriceResult,
  SearchQuery,
  Segment,
  Slice,
} from "../domain/types";
import { passengerCount } from "../domain/types";

/**
 * Fournisseur simulé (l'« API simulée » que l'énoncé autorise) : offres DÉTERMINISTES (même recherche, mêmes vols),
 * de compagnies fictives dont le nom le dit. Deux scénarios scriptés pour démontrer le parcours :
 *  - Paris → Lisbonne, vol X1 430 de 07:05 : 430 € affichés, 495 € à la vérification (R-PRIX-3) ;
 *  - Paris → Rome, vol X2 412 de 12:30 : complet au moment de la vérification (disponibilité).
 * À côté d'un vrai fournisseur (Duffel), il reste interrogé à chaque recherche mais ne répond que sur ces deux trajets,
 * avec trois vols : ailleurs, seules les vraies compagnies s'affichent (option `alongsideRealProvider`).
 */

const carriers: Carrier[] = [
  { iata: "X1", name: "Azur Démo" },
  { iata: "X2", name: "Brise Démo" },
  { iata: "X3", name: "Lumen Démo" },
];
const hubs = ["AMS", "FRA", "MAD", "LIS", "IST", "DXB", "MUC", "ZRH", "CDG"];
const slots = ["06:05", "07:05", "08:40", "10:15", "12:30", "14:50", "17:20", "19:45", "21:10"];
const cabinFactor: Record<CabinClass, number> = { economy: 1, premium_economy: 1.6, business: 3.1, first: 4.8 };

const PARIS = new Set(["PAR", "CDG", "ORY"]);
const ROME = new Set(["ROM", "FCO"]);
export const VOLATILE_FLIGHT = "X1 430";
export const SOLD_OUT_FLIGHT = "X2 412";
const VOLATILE_INITIAL_PER_ADULT: Cents = 43_000;
const VOLATILE_REPRICED_PER_ADULT: Cents = 49_500;
/** À côté d'un vrai fournisseur : le vol du scénario et deux autres vols du trajet. */
const SCENARIO_ROUTE_OFFERS = 3;

/** Trajets des scénarios scriptés : Paris → Lisbonne (prix modifié) et Paris → Rome (vol complet). */
export function isScenarioRoute(q: Pick<SearchQuery, "origin" | "destination">): boolean {
  return PARIS.has(q.origin) && (q.destination === "LIS" || ROME.has(q.destination));
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Décalage horaire approximé par la longitude : suffisant pour des horaires plausibles. */
const tzOffsetMinutes = (iata: string) => Math.round((findAirport(iata)?.lon ?? 0) / 15) * 60;

function addMinutesLocal(localDate: string, hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  const base = Date.parse(`${localDate}T00:00:00Z`) + ((h ?? 0) * 60 + (m ?? 0) + minutes) * 60_000;
  return new Date(base).toISOString().slice(0, 19);
}

const flightMinutes = (from: string, to: string) => Math.max(50, Math.round((distanceKm(from, to) / 820) * 60 + 35));

function buildSegment(carrier: Carrier, number: number, from: string, to: string, departLocal: string): Segment {
  // Quelques minutes d'écart d'un vol à l'autre (appareil, couloir aérien), comme sur un vrai trajet.
  const jitter = ((number * 7) % 5) * 5 - 10;
  const duration = Math.max(45, flightMinutes(from, to) + jitter);
  const arrival = new Date(Date.parse(`${departLocal}Z`) + (duration + tzOffsetMinutes(to) - tzOffsetMinutes(from)) * 60_000);
  return {
    marketingCarrier: carrier,
    flightNumber: `${carrier.iata} ${number}`,
    origin: from,
    destination: to,
    departingAt: departLocal,
    arrivingAt: arrival.toISOString().slice(0, 19),
    durationMinutes: duration,
    aircraft: duration > 360 ? "Airbus A350-900" : "Airbus A320neo",
  };
}

function bestHub(from: string, to: string): string {
  const direct = distanceKm(from, to);
  return hubs
    .filter((h) => h !== from && h !== to && !(PARIS.has(from) && h === "CDG"))
    .map((h) => ({ h, detour: distanceKm(from, h) + distanceKm(h, to) - direct }))
    .sort((a, b) => a.detour - b.detour)[0]!.h;
}

function buildSlice(from: string, to: string, date: string, slot: string, carrier: Carrier, number: number, withStop: boolean): Slice {
  const departLocal = addMinutesLocal(date, slot, 0);
  if (!withStop) {
    const seg = buildSegment(carrier, number, from, to, departLocal);
    return { origin: from, destination: to, departingAt: seg.departingAt, arrivingAt: seg.arrivingAt, durationMinutes: seg.durationMinutes, segments: [seg], layovers: [] };
  }
  const hub = bestHub(from, to);
  const first = buildSegment(carrier, number, from, hub, departLocal);
  const layover = 70 + (number % 4) * 25;
  const second = buildSegment(carrier, number + 1000, hub, to, new Date(Date.parse(`${first.arrivingAt}Z`) + layover * 60_000).toISOString().slice(0, 19));
  const total =
    Math.round((Date.parse(`${second.arrivingAt}Z`) - Date.parse(`${departLocal}Z`)) / 60_000) - tzOffsetMinutes(to) + tzOffsetMinutes(from);
  return {
    origin: from,
    destination: to,
    departingAt: first.departingAt,
    arrivingAt: second.arrivingAt,
    durationMinutes: total,
    segments: [first, second],
    layovers: [{ airport: hub, durationMinutes: layover }],
  };
}

type DemoOfferId = { q: SearchQuery; index: number };

const encodeId = (q: SearchQuery, index: number) =>
  `demo_${Buffer.from(JSON.stringify({ q, index } satisfies DemoOfferId)).toString("base64url")}`;

function decodeId(id: string): DemoOfferId | null {
  if (!id.startsWith("demo_")) return null;
  try {
    return JSON.parse(Buffer.from(id.slice(5), "base64url").toString("utf8")) as DemoOfferId;
  } catch {
    return null;
  }
}

function paxWeight(p: PassengerCounts) {
  return p.adults + p.children * 0.75 + p.infants * 0.1;
}

type Generated = { offer: Omit<ProviderOffer, "expiresAt">; scenario?: "volatile" | "sold_out" };

function generate(q: SearchQuery, margin: MarginSettings): Generated[] {
  const seed = hash(`${q.origin}|${q.destination}|${q.departureDate}|${q.returnDate ?? ""}|${q.cabin}`);
  const random = rng(seed);
  const distance = distanceKm(q.origin, q.destination);
  const count = 7 + Math.floor(random() * 3);
  const chosen = shuffle(slots, random).slice(0, count).sort();
  if (PARIS.has(q.origin) && q.destination === "LIS" && !chosen.includes("07:05")) chosen.splice(1, 0, "07:05");
  if (PARIS.has(q.origin) && ROME.has(q.destination) && !chosen.includes("12:30")) chosen.push("12:30");
  const pax = passengerCount(q.passengers);
  const longHaul = distance > 5500;
  // Un vol part d'un aéroport, jamais d'un code ville : PAR → CDG, ROM → FCO…
  const from = primaryAirport(q.origin);
  const to = primaryAirport(q.destination);

  return chosen.sort().map((slot, index): Generated => {
    const carrier = carriers[(index + (seed % 3)) % carriers.length]!;
    // Une offre sur trois environ avec escale, pour que les filtres et le tri par durée aient un sens.
    const withStop = longHaul ? random() < 0.55 : index % 3 === 2 || random() < 0.15;
    let number = 100 + Math.floor(random() * 800);
    const volatile = PARIS.has(q.origin) && q.destination === "LIS" && slot === "07:05";
    const soldOut = PARIS.has(q.origin) && ROME.has(q.destination) && slot === "12:30";
    let outCarrier = carrier;
    let outStop = withStop;
    if (volatile) {
      outCarrier = carriers[0]!;
      number = 430;
      outStop = false;
    }
    if (soldOut) {
      outCarrier = carriers[1]!;
      number = 412;
      outStop = false;
    }
    const slices = [buildSlice(from, to, q.departureDate, slot, outCarrier, number, outStop)];
    if (q.returnDate) {
      const backSlot = slots[(index * 3 + 4) % slots.length]!;
      slices.push(buildSlice(to, from, q.returnDate, backSlot, outCarrier, number + 1, outStop && random() < 0.7));
    }

    const variation = 0.82 + random() * 0.5;
    const perAdult = (55 + distance * 0.085) * cabinFactor[q.cabin] * variation * (outStop ? 0.86 : 1) * (q.returnDate ? 1.85 : 1);
    let amount: Cents = Math.max(2_900, Math.round(perAdult * paxWeight(q.passengers)) * 100);
    if (volatile) {
      amount = providerPriceForTotal(VOLATILE_INITIAL_PER_ADULT * q.passengers.adults, pax, margin) ?? amount;
    }

    const itinerary: Itinerary = {
      owner: outCarrier,
      cabin: q.cabin,
      slices,
      baggage: { checked: q.cabin === "economy" ? (random() < 0.5 ? 0 : 1) : 2, carryOn: 1 },
      conditions: { refundable: q.cabin !== "economy", changeable: random() < 0.6 || q.cabin !== "economy" },
      fareName: q.cabin === "economy" ? (volatile ? "Éco Flex" : "Éco Standard") : undefined,
    };
    return {
      offer: {
        provider: "demo",
        providerOfferId: encodeId(q, index),
        itinerary,
        providerAmountCents: amount,
        providerPassengers: [
          ...Array.from({ length: q.passengers.adults }, (_, i) => ({ id: `pas_demo_a${i + 1}`, type: "adult" as const })),
          ...Array.from({ length: q.passengers.children }, (_, i) => ({ id: `pas_demo_c${i + 1}`, type: "child" as const })),
          ...Array.from({ length: q.passengers.infants }, (_, i) => ({ id: `pas_demo_i${i + 1}`, type: "infant" as const })),
        ],
      },
      scenario: volatile ? "volatile" : soldOut ? "sold_out" : undefined,
    };
  });
}

export const DEMO_OFFER_VALIDITY_MS = 48 * 3600_000;

/**
 * À côté d'un vrai fournisseur : rien hors des trajets des scénarios ; sur ces trajets, les offres des scénarios
 * complétées par les premières du trajet. Les identifiants restent ceux de la génération complète.
 */
function alongsideReal(q: SearchQuery, list: Generated[]): Generated[] {
  if (!isScenarioRoute(q)) return [];
  const scripted = list.filter((g) => g.scenario);
  const others = list.filter((g) => !g.scenario).slice(0, Math.max(0, SCENARIO_ROUTE_OFFERS - scripted.length));
  return list.filter((g) => g.scenario || others.includes(g));
}

/**
 * `alongsideRealProvider` : le fournisseur simulé complète un vrai fournisseur au lieu de remplir seul les résultats.
 * La revérification et la commande retrouvent toujours une offre par son identifiant, quel que soit ce réglage.
 */
export function createDemoProvider(deps: {
  getMargin: () => Promise<MarginSettings>;
  now?: () => Date;
  alongsideRealProvider?: boolean;
}): FlightProvider {
  const now = deps.now ?? (() => new Date());
  const expiry = () => new Date(now().getTime() + DEMO_OFFER_VALIDITY_MS).toISOString();

  async function reprice(providerOfferId: string): Promise<RepriceResult> {
    const decoded = decodeId(providerOfferId);
    if (!decoded) return { status: "unavailable", reason: "Offre inconnue du fournisseur." };
    const margin = await deps.getMargin();
    const generated = generate(decoded.q, margin)[decoded.index];
    if (!generated) return { status: "unavailable", reason: "Offre inconnue du fournisseur." };
    if (generated.scenario === "sold_out") {
      return { status: "unavailable", reason: "Ce vol vient d'être complet chez la compagnie." };
    }
    if (generated.scenario === "volatile") {
      const pax = passengerCount(decoded.q.passengers);
      const repriced = providerPriceForTotal(VOLATILE_REPRICED_PER_ADULT * decoded.q.passengers.adults, pax, margin);
      return { status: "available", providerAmountCents: repriced ?? generated.offer.providerAmountCents, expiresAt: expiry() };
    }
    return { status: "available", providerAmountCents: generated.offer.providerAmountCents, expiresAt: expiry() };
  }

  return {
    id: "demo",
    label: "Fournisseur simulé",
    isDemo: true,

    async search(query) {
      const margin = await deps.getMargin();
      const generated = generate(query, margin);
      return (deps.alongsideRealProvider ? alongsideReal(query, generated) : generated).map((g) => ({ ...g.offer, expiresAt: expiry() }));
    },

    reprice: ({ providerOfferId }) => reprice(providerOfferId),

    async createOrder({ providerOfferId, providerAmountCents, passengers }): Promise<OrderResult> {
      const decoded = decodeId(providerOfferId);
      if (!decoded) return { status: "failed", reason: "Offre inconnue du fournisseur." };
      const current = await reprice(providerOfferId);
      if (current.status === "unavailable") return { status: "failed", reason: current.reason };
      if (current.providerAmountCents !== providerAmountCents) {
        return { status: "failed", reason: "Le tarif a changé chez la compagnie.", priceChanged: true };
      }
      const pnr = hash(`${providerOfferId}|${passengers.map((p) => p.familyName).join(",")}`)
        .toString(36)
        .toUpperCase()
        .padStart(6, "Q")
        .slice(0, 6);
      return { status: "confirmed", providerOrderId: `ord_demo_${pnr.toLowerCase()}`, bookingReference: pnr };
    },
  };
}

/** Pour les tests : total affiché d'une offre de démonstration avec une marge donnée. */
export const demoTotal = (offer: ProviderOffer, margin: MarginSettings) =>
  offer.providerAmountCents + computeMargin(offer.providerAmountCents, offer.providerPassengers.length, margin);
