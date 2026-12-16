import { decimalToCents, type Cents } from "@/shared/money";
import { isoDurationToMinutes } from "@/shared/format";
import type {
  Carrier,
  FlightProvider,
  Itinerary,
  OrderResult,
  PassengerType,
  ProviderOffer,
  RepriceResult,
  SearchQuery,
  Slice,
} from "../domain/types";

/**
 * Adaptateur Duffel (API réelle, mode test uniquement : le jeton duffel_live_ est refusé par la configuration).
 * Documentation : https://duffel.com/docs/api — en-tête Duffel-Version: v2.
 */

const API = "https://api.duffel.com";
const MAX_OFFERS = 30;

/** Taux indicatifs si le compte Duffel n'est pas facturé en euros (documenté dans le README). */
const toEurRate: Record<string, number> = { EUR: 1, GBP: 1.17, USD: 0.92, CHF: 1.06 };

type DuffelPlace = { iata_code: string; city_name?: string | null; name?: string };
type DuffelCarrier = { iata_code: string | null; name: string; logo_symbol_url?: string | null };
type DuffelSegment = {
  departing_at: string;
  arriving_at: string;
  duration: string | null;
  origin: DuffelPlace;
  destination: DuffelPlace;
  marketing_carrier: DuffelCarrier;
  marketing_carrier_flight_number: string;
  operating_carrier?: DuffelCarrier | null;
  aircraft?: { name: string } | null;
  passengers?: { cabin_class?: string; baggages?: { type: "checked" | "carry_on"; quantity: number }[] }[];
};
type DuffelOffer = {
  id: string;
  total_amount: string;
  total_currency: string;
  expires_at: string;
  owner: DuffelCarrier;
  passengers: { id: string; type?: string | null; age?: number | null }[];
  slices: { origin: DuffelPlace; destination: DuffelPlace; duration: string | null; fare_brand_name?: string | null; segments: DuffelSegment[] }[];
  conditions?: {
    refund_before_departure?: { allowed: boolean } | null;
    change_before_departure?: { allowed: boolean } | null;
  };
};

export class DuffelError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly codes: string[] = [],
  ) {
    super(message);
  }
}

function carrier(c: DuffelCarrier | null | undefined): Carrier {
  return { iata: c?.iata_code ?? "??", name: c?.name ?? "Compagnie", logoUrl: c?.logo_symbol_url ?? undefined };
}

const minutesBetween = (a: string, b: string) => Math.round((Date.parse(`${b.slice(0, 19)}Z`) - Date.parse(`${a.slice(0, 19)}Z`)) / 60_000);

function mapSlice(s: DuffelOffer["slices"][number]): Slice {
  const segments = s.segments.map((seg) => ({
    marketingCarrier: carrier(seg.marketing_carrier),
    operatingCarrier: seg.operating_carrier ? carrier(seg.operating_carrier) : undefined,
    flightNumber: `${seg.marketing_carrier.iata_code ?? ""} ${seg.marketing_carrier_flight_number}`.trim(),
    origin: seg.origin.iata_code,
    destination: seg.destination.iata_code,
    departingAt: seg.departing_at.slice(0, 19),
    arrivingAt: seg.arriving_at.slice(0, 19),
    durationMinutes: seg.duration ? isoDurationToMinutes(seg.duration) : Math.max(0, minutesBetween(seg.departing_at, seg.arriving_at)),
    aircraft: seg.aircraft?.name,
  }));
  const layovers = segments.slice(1).map((seg, i) => ({
    airport: seg.origin,
    durationMinutes: Math.max(0, minutesBetween(segments[i]!.arrivingAt, seg.departingAt)),
  }));
  const first = segments[0]!;
  const last = segments[segments.length - 1]!;
  return {
    origin: s.origin.iata_code,
    destination: s.destination.iata_code,
    departingAt: first.departingAt,
    arrivingAt: last.arrivingAt,
    durationMinutes: s.duration
      ? isoDurationToMinutes(s.duration)
      : segments.reduce((sum, x) => sum + x.durationMinutes, 0) + layovers.reduce((sum, l) => sum + l.durationMinutes, 0),
    segments,
    layovers,
  };
}

function toEurCents(amount: string, currency: string): Cents | null {
  const rate = toEurRate[currency];
  if (!rate) return null;
  const cents = decimalToCents(amount);
  return currency === "EUR" ? cents : Math.round(cents * rate);
}

function passengerType(p: DuffelOffer["passengers"][number]): PassengerType {
  if (p.type === "adult") return "adult";
  if (p.type === "infant_without_seat" || (p.age ?? 99) < 2) return "infant";
  return p.type === "child" || (p.age ?? 99) < 12 ? "child" : "adult";
}

