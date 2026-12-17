import { describe, expect, it } from "vitest";
import { parseServerEnv } from "./env";

const base = { DATABASE_URL: "postgres://localhost/travel", GUEST_ACCESS_SECRET: "x".repeat(32) };
const keys = { STRIPE_SECRET_KEY: "sk_test_abc", STRIPE_WEBHOOK_SECRET: "whsec_abc", DUFFEL_ACCESS_TOKEN: "duffel_test_abc" };

describe("configuration serveur", () => {
  it("refuse les clés de production", () => {
    expect(() => parseServerEnv({ ...base, STRIPE_SECRET_KEY: "sk_live_abc" })).toThrow(/live refusée/);
    expect(() => parseServerEnv({ ...base, DUFFEL_ACCESS_TOKEN: "duffel_live_abc" })).toThrow(/live refusé/);
  });

  it("garde les clés de test par défaut", () => {
    expect(parseServerEnv({ ...base, ...keys })).toMatchObject(keys);
  });

  it("traite une variable vide comme absente (fichier .env.example copié tel quel)", () => {
    const env = parseServerEnv({ ...base, STRIPE_SECRET_KEY: "", STRIPE_WEBHOOK_SECRET: "", DUFFEL_ACCESS_TOKEN: "", APP_URL: "" });
    expect(env.STRIPE_SECRET_KEY).toBeUndefined();
    expect(env.DUFFEL_ACCESS_TOKEN).toBeUndefined();
    expect(env.APP_URL).toBe("http://localhost:3000");
  });

  it("FORCE_DEMO_PROVIDERS ignore Stripe et Duffel, même configurés", () => {
    const env = parseServerEnv({ ...base, ...keys, FORCE_DEMO_PROVIDERS: "true" });
    expect(env.STRIPE_SECRET_KEY).toBeUndefined();
    expect(env.STRIPE_WEBHOOK_SECRET).toBeUndefined();
    expect(env.DUFFEL_ACCESS_TOKEN).toBeUndefined();
  });
});
