import { expect, test, type Page } from "@playwright/test";

// Offline-Demo: ohne Server läuft das Cockpit wie bisher mit dem fiktiven Referenzszenario

/** Sammelt Laufzeitfehler, damit jeder Test sicherstellt, dass die Ansicht fehlerfrei lädt. */
function fehler(page: Page) {
  const errs: string[] = [];
  page.on("pageerror", e => errs.push(e.message));
  page.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
  return errs;
}

const ANSICHTEN = ["home", "flow", "port", "bieter", "bim", "kpi", "data"];

for (const v of ANSICHTEN) {
  test(`Ansicht ${v} lädt ohne Fehler`, async ({ page }) => {
    const errs = fehler(page);
    await page.goto(`/#/${v}`);
    await expect(page.locator("#title")).not.toBeEmpty();
    await expect(page.locator("#view")).not.toBeEmpty();
    expect(errs).toEqual([]);
  });
}

test("Gebäudemodell 3D rendert", async ({ page }) => {
  const errs = fehler(page);
  await page.goto("/#/bim?tab=3d");
  await expect(page.locator("#view canvas")).toBeVisible();
  expect(errs).toEqual([]);
});

test("Geführter Ablauf: Agenten laufen, Freigabe wird protokolliert", async ({ page }) => {
  const errs = fehler(page);
  await page.goto("/#/flow?k=281&s=1");
  await page.locator("#run").click();
  await expect(page.locator("#log")).toContainText("Alle Agenten fertig", { timeout: 15_000 });
  await page.goto("/#/flow?k=281&s=2&ran=1");
  await page.locator("#approve").click();
  await expect(page.locator("#view")).toContainText(/Freigegeben|Autonom vergeben/);
  expect(errs).toEqual([]);
});

test("CSV-Import: Bieterliste wird übernommen und bösartige Inhalte werden nicht ausgeführt", async ({ page }) => {
  const errs = fehler(page);
  await page.goto("/#/data");
  const csv = "Firma;Ort;BKP;Bewertung\n<img src=x onerror=window.__xss=1>;Bern;281 <img src=x onerror=window.__xss=2>;9\nMuster AG;Zürich;281;4,5\n";
  await page.locator('input[type=file][data-kind=bieter]').setInputFiles({ name: "bieter.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.locator("#dmsg")).toContainText("2 Bieter importiert");
  await page.goto("/#/bieter");
  await expect(page.locator("#view")).toContainText("Muster AG");
  await page.goto("/#/flow?k=281&s=1");
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as any).__xss)).toBeUndefined();
  expect(errs).toEqual([]);
});

test("Landingpage: startet ohne Adresse und führt ins Cockpit", async ({ page }) => {
  const errs = fehler(page);
  await page.goto("/");
  await expect(page.locator("#landing h1")).toContainText("Bauprojekte beschaffen");
  await expect(page.locator("#landing .tour .scene.on")).toBeVisible();
  await page.locator("#landing .aud a[href*='rolle=investor']").first().click();
  await expect(page.locator("#view h2")).toContainText("Kostenstabilität");
  await expect(page.locator("body")).not.toHaveClass(/landing/);
  expect(errs).toEqual([]);
});

for (const rolle of ["investor", "bauherr", "planer", "gu", "einkauf"]) {
  test(`Übersicht für Rolle ${rolle} lädt ohne Fehler`, async ({ page }) => {
    const errs = fehler(page);
    await page.goto(`/#/home?rolle=${rolle}`);
    await expect(page.locator(`.rollen button[data-rolle=${rolle}]`)).toHaveClass(/on/);
    await expect(page.locator(".brief .txt")).not.toBeEmpty();
    expect(errs).toEqual([]);
  });
}

test("Frag das Projekt: Antwort mit Rechenweg und Quellen", async ({ page }) => {
  const errs = fehler(page);
  await page.goto("/#/home");
  await page.locator(".top .askbtn").click();
  await page.locator("#askq").fill("Was ist mit BKP 221?");
  await page.locator("#askq").press("Enter");
  await expect(page.locator("#atext")).toContainText("BKP 221", { timeout: 5000 });
  await expect(page.locator(".ans .why li").first()).toBeVisible();
  await expect(page.locator(".ans .meta a.chip").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".askov")).toHaveCount(0);
  expect(errs).toEqual([]);
});
