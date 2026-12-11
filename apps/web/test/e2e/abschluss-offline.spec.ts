import { expect, test, type Page } from "@playwright/test";

// Offline-Demo: Nachhaltigkeit und Übergabe (Daten im Browser)
function fehler(page: Page) {
  const errs: string[] = [];
  page.on("pageerror", e => errs.push(e.message));
  return errs;
}

test("Nachhaltigkeit: Alternative wählen senkt die Bilanz, Nachweis abhaken", async ({ page }) => {
  const errs = fehler(page);
  await page.goto("/#/co2");
  const kpi = page.locator(".kpi .v").first();
  await expect(kpi).toContainText("t");
  const vorher = await kpi.textContent();
  await page.locator('[data-var="281"]').click();
  await expect(kpi).not.toHaveText(vorher!);
  await page.locator('[data-np="minergie:definitiv:erledigt"]').click();
  await expect(page.locator('[data-np="minergie:definitiv:erledigt"]')).toHaveClass(/on/);
  // bleibt nach dem Neuladen erhalten
  await page.reload();
  await expect(page.locator('[data-np="minergie:definitiv:erledigt"]')).toHaveClass(/on/);
  expect(errs).toEqual([]);
});

test("Übergabe: Schlussabrechnung freigeben, Dokument hochladen, mit Vorbehalt übergeben, Dossier herunterladen", async ({ page }) => {
  const errs = fehler(page);
  await page.goto("/#/uebergabe");
  const knopf = page.locator("[data-frei]").first();
  const bkp = await knopf.getAttribute("data-frei");
  await knopf.click();
  await page.locator(".modal .btn.pri").click();
  await expect(page.locator(`[data-frei="${bkp}"]`)).toHaveCount(0);

  await page.locator('[data-reiter="unterlagen"]').click();
  await page.locator('[data-up="232:sina"]').setInputFiles({ name: "SiNa.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await expect(page.getByText("SiNa.pdf")).toBeVisible();

  await page.locator('[data-reiter="wartung"]').click();
  await expect(page.locator("[data-ics]")).toBeVisible();

  await page.locator("[data-uebergeben]").click();
  await page.locator(".modal textarea").fill("Brandschutz-Erklärung folgt bis Ende Monat");
  await page.locator(".modal .btn.pri").click();
  await expect(page.locator(".ab-bereit .stamp")).toContainText("Muster Immobilien AG");

  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("[data-dossier]").click()]);
  expect(dl.suggestedFilename()).toMatch(/^Ubergabedossier-.*\.zip$/);
  expect(errs).toEqual([]);
});
