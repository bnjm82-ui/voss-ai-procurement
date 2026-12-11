import { expect, test } from "@playwright/test";

// Projektabwicklung in der Offline-Demo: Nachträge, Rechnungen, Versicherungen, Vertragsunterzeichnung

test("Abwicklung: Nachtrag prüfen und freigeben, Rechnung prüfen, Unterzeichnung gesperrt", async ({ page }) => {
  const errs: string[] = [];
  page.on("pageerror", e => errs.push(e.message));
  await page.goto("/#/abwicklung");
  await expect(page.locator("#title")).toHaveText("Projektabwicklung");
  await expect(page.locator(".aw-k")).toHaveCount(4);

  // Nachtrag aufklappen: Prüfung und KI-Einschätzung, dann freigeben
  const erster = page.locator(".aw-item").first();
  await erster.locator(".aw-zeile").click();
  await expect(erster.locator(".aw-ki")).toContainText("KI-Einschätzung");
  await erster.locator('[data-ent="freigegeben"]').click();

  // Rechnung: Prüfrechnung mit Rückbehalt nach SIA 118
  await page.locator('[data-tab="rechnungen"]').first().click();
  await page.locator(".aw-item .aw-zeile").first().click();
  await expect(page.locator(".aw-det")).toContainText("Rückbehalt");

  // Versicherungen: Ampeln und Handlungsbedarf
  await page.locator('.aw-tabs [data-tab="versicherungen"]').click();
  await expect(page.locator(".aw-nwt")).toBeVisible();
  await expect(page.locator(".aw-warn")).toContainText("Handlungsbedarf");

  // Unterzeichnung: mindestens ein Vertrag gesperrt
  await page.locator('.aw-tabs [data-tab="unterzeichnung"]').click();
  await expect(page.getByText("Unterzeichnung gesperrt").first()).toBeVisible();

  // Rolle Einkauf: höhere Stufen nur mit Hinweis
  await page.locator('.aw-tabs [data-tab="nachtraege"]').click();
  await page.selectOption("#aw-rolle", "einkauf");
  await page.locator('[data-filter="alle"]').click();
  expect(errs).toEqual([]);
});
