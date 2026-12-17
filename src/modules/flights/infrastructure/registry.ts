import "server-only";
import type { MarginSettings } from "@/shared/money";
import { db, type Sql, type Tx } from "@/shared/db";
import { serverEnv } from "@/shared/env";
import type { FlightProvider, ProviderId, ProviderStatus } from "../domain/types";
import { createDemoProvider } from "./demo-provider";
import { createDuffelProvider } from "./duffel-provider";

export async function getMarginSettings(sql: Sql | Tx = db()): Promise<MarginSettings> {
  const [row] = await sql<{ margin_bp: number; margin_fixed_per_pax_cents: number }[]>`
    select margin_bp, margin_fixed_per_pax_cents from public.pricing_settings where id = 1`;
  if (!row) throw new Error("Paramètres de marge absents (migration 20261216220200 non appliquée ?)");
  return { marginBp: row.margin_bp, marginFixedPerPaxCents: row.margin_fixed_per_pax_cents };
}

/** Fournisseurs actifs. Duffel n'est interrogé que si un jeton de test est configuré. */
export function enabledProviders(): { providers: FlightProvider[]; disabled: ProviderStatus[] } {
  const env = serverEnv();
  const providers: FlightProvider[] = [];
  const disabled: ProviderStatus[] = [];
  if (env.DUFFEL_ACCESS_TOKEN) {
    providers.push(createDuffelProvider({ token: env.DUFFEL_ACCESS_TOKEN, timeoutMs: env.PROVIDER_TIMEOUT_MS }));
  } else {
    disabled.push({
      provider: "duffel",
      label: "Duffel",
      isDemo: false,
      outcome: "disabled",
      offerCount: 0,
      durationMs: 0,
      message: "Duffel n'est pas configuré sur cet environnement.",
    });
  }
  providers.push(createDemoProvider({ getMargin: () => getMarginSettings(), alongsideRealProvider: Boolean(env.DUFFEL_ACCESS_TOKEN) }));
  return { providers, disabled };
}

export function providerById(id: ProviderId): FlightProvider {
  const provider = enabledProviders().providers.find((p) => p.id === id);
  if (!provider) throw new Error(`Fournisseur ${id} indisponible`);
  return provider;
}
