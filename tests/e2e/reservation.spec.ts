import { expect, test } from "@playwright/test";
import { db, fillTraveller, searchUrl, toCents, visible } from "./support";

/**
 * Parcours client sans compte (exercice 1) et paiement par le simulateur (exercice 2).
 * Le marqueur @mobile rejoue le test aussi sur un écran de 390 px.
 */
test("@mobile réservation invité : le prix passe de 430 € à 495 €, le client accepte, paie et retrouve sa réservation", async ({ page }) => {
  const email = `invite.${test.info().project.name}@example.com`;

  await test.step("résultats triés du moins cher au plus cher", async () => {
    await page.goto(searchUrl("PAR", "LIS"));
    const cards = page.locator("article[aria-label]");
    await expect(cards.first()).toBeVisible();
    const prices = (await cards.evaluateAll((els) => els.map((el) => el.getAttribute("aria-label") ?? ""))).map(toCents);
    expect(prices.length).toBeGreaterThan(1);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  await test.step("étape 1 : l'offre affichée à 430 €", async () => {
    const card = page.locator("article").filter({ hasText: "X1 430" });
    await expect(card).toHaveAttribute("aria-label", /430,00/);
    await card.getByRole("link", { name: /Sélectionner/ }).click();
    await expect(page).toHaveURL(/\/reservation\/offre\//);
    await expect(page.getByText(/Étape 1 sur 5/).first()).toBeAttached();
    await visible(page.getByRole("button", { name: /Continuer/ })).click();
  });

  let reference = "";
  await test.step("étape 2 : voyageurs, avec contrôle des champs", async () => {
    await expect(page).toHaveURL(/\/voyageurs/);
    reference = page.url().match(/RES-\d+/)![0];
    await visible(page.getByRole("button", { name: /Continuer vers la vérification/ })).click();
    await expect(page.getByRole("alert").first()).toBeVisible();
    await fillTraveller(page, { title: "M.", first: "Jean", last: "Dupont", email });
    await visible(page.getByRole("button", { name: /Continuer vers la vérification/ })).click();
  });

  await test.step("étape 3 : la compagnie annonce 495 €, le client est prévenu et accepte", async () => {
    await expect(page).toHaveURL(/\/verification/);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("430");
    await expect(dialog).toContainText("495");
    // Rien n'est payable tant que le nouveau prix n'est pas accepté.
    expect(await db`select count(*)::int as n from payments p join bookings b on b.id = p.booking_id where b.reference = ${reference}`)
      .toEqual([{ n: 0 }]);
    await dialog.getByRole("button", { name: /Accepter/ }).click();
    await expect(page.getByText("Tarif confirmé par la compagnie").first()).toBeVisible();
    const pay = visible(page.getByRole("button", { name: /^Payer/ }));
    await expect(pay).toContainText("495,00");
    // Les saisies de l'étape 2 sont conservées.
    await expect(page.getByText("Jean Dupont").first()).toBeAttached();
    const [booking] = await db`select amount_cents from bookings where reference = ${reference}`;
    expect(booking!.amount_cents).toBe(49_500);
    await pay.click();
  });

  await test.step("étapes 4 et 5 : paiement accepté, réservation confirmée", async () => {
    await expect(page).toHaveURL(/paiement-simule/);
    await visible(page.getByRole("button", { name: "Simuler un paiement accepté" })).click();
    await expect(page).toHaveURL(/confirmation/);
    await expect(page.getByText("Votre réservation est confirmée")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(reference).first()).toBeVisible();
    const [paid] = await db`
      select b.status, p.amount_cents from bookings b join payments p on p.booking_id = b.id and p.status = 'succeeded'
      where b.reference = ${reference}`;
    expect(paid!.amount_cents).toBe(49_500);
    expect(["paid", "confirmed"]).toContain(paid!.status);
  });

  await test.step("la réservation se retrouve avec la référence et l'email, pas avec un autre email", async () => {
    await page.goto("/ma-reservation");
    await page.getByLabel("Référence de réservation").fill(reference);
    await page.getByLabel("Email utilisé pour la réservation").fill("quelqu.un@example.com");
    await page.getByRole("button", { name: "Retrouver ma réservation" }).click();
    await expect(page.getByRole("alert").first()).toBeVisible();
    await expect(page).toHaveURL(/\/ma-reservation/);
    await page.getByLabel("Email utilisé pour la réservation").fill(email);
    await page.getByRole("button", { name: "Retrouver ma réservation" }).click();
    await expect(page).toHaveURL(new RegExp(reference));
    await expect(page.getByText("Jean Dupont").first()).toBeVisible();
  });
});

test("vol complet à la vérification, puis paiement refusé et réessayé : les saisies sont conservées", async ({ page }) => {
  await page.goto(searchUrl("PAR", "ROM"));
  await page.locator("article").filter({ hasText: "X2 412" }).getByRole("link", { name: /Sélectionner/ }).click();
  await visible(page.getByRole("button", { name: /Continuer/ })).click();
  await expect(page).toHaveURL(/\/voyageurs/);
  await fillTraveller(page, { title: "Mme", first: "Claire", last: "Martin", email: "claire.martin@example.com" });
  await visible(page.getByRole("button", { name: /Continuer vers la vérification/ })).click();

  await expect(page.getByText("Ce vol n'est plus disponible")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Payer/ }).filter({ visible: true })).toHaveCount(0);

  await visible(page.getByRole("button", { name: "Voir d'autres vols" })).click();
  await expect(page).toHaveURL(/\/vols\?/);
  await page.locator("article").filter({ hasNotText: "X2 412" }).first().getByRole("link", { name: /Sélectionner/ }).click();
  await visible(page.getByRole("button", { name: /Continuer/ })).click();
  await expect(page.getByText("Vos informations ont été conservées")).toBeVisible();
  await expect(visible(page.getByLabel("Prénom"))).toHaveValue("Claire");
  await visible(page.getByRole("button", { name: /Continuer vers la vérification/ })).click();

  await visible(page.getByRole("button", { name: /^Payer/ })).click();
  await visible(page.getByRole("button", { name: /Simuler un refus/ })).click();
  await expect(page.getByText("Le paiement a été refusé").first()).toBeVisible({ timeout: 30_000 });

  await visible(page.getByRole("link", { name: "Réessayer le paiement" })).click();
  await expect(page).toHaveURL(/\/verification/);
  await visible(page.getByRole("button", { name: /^Payer/ })).click();
  await visible(page.getByRole("button", { name: "Simuler un paiement accepté" })).click();
  await expect(page.getByText("Votre réservation est confirmée")).toBeVisible({ timeout: 30_000 });
});
