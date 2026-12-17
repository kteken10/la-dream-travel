import { expect, test } from "@playwright/test";
import { db, signIn, toCents, visible } from "./support";

/** Back-office de l'agence (exercice 2) : accès, indicateurs, remboursement et avoir. */

test("le back-office n'est pas accessible sans connexion", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/connexion/);
});

test("les trois indicateurs s'équilibrent : total = encaissé + reste à encaisser − trop-perçu", async ({ page }) => {
  await signIn(page, "admin@ladream.example", "/admin");
  const kpis = page.getByRole("region", { name: "Indicateurs d'encaissement" });
  const tile = (label: string) => kpis.getByText(label, { exact: true }).locator("xpath=following-sibling::p[1]");
  const total = toCents(await tile("Montant total des réservations").innerText());
  const collected = toCents(await tile("Montant encaissé").innerText());
  const remaining = toCents(await tile("Reste à encaisser").innerText());
  const overpaidNote = await kpis.getByText(/de trop-perçu/).allInnerTexts();
  const overpaid = overpaidNote.length ? toCents(overpaidNote[0]!) : 0;

  expect(total).toBeGreaterThan(0);
  expect(collected + remaining - overpaid).toBe(total);
  // Le tableau par statut retombe sur le même total.
  const totalRow = page.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "Total", exact: true }) });
  expect(toCents(await totalRow.getByRole("cell").last().innerText())).toBe(total);
});

test("un remboursement partiel émet un avoir lié à la facture", async ({ page }) => {
  const [paid] = await db<{ reference: string }[]>`
    select b.reference from bookings b
    where b.status in ('paid', 'confirmed') and b.amount_cents >= 5000
      and exists (select 1 from invoices i where i.booking_id = b.id)
      and not exists (select 1 from refunds r where r.booking_id = b.id)
    order by b.reference limit 1`;
  expect(paid, "une réservation payée et facturée dans les données de démo").toBeTruthy();

  await signIn(page, "admin@ladream.example", "/admin");
  await page.goto(`/admin/reservations/${paid!.reference}`);
  await visible(page.getByRole("button", { name: "Rembourser" })).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Montant à rembourser").fill("20");
  await dialog.getByLabel("Motif").fill("Bagage en soute non fourni par la compagnie");
  await dialog.getByRole("button", { name: /^Rembourser/ }).click();

  await expect(page.getByRole("link", { name: /^AV-/ }).first()).toBeVisible();
  const [refund] = await db`
    select r.status, r.amount_cents from refunds r join bookings b on b.id = r.booking_id where b.reference = ${paid!.reference}`;
  expect(refund).toMatchObject({ status: "succeeded", amount_cents: 2000 });
});