export function mapDuffelOffer(o: DuffelOffer, cabin: SearchQuery["cabin"]): ProviderOffer | null {
  const amount = toEurCents(o.total_amount, o.total_currency);
  if (!amount || amount <= 0 || o.slices.length === 0) return null;
  const firstPassengerBaggage = o.slices[0]?.segments[0]?.passengers?.[0]?.baggages ?? null;
  const itinerary: Itinerary = {
    owner: carrier(o.owner),
    cabin,
    slices: o.slices.map(mapSlice),
    baggage: firstPassengerBaggage
      ? {
          checked: firstPassengerBaggage.filter((b) => b.type === "checked").reduce((s, b) => s + b.quantity, 0),
          carryOn: firstPassengerBaggage.filter((b) => b.type === "carry_on").reduce((s, b) => s + b.quantity, 0),
        }
      : null,
    conditions: {
      refundable: o.conditions?.refund_before_departure?.allowed ?? null,
      changeable: o.conditions?.change_before_departure?.allowed ?? null,
    },
    fareName: o.slices[0]?.fare_brand_name ?? undefined,
  };
  return {
    provider: "duffel",
    providerOfferId: o.id,
    itinerary,
    providerAmountCents: amount,
    expiresAt: o.expires_at,
    providerPassengers: o.passengers.map((p) => ({ id: p.id, type: passengerType(p) })),
    providerMeta: { amount: o.total_amount, currency: o.total_currency },
  };
}

export function createDuffelProvider(deps: { token: string; timeoutMs: number; fetchImpl?: typeof fetch }): FlightProvider {
  const fetcher = deps.fetchImpl ?? fetch;

  async function call<T>(path: string, init: RequestInit & { signal?: AbortSignal } = {}): Promise<T> {
    const res = await fetcher(`${API}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${deps.token}`,
        "Duffel-Version": "v2",
        Accept: "application/json",
        "Content-Type": "application/json",
        ...init.headers,
      },
    });
    const body = (await res.json().catch(() => ({}))) as { data?: T; errors?: { code?: string; message?: string }[] };
    if (!res.ok) {
      const codes = (body.errors ?? []).map((e) => e.code ?? "").filter(Boolean);
      throw new DuffelError(body.errors?.[0]?.message ?? `Duffel : HTTP ${res.status}`, res.status, codes);
    }
    return body.data as T;
  }

  return {
    id: "duffel",
    label: "Duffel",
    isDemo: false,

    async search(q, { signal }) {
      const passengers = [
        ...Array.from({ length: q.passengers.adults }, () => ({ type: "adult" })),
        ...Array.from({ length: q.passengers.children }, () => ({ age: 8 })),
        ...Array.from({ length: q.passengers.infants }, () => ({ age: 1 })),
      ];
      const slices = [{ origin: q.origin, destination: q.destination, departure_date: q.departureDate }];
      if (q.returnDate) slices.push({ origin: q.destination, destination: q.origin, departure_date: q.returnDate });
      const supplierTimeout = Math.min(60_000, Math.max(2_000, deps.timeoutMs - 1_000));
      const data = await call<{ offers: DuffelOffer[] }>(
        `/air/offer_requests?return_offers=true&supplier_timeout=${supplierTimeout}`,
        {
          method: "POST",
          signal,
          body: JSON.stringify({ data: { slices, passengers, cabin_class: q.cabin, max_connections: 1 } }),
        },
      );
      return (data.offers ?? [])
        .map((o) => mapDuffelOffer(o, q.cabin))
        .filter((o): o is ProviderOffer => o !== null)
        .sort((a, b) => a.providerAmountCents - b.providerAmountCents)
        .slice(0, MAX_OFFERS);
    },

    async reprice({ providerOfferId }): Promise<RepriceResult> {
      try {
        const offer = await call<DuffelOffer>(`/air/offers/${encodeURIComponent(providerOfferId)}`, {
          signal: AbortSignal.timeout(deps.timeoutMs),
        });
        const amount = toEurCents(offer.total_amount, offer.total_currency);
        if (!amount) return { status: "unavailable", reason: "Devise de l'offre non prise en charge." };
        if (Date.parse(offer.expires_at) < Date.now()) return { status: "unavailable", reason: "L'offre a expiré." };
        return { status: "available", providerAmountCents: amount, expiresAt: offer.expires_at };
      } catch (error) {
        if (error instanceof DuffelError && (error.status === 404 || error.codes.includes("offer_no_longer_available"))) {
          return { status: "unavailable", reason: "Cette offre n'est plus disponible chez la compagnie." };
        }
        throw error;
      }
    },

    async createOrder({ providerOfferId, providerMeta, passengers }): Promise<OrderResult> {
      if (!providerMeta) return { status: "failed", reason: "Prix d'origine de l'offre manquant." };
      try {
        const order = await call<{ id: string; booking_reference: string }>("/air/orders", {
          method: "POST",
          signal: AbortSignal.timeout(30_000),
          body: JSON.stringify({
            data: {
              type: "instant",
              selected_offers: [providerOfferId],
              payments: [{ type: "balance", amount: providerMeta.amount, currency: providerMeta.currency }],
              passengers: passengers.map((p) => ({
                id: p.providerPassengerId,
                title: p.title,
                gender: p.gender,
                given_name: p.givenName,
                family_name: p.familyName,
                born_on: p.bornOn,
                email: p.email,
                phone_number: p.phone,
              })),
            },
          }),
        });
        return { status: "confirmed", providerOrderId: order.id, bookingReference: order.booking_reference };
      } catch (error) {
        if (error instanceof DuffelError) {
          const priceChanged = error.codes.some((c) => /price|amount/.test(c));
          return { status: "failed", reason: error.message, priceChanged };
        }
        throw error;
      }
    },
  };
}
