import { expect, test, type Page } from "@playwright/test";

// Offline-Demo: ohne Server läuft das Cockpit wie bisher mit dem fiktiven Referenzszenario

/** Sammelt Laufzeitfehler, damit jeder Test sicherstellt, dass die Ansicht fehlerfrei lädt. */
function fehler(page: Page) {
  const errs: string[] = [];
  page.on("pageerror", e => errs.push(e.message));
  page.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
  return errs;
}

const ANSICHTEN = ["home", "flow", "freigaben", "port", "bieter", "bim", "planung", "kpi", "data"];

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

test.describe("Desktop-App (Tauri) Startseite", () => {
  test.beforeEach(async ({ page }) => { await page.addInitScript(() => { (window as any).__TAURI_INTERNALS__ = {}; (window as any).__VOSS_DESKTOP_TEST__ = true; }); });

  test("prüft die Serveradresse und verbindet nur über HTTPS", async ({ page }) => {
    const errs = fehler(page);
    await page.route("https://voss.example.ch/**", r => r.fulfill({ contentType: "text/html", body: "<h1>Server der Firma</h1>" }));
    await page.goto("/");
    await expect(page.locator("#desktopform h1")).toHaveText("Verbinden");
    await page.getByRole("button", { name: "Verbinden" }).click();
    await expect(page.locator("#desktoperr")).toContainText("Adresse des Servers");
    await page.getByLabel("Server").fill("http://voss.example.ch");
    await page.getByRole("button", { name: "Verbinden" }).click();
    await expect(page.locator("#desktoperr")).toContainText("nur HTTPS");
    await page.getByLabel("Server").fill("voss.example.ch/irgendwo");
    await page.getByRole("button", { name: "Verbinden" }).click();
    await expect(page).toHaveURL("https://voss.example.ch/");
    await expect(page.locator("h1")).toHaveText("Server der Firma");
    expect(errs).toEqual([]);
  });

  test("Offline-Demo startet das Cockpit und bleibt gewählt; Server wechseln zeigt die Startseite", async ({ page }) => {
    const errs = fehler(page);
    await page.goto("/");
    await page.getByRole("button", { name: "Offline-Demo ohne Server" }).click();
    await expect(page.locator("#view")).toContainText("Business-Apartments");
    await page.reload();
    await expect(page.locator("#view")).toContainText("Business-Apartments");
    await expect(page.locator("#desktopform")).toHaveCount(0);
    await page.goto("/?wahl=1");
    await expect(page.locator("#desktopform")).toBeVisible();
    expect(errs).toEqual([]);
  });
});

test("Offline-Demo zeigt keine Verwaltung", async ({ page }) => {
  await page.goto("/#/home");
  await expect(page.locator("#nav")).toContainText("Übersicht");
  await expect(page.locator('#nav a[href="#/admin"]')).toHaveCount(0);
});

test.describe("Handy-App (PWA)", () => {
  test("Manifest mit PNG-Symbolen und iPhone-Symbol sind erreichbar", async ({ page, request }) => {
    await page.goto("/");
    const m = await (await request.get("/manifest.webmanifest")).json();
    expect(m.display).toBe("standalone");
    for (const i of m.icons) expect((await request.get("/" + i.src)).ok(), i.src).toBe(true);
    expect(m.icons.some((i: { purpose: string }) => i.purpose === "maskable")).toBe(true);
    const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
    expect((await request.get("/" + apple)).ok()).toBe(true);
  });

  test("startet nach dem ersten Besuch auch ohne Netz", async ({ page, context }) => {
    await page.goto("/#/home");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await context.setOffline(true);
    await page.goto("/#/bim");
    await expect(page.locator("#title")).not.toBeEmpty();
    await expect(page.locator("#view")).not.toBeEmpty();
    await context.setOffline(false);
  });
});

