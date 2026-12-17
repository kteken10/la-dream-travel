import { describe, expect, it } from "vitest";
import { computeMargin, decimalToCents, formatMoney, moneyParts, providerPriceForTotal } from "./money";

const nbsp = (s: string) => s.replace(/[  ]/g, " ");

describe("formatMoney", () => {
  it("formate en euros, à la française", () => {
    expect(nbsp(formatMoney(49_500))).toBe("495,00 €");
    expect(nbsp(formatMoney(123_456))).toBe("1 234,56 €");
    expect(nbsp(formatMoney(43_000, { compact: true }))).toBe("430 €");
    expect(nbsp(formatMoney(43_050, { compact: true }))).toBe("430,50 €");
  });

  it("refuse un montant non entier", () => {
    expect(() => formatMoney(12.5)).toThrow();
  });
});

describe("moneyParts", () => {
  it("sépare les euros des centimes pour l'affichage", () => {
    expect({ ...moneyParts(100_230), whole: nbsp(moneyParts(100_230).whole) }).toEqual({ whole: "1 002", fraction: "30" });
    expect(moneyParts(49_500)).toEqual({ whole: "495", fraction: null });
    expect(moneyParts(68_415)).toEqual({ whole: "684", fraction: "15" });
  });
});

describe("decimalToCents", () => {
  it("convertit sans erreur de flottant", () => {
    expect(decimalToCents("45.00")).toBe(4_500);
    expect(decimalToCents("0.29")).toBe(29);
    expect(decimalToCents("1234.5")).toBe(123_450);
    expect(decimalToCents("19.99")).toBe(1_999);
  });

  it("refuse un format invalide", () => {
    expect(() => decimalToCents("12,50")).toThrow();
    expect(() => decimalToCents("1.234")).toThrow();
  });
});

describe("computeMargin", () => {
  const settings = { marginBp: 500, marginFixedPerPaxCents: 900 };

  it("additionne le pourcentage (arrondi au centime supérieur) et le fixe par voyageur", () => {
    // 5 % de 400,00 € = 20,00 € ; + 9 € × 1
    expect(computeMargin(40_000, 1, settings)).toBe(2_900);
    // 5 % de 333,33 € = 16,6665 € → 16,67 € ; + 9 € × 2
    expect(computeMargin(33_333, 2, settings)).toBe(1_667 + 1_800);
  });

  it("accepte une marge nulle", () => {
    expect(computeMargin(10_000, 3, { marginBp: 0, marginFixedPerPaxCents: 0 })).toBe(0);
  });
});

describe("providerPriceForTotal", () => {
  it.each([
    [{ marginBp: 500, marginFixedPerPaxCents: 900 }, 43_000],
    [{ marginBp: 500, marginFixedPerPaxCents: 900 }, 49_500],
    [{ marginBp: 1200, marginFixedPerPaxCents: 0 }, 43_000],
    [{ marginBp: 0, marginFixedPerPaxCents: 1500 }, 49_500],
  ])("retrouve un prix fournisseur qui donne exactement le total (%o, %i)", (settings, total) => {
    const provider = providerPriceForTotal(total, 1, settings);
    expect(provider).not.toBeNull();
    expect(provider! + computeMargin(provider!, 1, settings)).toBe(total);
  });
});
