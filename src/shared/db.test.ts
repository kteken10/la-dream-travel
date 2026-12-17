import { afterEach, describe, expect, it, vi } from "vitest";

// Pool jamais connecté : postgres.js n'ouvre de connexion qu'à la première requête.
process.env.DATABASE_URL = "postgres://postgres@127.0.0.1:1/aucune";
process.env.GUEST_ACCESS_SECRET ??= "x".repeat(32);
const { db } = await import("./db");

describe("pool de connexions après une période d'inactivité", () => {
  afterEach(() => vi.restoreAllMocks());

  const at = (ms: number) => vi.spyOn(performance, "now").mockReturnValue(ms);

  it("réutilise le pool tant que les appels se suivent", () => {
    at(1_000_000);
    const first = db();
    at(1_015_000);
    expect(db()).toBe(first);
    at(1_030_000); // 15 s après le dernier usage, pas après le premier
    expect(db()).toBe(first);
  });

  it("ouvre un nouveau pool après plus de 20 s sans usage, et ferme l'ancien sans couper ses transactions", () => {
    at(2_000_000);
    const old = db();
    const end = vi.spyOn(old, "end");
    at(2_021_000);
    const fresh = db();
    expect(fresh).not.toBe(old);
    expect(end).toHaveBeenCalledWith({ timeout: 30 });
    at(2_022_000);
    expect(db()).toBe(fresh);
  });
});
