import { expect, test } from "@playwright/test";
import { DEMO_PASSWORT } from "../../playwright.config";

// Serverbetrieb: Rechte je Rolle in der Übergabe
async function login(page: import("@playwright/test").Page, email: string) {
  await page.goto("/");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="passwort"]').fill(DEMO_PASSWORT);
  await page.locator('form button[type="submit"], form .btn.pri').first().click();
  await expect(page.locator("#nav")).toBeVisible();
}

test("Nur Lesen: Übergabe sichtbar, aber nicht bearbeitbar", async ({ page }) => {
  await login(page, "lesen@demo.voss.ai");
  await page.goto("/#/uebergabe");
  await expect(page.locator(".kpi").first()).toBeVisible();
  await expect(page.locator("[data-uebergeben]")).toBeDisabled();
  await expect(page.locator('[data-ab$=":nachtraege"]').first()).toBeDisabled();
  await page.goto("/#/co2");
  await expect(page.locator('[data-f="ziel_kg_m2a"]')).toBeDisabled();
});