test.describe("Hilfe & Support", () => {
  test("Hilfe-Center: Suche, Artikel, Status und Support in der Offline-Demo", async ({ page }) => {
    const errs = fehler(page);
    await page.goto("/#/hilfe");
    await expect(page.locator('#nav a[href="#/hilfe"]')).toContainText("Hilfe & Support");
    await page.locator("#hsuche").fill("Prüfprotokoll");
    await expect(page.locator("#htreffer .hl-art").first()).toContainText("Das Prüfprotokoll");
    await page.locator("#hsuche").fill("gibtesnicht");
    await expect(page.locator("#htreffer")).toContainText("Nichts gefunden");
    // Funktionen des Firmenbetriebs erscheinen in der Demo nicht in der Liste
    await page.locator("#hsuche").fill("");
    await expect(page.locator('#htreffer a[href="#/hilfe?a=einrichtung"]')).toHaveCount(0);
    await page.goto("/#/hilfe?a=sla");
    await expect(page.locator(".entwurf")).toContainText("Entwurf, nicht verbindlich");
    await page.goto("/#/status");
    await expect(page.locator("#stliste")).toContainText("Offline-Demo");
    await page.goto("/#/support");
    await expect(page.locator("#view")).toContainText("In der Offline-Demo werden keine Anfragen verschickt");
    await expect(page.locator("#view .kontakt").first()).toContainText("Support-E-Mail folgt");
    expect(errs).toEqual([]);
  });

  test("Produkt-Tour führt durch die Bereiche und lässt sich mit Esc beenden", async ({ page }) => {
    const errs = fehler(page);
    await page.goto("/#/hilfe");
    await page.locator(".hl-seite [data-tour]").click();
    await expect(page.locator(".vt-karte h3")).toHaveText("Übersicht");
    await expect(page.locator(".vt-karte")).toContainText("1 von");
    await page.locator(".vt-karte").getByRole("button", { name: "Weiter" }).click();
    await expect(page.locator(".vt-karte h3")).toHaveText("Live-Ablauf");
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator(".vt-karte h3")).toHaveText("Übersicht");
    await page.keyboard.press("Escape");
    await expect(page.locator(".vt-tour")).toHaveCount(0);
    expect(errs).toEqual([]);
  });

  test("Hilfe und Tour funktionieren auf dem Handy", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); const errs = fehler(page);
    await page.goto("/#/hilfe");
    await expect(page.locator("#hsuche")).toBeVisible();
    await page.locator(".hl-seite [data-tour]").click();
    await expect(page.locator(".vt-karte")).toBeVisible();
    const k = await page.locator(".vt-karte").boundingBox();
    expect(k!.x).toBeGreaterThanOrEqual(0);
    expect(k!.x + k!.width).toBeLessThanOrEqual(390);
    await page.locator(".vt-karte").getByRole("button", { name: "Beenden" }).click();
    await ctx.close();
    expect(errs).toEqual([]);
  });
});

