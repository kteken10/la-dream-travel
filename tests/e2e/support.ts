import { expect, type Locator, type Page } from "@playwright/test";
import postgres from "postgres";
import { DEMO_PASSWORD } from "../../src/content/demo-accounts";
import { E2E_DATABASE_URL } from "./env";

/** Accès direct à la base de test, pour vérifier ce que l'interface ne montre pas (et choisir des données stables). */
export const db = postgres(E2E_DATABASE_URL, { max: 2, onnotice: () => {} });

/** Date au format AAAA-MM-JJ, à `days` jours d'aujourd'hui : les tests restent valables quel que soit le jour. */
export function isoInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function searchUrl(from: string, to: string) {
  return `/vols?de=${from}&a=${to}&aller=${isoInDays(30)}&ret=${isoInDays(37)}&adt=1&enf=0&bb=0&cabine=economy`;
}

/** « 1 234,56 € » → 123456 (centimes). */
export function toCents(text: string): number {
  const match = text.replace(/[\s  ]/g, "").match(/(-?\d+)(?:,(\d{2}))?€/);
  if (!match) throw new Error(`Montant introuvable dans « ${text} »`);
  return Number(match[1]) * 100 + Number(match[2] ?? 0) * Math.sign(Number(match[1]) || 1);
}

/** Les mises en page ordinateur et mobile coexistent parfois dans le DOM : on vise l'élément visible. */
export const visible = (locator: Locator) => locator.filter({ visible: true }).first();

export async function signIn(page: Page, email: string, next?: string) {
  await page.goto(next ? `/connexion?suite=${encodeURIComponent(next)}` : "/connexion");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).not.toHaveURL(/\/connexion/);
}

/** Remplit l'étape « Voyageurs » pour un adulte. */
export async function fillTraveller(page: Page, t: { title: "M." | "Mme"; first: string; last: string; email: string }) {
  await visible(page.getByRole("radio", { name: t.title, exact: true })).click();
  await visible(page.getByLabel("Prénom")).fill(t.first);
  await visible(page.getByLabel("Nom", { exact: true })).fill(t.last);
  await visible(page.getByLabel("Date de naissance")).fill("1985-04-12");
  await visible(page.getByLabel("Email")).fill(t.email);
  await visible(page.getByLabel("Téléphone")).fill("06 12 34 56 78");
}
