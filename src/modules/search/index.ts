import "server-only";
import { db, type Tx } from "@/shared/db";
import { serverEnv } from "@/shared/env";
import { enabledProviders, getMarginSettings } from "@/modules/flights/infrastructure/registry";
import type { PricedOffer, ProviderStatus, SearchQuery } from "@/modules/flights/domain/types";
import { passengerCount } from "@/modules/flights/domain/types";
import { searchFlights } from "./application/search-flights";
import type { SearchResult } from "./domain/view";

export type { OfferView, SearchResult } from "./domain/view";

export async function runSearch(query: SearchQuery): Promise<SearchResult> {
  const env = serverEnv();
  const { providers, disabled } = enabledProviders();
  const margin = await getMarginSettings();
  const outcome = await searchFlights(query, {
    providers,
    margin,
    timeoutMs: env.PROVIDER_TIMEOUT_MS,
    log: (msg, err) => console.warn(`[recherche] ${msg}`, err instanceof Error ? err.message : ""),
  });
  const statuses = [...outcome.statuses, ...disabled];
  return db().begin(async (tx) => saveSearch(tx, query, outcome.offers, statuses)) as Promise<SearchResult>;
}

async function saveSearch(tx: Tx, query: SearchQuery, offers: PricedOffer[], statuses: ProviderStatus[]): Promise<SearchResult> {
  const [search] = await tx<{ id: string }[]>`
    insert into public.flight_searches (query, provider_statuses, expires_at)
    values (${tx.json(query)}, ${tx.json(statuses)}, now() + interval '48 hours')
    returning id`;
  if (offers.length === 0) return { searchId: search!.id, offers: [], statuses };

  const rows = offers.map((o) => ({
    search_id: search!.id,
    provider: o.provider,
    provider_offer_id: o.providerOfferId,
    itinerary: tx.json(o.itinerary),
    provider_passengers: tx.json(o.providerPassengers),
    provider_meta: tx.json(o.providerMeta ?? {}),
    provider_amount_cents: o.providerAmountCents,
    margin_cents: o.marginCents,
    total_cents: o.totalCents,
    expires_at: o.expiresAt,
  }));
  const inserted = await tx<{ id: string; provider_offer_id: string }[]>`
    insert into public.flight_offers ${tx(rows)} returning id, provider_offer_id`;
  const idByProviderOffer = new Map(inserted.map((r) => [r.provider_offer_id, r.id]));
  const isDemo = new Map(statuses.map((s) => [s.provider, s.isDemo]));

  return {
    searchId: search!.id,
    statuses,
    offers: offers.map((o) => ({
      id: idByProviderOffer.get(o.providerOfferId)!,
      provider: o.provider,
      isDemo: isDemo.get(o.provider) ?? false,
      itinerary: o.itinerary,
      providerAmountCents: o.providerAmountCents,
      marginCents: o.marginCents,
      totalCents: o.totalCents,
      alsoOfferedBy: o.alsoOfferedBy,
      expiresAt: o.expiresAt,
      passengerCount: passengerCount(query.passengers),
    })),
  };
}
