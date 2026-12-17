import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { colorGroups } from "./tokens";

/**
 * Contrastes du design system (WCAG 2.2) : lus directement dans globals.css,
 * pour qu'un changement de couleur qui dégrade la lisibilité casse le test.
 */
const css = readFileSync(path.resolve(import.meta.dirname, "../app/globals.css"), "utf8");

function token(name: string): string {
  const match = new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`).exec(css);
  if (!match) throw new Error(`Jeton --color-${name} introuvable`);
  return match[1]!;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(fg: string, bg: string): number {
  const [a, b] = [luminance(token(fg)), luminance(token(bg))].sort((x, y) => y - x);
  return (a! + 0.05) / (b! + 0.05);
}

describe("contrastes du design system", () => {
  it.each([
    ["ink", "canvas"],
    ["ink", "surface"],
    ["ink", "subtle"],
  ])("texte principal %s sur %s ≥ 7:1 (AAA)", (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(7);
  });

  it.each([
    ["ink-2", "surface"],
    ["ink-2", "canvas"],
    ["ink-2", "subtle"],
    ["ink-3", "surface"],
    ["ink-3", "canvas"],
    ["ink-3", "subtle"],
    ["accent", "surface"],
    ["accent", "canvas"],
    ["white", "accent"],
    ["white", "accent-hover"],
    ["white", "ink"],
    ["white", "danger"],
    ["accent-ink", "accent-soft"],
    ["success", "success-soft"],
    ["warning", "warning-soft"],
    ["danger", "danger-soft"],
    ["info", "info-soft"],
    ["sky-ink", "surface"],
    ["sky-ink", "sky-soft"],
    ["sky-ink", "subtle"],
    ["sun-ink", "surface"],
    ["sun-ink", "sun-soft"],
    ["accent", "sun"],
    ["accent", "sky-soft"],
    ["accent-ink", "accent-tint"],
    ["success", "surface"],
    ["warning", "surface"],
    ["danger", "surface"],
  ])("texte %s sur %s ≥ 4,5:1 (AA)", (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("le ciel de la marque ne suffit pas pour du texte : il reste réservé aux repères", () => {
    // Garde-fou documenté : le blanc sur ciel (bouton du site officiel) n'atteint pas 3:1.
    expect(contrast("white", "sky")).toBeLessThan(3);
    expect(contrast("sky", "surface")).toBeLessThan(4.5);
  });

  it("le contour renforcé reste perceptible sur la surface (≥ 1,5:1)", () => {
    expect(contrast("line-strong", "surface")).toBeGreaterThanOrEqual(1.5);
  });
});

describe("page de référence du design system", () => {
  it.each(colorGroups.flatMap((g) => g.tokens).map((t) => [t.name, t.hex]))("%s affiche la valeur de globals.css", (name, hex) => {
    expect(token(name).toLowerCase()).toBe(hex);
  });
});
