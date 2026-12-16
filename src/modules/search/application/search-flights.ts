import type { MarginSettings } from "@/shared/money";
import type { FlightProvider, PricedOffer, ProviderOffer, ProviderStatus, SearchQuery } from "@/modules/flights/domain/types";
import { mergeOffers, priceOffer, sortOffers } from "../domain/results";

export type SearchOutcome = {
  offers: PricedOffer[];
  statuses: ProviderStatus[];
};

class ProviderTimeout extends Error {}

/** Interrompt l'attente même si le fournisseur ignore le signal d'annulation. */
function withDeadline<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) return reject(new ProviderTimeout());
    const onAbort = () => reject(new ProviderTimeout());
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(signal.aborted ? new ProviderTimeout() : error);
      },
    );
  });
}

/**
 * Interroge tous les fournisseurs en parallèle, chacun avec un délai maximal (R-FOURN-1),
 * applique la marge, fusionne les doublons (R-FOURN-2) et trie par prix croissant.
 * Un fournisseur en échec n'empêche jamais d'afficher les autres.
 */
export async function searchFlights(
  query: SearchQuery,
  deps: { providers: FlightProvider[]; margin: MarginSettings; timeoutMs: number; log?: (msg: string, err?: unknown) => void },
): Promise<SearchOutcome> {
  const results = await Promise.all(
    deps.providers.map(async (provider): Promise<{ status: ProviderStatus; offers: ProviderOffer[] }> => {
      const started = performance.now();
      const base = { provider: provider.id, label: provider.label, isDemo: provider.isDemo };
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), deps.timeoutMs);
      try {
        const offers = await withDeadline(provider.search(query, { signal: controller.signal }), controller.signal);
        return {
          offers,
          status: { ...base, outcome: offers.length ? "ok" : "empty", offerCount: offers.length, durationMs: Math.round(performance.now() - started) },
        };
      } catch (error) {
        const timedOut = error instanceof ProviderTimeout;
        deps.log?.(`fournisseur ${provider.id} : ${timedOut ? "délai dépassé" : "erreur"}`, timedOut ? undefined : error);
        return {
          offers: [],
          status: {
            ...base,
            outcome: timedOut ? "timeout" : "error",
            offerCount: 0,
            durationMs: Math.round(performance.now() - started),
            message: timedOut
              ? `${provider.label} n'a pas répondu dans le délai de ${Math.round(deps.timeoutMs / 1000)} s.`
              : `${provider.label} est momentanément indisponible.`,
          },
        };
      } finally {
        clearTimeout(timer);
      }
    }),
  );

  const priced = results.flatMap((r) => r.offers.map((o) => priceOffer(o, deps.margin)));
  return {
    offers: sortOffers(mergeOffers(priced), "price"),
    statuses: results.map((r) => r.status),
  };
}