test("Freigaben per Handy (Demo): Stufen je Rolle, Freigeben mit simulierter Bestätigung, Ablehnen nur mit Begründung", async ({ page }) => {
  const errs = fehler(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/freigaben");
  await expect(page.locator(".hb-oben h2")).toContainText("Freigaben warten auf Sie");
  // Einkauf darf nur Stufe A
  await page.locator("#hb-rolle").selectOption("einkauf");
  await page.locator("[data-f=alle]").click();
  await expect(page.locator(".hb-karte").filter({ hasText: "Stufe C" }).first()).toContainText("darf hier nicht entscheiden");
  await page.locator("#hb-rolle").selectOption("geschaeftsleitung");
  await page.locator("[data-f=mir]").click();
  const erste = page.locator(".hb-karte").first(), bkp = (await erste.locator(".hb-titel b").innerText()).match(/BKP (\S+)/)![1]!;
  await erste.locator("[data-art=freigabe]").click();
  await page.locator(".hb-sheet button.ok").click();
  await page.locator(".hb-sheet [data-pk]").click();
  await expect(page.locator(".toast").filter({ hasText: `BKP ${bkp} freigegeben` })).toBeVisible();
  await page.locator("[data-f=erledigt]").click();
  await expect(page.locator(".hb-liste")).toContainText(`BKP ${bkp} freigegeben`);
  await expect(page.locator(".hb-liste")).toContainText("Face ID / Fingerabdruck (Simulation)");
  // Ablehnen: Begründung ist Pflicht
  await page.locator("[data-f=mir]").click();
  await page.locator(".hb-karte").first().locator("[data-art=ablehnen]").click();
  await page.locator(".hb-sheet button.bad").click();
  await expect(page.locator(".hb-sheet")).toBeVisible();
  await page.locator(".hb-sheet textarea").fill("Preis zu hoch");
  await page.locator(".hb-sheet button.bad").click();
  await page.locator(".hb-sheet [data-pk]").click();
  await expect(page.locator(".toast").last()).toContainText("Abgelehnt");
  // Entscheid ist im Cockpit (Live-Ablauf) sichtbar
  await page.goto(`/#/flow?k=${bkp}&s=2&ran=1`);
  await expect(page.locator("#view")).toContainText("per Handy, Demo");
  // Push-Mitteilung simuliert
  await page.goto("/#/freigaben");
  await page.locator("#hb-pushdemo").click();
  await expect(page.locator(".hb-push")).toContainText("Freigabe wartet", { timeout: 6000 });
  expect(errs).toEqual([]);
});

test("Planung: Revision freigeben (Vier-Augen-Prinzip) und Kostenschätzung nach eBKP-H aus dem Beispielmodell", async ({ page }) => {
  const errs = fehler(page);
  await page.goto("/#/planung");
  await expect(page.locator("#plhost")).toContainText("Planregister");
  await expect(page.locator(".pl-reg")).toContainText("ARC-201");
  // ARC-201 Index C wartet auf die Bauherrschaft (Stufe A, CHF 15'100): als Einkauf freigeben
  await page.locator("#plperson").selectOption("ek");
  const zeile = page.locator(".pl-offen", { hasText: "ARC-201" });
  await zeile.getByRole("button", { name: "Freigeben" }).click();
  await page.locator(".modal textarea").fill("passt");
  await page.locator(".modal .btn.pri").click();
  await expect(page.locator(".toast")).toContainText("Freigabe gespeichert");
  await expect(page.locator(".pl-reg tr", { hasText: "ARC-201" })).toContainText("Eva Kaufmann");
  // HLKS-301 Index B: Kostenfolge über CHF 100'000 → Stufe B; erst Planung
  await page.locator("#plperson").selectOption("nb");
  await page.locator(".pl-offen", { hasText: "HLKS-301" }).getByRole("button", { name: "Geprüft, freigeben" }).click();
  await page.locator(".modal .btn.pri").click();
  await page.locator("#plperson").selectOption("nb");
  await expect(page.locator(".pl-offen", { hasText: "HLKS-301" })).toContainText("Stufe B");
  await expect(page.locator(".pl-offen", { hasText: "HLKS-301" })).toContainText("Sie dürfen diesen Schritt nicht freigeben");

  await page.locator("#pltabs [data-pt=kosten]").click();
  await page.locator("#plbeispiel").click();
  await expect(page.locator(".pl-ebkp")).toContainText("Wandkonstruktion", { timeout: 20_000 });
  await expect(page.locator(".pl-ebkp")).toContainText("Element in Aussenwand");
  await expect(page.locator(".pl-ebkp")).toContainText("Total inkl. MWST");
  const total = await page.locator(".pl-ebkp .pl-summe").last().innerText();
  await page.locator("[data-kw='E03-fenster']").fill("5000");
  await page.locator("[data-kw='E03-fenster']").dispatchEvent("change");
  await expect(page.locator(".pl-ebkp .pl-summe").last()).not.toHaveText(total);
  expect(errs).toEqual([]);
});

test("Bieterprüfung: Bonität und Performance in Bieterliste, Bieterblatt und Preisspiegel", async ({ page }) => {
  const errs = fehler(page);
  await page.goto("/#/bieter");
  await expect(page.locator("#view thead")).toContainText("Bonität");
  await expect(page.locator("#view thead")).toContainText("Performance");
  await page.locator("tr[data-bieter]").first().click();
  const blatt = page.locator(".pk-blatt");
  await expect(blatt).toContainText("Bonität");
  await expect(blatt).toContainText("Termintreue");
  await expect(blatt.locator(".pk-score")).toContainText("/ 100");
  const vorher = await blatt.locator(".pk-gesamt small").textContent();
  await blatt.locator(".pk-neu summary").click();
  await blatt.locator("input[name=auftragswert_chf]").fill("150000");
  await blatt.locator("select[name=termintreue]").selectOption("1");
  await blatt.getByRole("button", { name: "Bewertung speichern" }).click();
  await expect(page.locator(".pk-blatt .pk-gesamt small")).not.toHaveText(vorher!);
  await page.locator(".pk-blatt [data-x]").click();
  await page.goto("/#/flow?k=281&s=1&ran=1");
  await expect(page.locator("#bids")).toContainText("Performance (Qualitätsnote)");
  await page.goto("/#/flow?k=281&s=2&ran=1");
  await expect(page.locator(".reco .tag.ampel")).toBeVisible();
  await expect(page.locator(".quellen")).toContainText("Bieterprüfung");
  expect(errs).toEqual([]);
});

test("Finanzen: Prognose, Tranche beantragen, Bericht ausstellen, Datenraum", async ({ page }) => {
  const errs = fehler(page);
  await page.addInitScript(() => { window.print = () => {}; });
  await page.goto("/#/finanzen");
  await expect(page.locator("#title")).toHaveText("Finanzen");
  await expect(page.locator(".fz-kacheln .xk")).toHaveCount(5);
  await expect(page.locator(".fz-tab tbody tr").first()).toBeVisible();
  await page.click("[data-fztab=kredit]");
  await page.check('[data-nw="1:vergaben"]');
  await expect(page.locator("[data-beantragen='1']")).toBeVisible();
  await page.click("[data-beantragen='1']");
  await page.click(".modal .btn.pri");
  await expect(page.locator(".fz-tr").first()).toHaveClass(/beantragt/);
  await page.click("[data-fztab=bericht]");
  await page.click("#fz-bericht .btn.pri");
  await expect(page.locator("#druck h1")).toContainText("Investorenbericht");
  await page.evaluate(() => document.querySelector("#druck")?.remove());
  await page.click("[data-fztab=datenraum]");
  await expect(page.locator("a[data-dok]").first()).toBeVisible();
  expect(errs).toEqual([]);
});
