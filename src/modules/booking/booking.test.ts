import { describe, expect, it } from "vitest";
import { ageError, ageOn, normalizePhone, travellersSchema } from "./domain/travellers";
import { decodeGuestToken, encodeGuestToken, GUEST_TOKEN_TTL_MS, withBooking } from "./infrastructure/guest-token";

const adult = { type: "adult" as const, title: "mr" as const, givenName: "Jean", familyName: "Dupont", bornOn: "1985-04-12" };
const contact = { email: "Jean.Dupont@Example.com", phone: "06 12 34 56 78" };

describe("voyageurs (R-RES-3)", () => {
  it("calcule l'âge en années révolues", () => {
    expect(ageOn("2015-01-16", "2027-01-15")).toBe(11);
    expect(ageOn("2015-01-15", "2027-01-15")).toBe(12);
  });

  it("vérifie l'âge selon le type de voyageur", () => {
    expect(ageError("adult", "2016-01-01", "2027-01-15", "2027-01-22")).toMatch(/12 ans/);
    expect(ageError("child", "2024-06-01", "2027-01-15", "2027-01-22")).toBeNull();
    expect(ageError("child", "2025-06-01", "2027-01-15", "2027-01-22")).toMatch(/2 à 11 ans/);
    // Un bébé qui a 2 ans pendant le séjour doit voyager comme enfant au retour
    expect(ageError("infant", "2025-01-20", "2027-01-15", "2027-01-22")).toMatch(/tout le voyage/);
    expect(ageError("infant", "2026-03-01", "2027-01-15", "2027-01-22")).toBeNull();
    expect(ageError("adult", "2027-02-01", "2027-01-15", "2027-01-22")).toMatch(/précéder/);
  });

  it("accepte les accents, refuse chiffres et caractères non latins", () => {
    const schema = travellersSchema(["adult"], "2027-01-15", "2027-01-22");
    expect(schema.safeParse({ passengers: [{ ...adult, givenName: "Hélène-Marie" }], contact }).success).toBe(true);
    expect(schema.safeParse({ passengers: [{ ...adult, givenName: "Jean2" }], contact }).success).toBe(false);
    expect(schema.safeParse({ passengers: [{ ...adult, familyName: "Иванов" }], contact }).success).toBe(false);
    expect(schema.safeParse({ passengers: [{ ...adult, familyName: "A".repeat(21) }], contact }).success).toBe(false);
  });

  it("impose le nombre et le type de voyageurs de l'offre, et pas plus de bébés que d'adultes", () => {
    const schema = travellersSchema(["adult", "infant", "infant"], "2027-01-15", "2027-01-22");
    const infant = { ...adult, type: "infant" as const, bornOn: "2026-05-01" };
    const result = schema.safeParse({ passengers: [adult, infant, infant], contact });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message)).toContain("Pas plus de bébés que d'adultes");
    expect(travellersSchema(["adult"], "2027-01-15", "2027-01-22").safeParse({ passengers: [adult, adult], contact }).success).toBe(false);
  });

  it("normalise l'email et le téléphone au format international", () => {
    const parsed = travellersSchema(["adult"], "2027-01-15", "2027-01-22").parse({ passengers: [adult], contact });
    expect(parsed.contact).toEqual({ email: "jean.dupont@example.com", phone: "+33612345678" });
    expect(normalizePhone("0044 20 7946 0958")).toBe("+442079460958");
    expect(travellersSchema(["adult"], "2027-01-15", "2027-01-22").safeParse({ passengers: [adult], contact: { ...contact, phone: "12" } }).success).toBe(false);
  });
});

describe("accès invité signé", () => {
  const secret = "s".repeat(40);
  const id = "8f1c1f0e-5f7a-4c39-9a51-3f0a2b7f0c11";

  it("relit un jeton valide", () => {
    expect(decodeGuestToken(encodeGuestToken([id], secret), secret)).toEqual([id]);
  });

  it("refuse un jeton altéré, signé avec une autre clé ou expiré", () => {
    const token = encodeGuestToken([id], secret, 0);
    const [data, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ b: [id, "autre"], exp: Date.now() + 1e9 })).toString("base64url");
    expect(decodeGuestToken(`${forged}.${sig}`, secret)).toEqual([]);
    expect(decodeGuestToken(encodeGuestToken([id], "x".repeat(40)), secret)).toEqual([]);
    expect(decodeGuestToken(token, secret, GUEST_TOKEN_TTL_MS + 1)).toEqual([]);
    expect(decodeGuestToken(`${data}`, secret)).toEqual([]);
    expect(decodeGuestToken(undefined, secret)).toEqual([]);
  });

  it("garde au plus 5 réservations, sans doublon", () => {
    let ids: string[] = [];
    for (const n of [1, 2, 3, 4, 5, 6, 3]) ids = withBooking(ids, `b${n}`);
    expect(ids).toEqual(["b2", "b4", "b5", "b6", "b3"]);
  });
});
