import { expect, test } from "@playwright/test";
import { signIn, visible } from "./support";

/** Espace entreprise (exercice 3) : approbation par le manager, plafond, cloisonnement entre entreprises. */

test("le manager approuve une demande de son équipe", async ({ page }) => {
  await signIn(page, "manager@horizon.example");
  await page.goto("/entreprise/demandes/DV-0002");
  await visible(page.getByRole("button", { name: "Approuver" })).click();
  await expect(page.getByText("Approuvée").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Approuver" }).filter({ visible: true })).toHaveCount(0);
});

test("au-delà de son plafond, le manager ne peut pas approuver", async ({ page }) => {
  await signIn(page, "manager@horizon.example");
  await page.goto("/entreprise/demandes/DV-0003");
  await expect(page.getByText(/dépasse votre plafond/).first()).toBeVisible();
  await expect(visible(page.getByRole("button", { name: "Approuver" }))).toBeDisabled();
});

test("une autre entreprise ne voit ni les demandes ni le back-office d'Atelier Horizon", async ({ page }) => {
  await signIn(page, "collaborateur@nordlys.example");
  await page.goto("/entreprise/demandes/DV-0002");
  await expect(page.getByText("Page introuvable")).toBeVisible();
  await expect(page.getByText("Atelier Horizon")).toHaveCount(0);

  await page.goto("/admin");
  await expect(page.getByText("Accès refusé").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Indicateurs d'encaissement" })).toHaveCount(0);
});
