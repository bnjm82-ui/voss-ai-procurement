import { expect, test, type Page } from "@playwright/test";
import { DEMO_PASSWORT } from "../../playwright.config";

test.describe.configure({ mode: "serial" });

function fehler(page: Page) {
  const errs: string[] = [];
  page.on("pageerror", e => errs.push(e.message));
  // Erwartete 401/403/428-Antworten der API erscheinen als Konsolenmeldung des Browsers
  page.on("console", m => { if (m.type() === "error" && !/status of (40[13]|428)/.test(m.text())) errs.push(m.text()); });
  return errs;
}

async function login(page: Page, email: string, ziel = "/#/home") {
  await page.goto(ziel);
  await page.getByLabel("E-Mail").fill(email);
  await page.getByLabel("Passwort").fill(DEMO_PASSWORT);
  await page.getByRole("button", { name: "Anmelden" }).click();
  await expect(page.locator(".userbox")).toBeVisible();
}

test("ohne Anmeldung erscheint die Anmeldemaske; falsches Passwort wird abgelehnt", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("E-Mail").fill("gl@demo.voss.ai");
  await page.getByLabel("Passwort").fill("falsch");
  await page.getByRole("button", { name: "Anmelden" }).click();
  await expect(page.locator("#loginerr")).toContainText("E-Mail oder Passwort falsch");
});

test("Einkauf sieht das Cockpit, darf Stufe B aber nicht freigeben", async ({ page }) => {
  const errs = fehler(page);
  await login(page, "einkauf@demo.voss.ai");
  await expect(page.locator(".userbox")).toContainText("Eva Kaufmann");
  await expect(page.locator("#view")).toContainText("Business-Apartments");
  // BKP 281 Bodenbeläge: Stufe B (Lieferung mit Montage über CHF 25'000)
  await page.goto("/#/flow?k=281&s=2&ran=1");
  await page.locator("#approve").click();
  await expect(page.locator(".toast.fehler")).toContainText("Einkaufsleitung");
  await expect(page.locator("#approve")).toBeVisible();
  expect(errs).toEqual([]);
});

test("Einkaufsleitung gibt Stufe B frei, Freigabe bleibt nach Neuladen erhalten", async ({ page }) => {
  const errs = fehler(page);
  await login(page, "el@demo.voss.ai", "/#/flow?k=281&s=2&ran=1");
  await page.goto("/#/flow?k=281&s=2&ran=1");
  await page.locator("#approve").click();
  await expect(page.locator(".stamp")).toContainText("Freigegeben durch Elias Lang (Einkaufsleitung)");
  await page.reload();
  await page.goto("/#/flow?k=281&s=2");
  await expect(page.locator(".stamp")).toContainText("Elias Lang");
  expect(errs).toEqual([]);
});

test("Gebäudemodell 3D läuft auch mit der Sicherheitsrichtlinie des Servers", async ({ page }) => {
  const errs = fehler(page);
  await login(page, "lesen@demo.voss.ai", "/#/bim?tab=3d");
  await page.goto("/#/bim?tab=3d");
  await expect(page.locator("#view canvas")).toBeVisible();
  expect(errs).toEqual([]);
});

test("Nachverhandeln verlangt eine Begründung", async ({ page }) => {
  await login(page, "gl@demo.voss.ai", "/#/flow?k=221&s=2&ran=1");
  await page.goto("/#/flow?k=221&s=2&ran=1");
  await page.locator("#nego").click();
  await page.locator(".modal textarea").fill("Liefertermin nicht gesichert");
  await page.getByRole("button", { name: "Bestätigen" }).click();
  await expect(page.locator(".toast")).toContainText("Zurück an Verhandlung");
});

test("Nur-Lesen kann das Regelwerk nicht ändern und nichts importieren", async ({ page }) => {
  await login(page, "lesen@demo.voss.ai", "/#/kpi");
  await page.goto("/#/kpi");
  await expect(page.locator("#ga")).toBeDisabled();
  await expect(page.locator("#rw-hinweis")).toBeVisible();
  await page.goto("/#/data");
  await expect(page.locator(".drop").first()).toContainText("keine Daten importieren");
});

test("Geschäftsleitung ändert das Regelwerk; das Prüfprotokoll zeigt alles und ist intakt", async ({ page }) => {
  const errs = fehler(page);
  await login(page, "gl@demo.voss.ai", "/#/kpi");
  await page.goto("/#/kpi");
  await page.locator('[data-rule="werk"]').uncheck();
  await expect(page.locator(".toast")).toContainText("Regelwerk gespeichert");
  await page.goto("/#/admin");
  await expect(page.locator("#kette")).toContainText("Kette intakt");
  const log = page.locator("#alist");
  for (const t of ["Regelwerk geändert", "Vergabe freigegeben", "Zurück an Verhandlung", "Anmeldung fehlgeschlagen"]) await expect(log).toContainText(t);
  expect(errs).toEqual([]);
});

test("Einkauf liest echte Angebote ein und startet die Analyse", async ({ page }) => {
  const errs = fehler(page);
  await login(page, "einkauf@demo.voss.ai", "/#/flow?k=282&s=1");
  await page.goto("/#/flow?k=282&s=1");
  await expect(page.locator("#kiCard")).toContainText("simulierte Angebote");
  const csv = (b: string, f: number) => `Bieter;Text;Menge;Einheit;Einheitspreis\n${b};Feinsteinzeug Wandbelag Bad;610;m2;${f}`;
  for (const [b, f] of [["Keramik Nord AG", 61], ["Platten Süd GmbH", 58]] as const) {
    await page.locator("#angDatei").setInputFiles({ name: `${b}.csv`, mimeType: "text/csv", buffer: Buffer.from(csv(b, f)) });
    await expect(page.locator("#kiCard")).toContainText(b);
  }
  await expect(page.locator("#kiCard")).toContainText("Preisspiegel aus 2 eingelesenen Angeboten");
  await expect(page.locator("#bids")).toContainText("Platten Süd GmbH");
  await page.locator("#kiStart").click();
  await expect(page.locator(".ki-analyse")).toContainText("Empfehlung:");
  expect(errs).toEqual([]);
});

test("Administration legt einen Benutzer an; Abmelden führt zur Anmeldemaske", async ({ page }) => {
  await login(page, "admin@demo.voss.ai", "/#/admin");
  await page.goto("/#/admin");
  await page.locator('#uform input[name="name"]').fill("Nina Neu");
  await page.locator('#uform input[name="email"]').fill("nina@demo.voss.ai");
  await page.locator('#uform select[name="rolle"]').selectOption("einkauf");
  await page.locator('#uform input[name="passwort"]').fill("nina-passwort-1");
  await page.getByRole("button", { name: "Benutzer anlegen" }).click();
  await expect(page.locator("#ulist")).toContainText("nina@demo.voss.ai");
  await page.locator("#logout").click();
  await expect(page.getByRole("button", { name: "Anmelden" })).toBeVisible();
});

test("Einkaufsleitung legt ein Projekt an, importiert BKP-Pakete und wechselt zwischen Projekten", async ({ page }) => {
  const errs = fehler(page);
  await login(page, "el@demo.voss.ai", "/#/admin");
  await page.goto("/#/admin");
  const karte = page.locator("#projektkarte");
  await karte.getByLabel("Projektname").fill("Neubau Schulhaus Gerbe");
  await karte.getByLabel("Kurzname").fill("Gerbe");
  await karte.getByLabel("Ort").fill("Thun");
  await karte.getByRole("button", { name: "Projekt anlegen" }).click();
  // Neues Projekt ohne Pakete: Importseite
  await expect(page.locator(".erststart h3")).toContainText("BKP-Pakete importieren in „Neubau Schulhaus Gerbe“");
  await page.locator("#pimp").setInputFiles({ name: "pakete.csv", mimeType: "text/csv", buffer: Buffer.from(
    "BKP;Bezeichnung;Menge;Vertragsart;Budget;Kraljic;Lieferzeit Wochen;Montage KW\n211;Baumeisterarbeiten;1 psch;W;850000;Engpass;6;12\n271;Gipserarbeiten;2400 m2;W;120000;Hebel;3;20\n") });
  await expect(page.locator(".userbox #pwahl")).toBeVisible();
  await expect(page.locator(".userbox #pwahl")).toHaveValue(/.+/);
  await page.goto("/#/flow?k=211&s=2&ran=1");
  await expect(page.locator("#view")).toContainText("CHF 850'000");
  // zurück ins Referenzprojekt
  await page.locator("#pwahl").selectOption({ label: "Business-Apartments" });
  await expect(page.locator("#view")).toContainText("Business-Apartments");
  expect(errs).toEqual([]);
});

test("Vergabeantrag und Preisspiegel-Export im Live-Ablauf", async ({ page }) => {
  const errs = fehler(page);
  await login(page, "gl@demo.voss.ai", "/#/flow?k=281&s=2&ran=1");
  await page.goto("/#/flow?k=281&s=2&ran=1");
  const dl = page.waitForEvent("download");
  await page.locator("#kiCard").getByText("Preisspiegel CSV").click();
  const datei = await dl;
  expect(datei.suggestedFilename()).toBe("Preisspiegel_BKP_281.csv");
  await page.evaluate(() => { (window as any).print = () => { (window as any).__gedruckt = document.querySelector("#druck")?.textContent; }; });
  await page.locator("#antrag").click();
  const text = await page.evaluate(() => (window as any).__gedruckt as string);
  expect(text).toContain("Vergabeantrag BKP 281");
  expect(text).toContain("Angebotsvergleich");
  expect(text).toContain("Datum, Unterschrift");
  expect(errs).toEqual([]);
});

test("Administration setzt ein Passwort zurück; die Person setzt danach ein eigenes", async ({ page, browser }) => {
  const errs = fehler(page);
  await login(page, "admin@demo.voss.ai", "/#/admin");
  await page.goto("/#/admin");
  await page.locator("#ulist tr", { hasText: "lesen@demo.voss.ai" }).getByRole("button", { name: "Passwort zurücksetzen" }).click();
  await page.locator(".modal").getByRole("button", { name: "Zurücksetzen" }).click();
  const start = (await page.locator(".startpw").textContent())!.trim();
  expect(start).toHaveLength(14);
  await page.locator(".modal").getByRole("button", { name: "Fertig" }).click();
  await expect(page.locator("#ulist tr", { hasText: "lesen@demo.voss.ai" })).toContainText("Startpasswort");

  const ctx = await browser.newContext(); const p2 = await ctx.newPage(); const errs2 = fehler(p2);
  await p2.goto("/");
  await p2.getByLabel("E-Mail").fill("lesen@demo.voss.ai");
  await p2.getByLabel("Passwort").fill(start);
  await p2.getByRole("button", { name: "Anmelden" }).click();
  await expect(p2.locator("#view h3")).toContainText("Eigenes Passwort setzen");
  await p2.getByLabel("Startpasswort").fill(start);
  await p2.getByLabel("Neues Passwort").fill("lesen-neues-passwort");
  await p2.getByRole("button", { name: "Speichern" }).click();
  await expect(p2.locator(".userbox")).toBeVisible();
  await expect(p2.locator("#view")).toContainText("Business-Apartments");
  await ctx.close();
  expect([...errs, ...errs2]).toEqual([]);
});

test("Zwei-Faktor-Anmeldung einrichten und damit anmelden", async ({ page, browser }) => {
  const { code, aktuellerSchritt } = await import("../../../api/src/auth/totp");
  const errs = fehler(page);
  await login(page, "gl@demo.voss.ai", "/#/admin");
  await page.goto("/#/admin");
  await page.locator("#tfa").getByRole("button", { name: "Einrichten" }).click();
  await expect(page.locator("#tfa .qr svg")).toBeVisible();
  const geheim = (await page.locator("#tfageheim").textContent())!.replace(/\s/g, "");
  await page.locator("#tfaform input").fill(code(geheim, aktuellerSchritt()));
  await page.locator("#tfaform").getByRole("button", { name: "Aktivieren" }).click();
  await expect(page.locator("#tfa")).toContainText("aktiv");

  const ctx = await browser.newContext(); const p2 = await ctx.newPage();
  await p2.goto("/");
  await p2.getByLabel("E-Mail").fill("gl@demo.voss.ai");
  await p2.getByLabel("Passwort").fill(DEMO_PASSWORT);
  await p2.getByRole("button", { name: "Anmelden" }).click();
  await expect(p2.getByLabel("Code aus der Authenticator-App")).toBeVisible();
  await p2.getByLabel("Code aus der Authenticator-App").fill(code(geheim, aktuellerSchritt() + 1));
  await p2.getByRole("button", { name: "Anmelden" }).click();
  await expect(p2.locator(".userbox")).toContainText("Gabriela Leitner");
  await ctx.close();
  expect(errs).toEqual([]);
});

test("Frag das Projekt: mit KI-Zugang antwortet Claude, bei Ausfall rechnet die Oberfläche selbst", async ({ page }) => {
  const errs = fehler(page);
  // KI-Zugang vortäuschen: Cockpit meldet aktive KI, die Frage-Schnittstelle antwortet erst wie Claude, dann mit Fehler
  await page.route("**/api/projekte/*/cockpit", async r => { const res = await r.fetch(); const j = await res.json(); j.ki.aktiv = true; await r.fulfill({ status: res.status(), json: j }); });
  let n = 0;
  await page.route("**/api/projekte/*/frage", r => ++n === 1
    ? r.fulfill({ json: { antwort: "Das grösste Kostenrisiko liegt bei **BKP 221 Fenster**.", rechenweg: ["Abweichungen je Paket verglichen"], quellen: [{ art: "paket", bkp: "221", titel: "BKP 221 Fenster" }], sicherheit: 82, modell: "claude-opus-5-5", simuliert: false } })
    : r.fulfill({ status: 502, json: { fehler: "KI-Dienst nicht erreichbar (529)" } }));
  await login(page, "einkauf@demo.voss.ai");
  await page.locator(".top .askbtn").click();
  await expect(page.locator(".askfoot")).toContainText("Claude antwortet nur aus den Projektdaten");
  await page.locator("#askq").fill("Wo liegt das grösste Kostenrisiko?");
  await page.locator("#askq").press("Enter");
  await expect(page.locator("#atext b")).toHaveText("BKP 221 Fenster", { timeout: 8000 });
  await expect(page.locator(".ans .herkunft")).toContainText("Claude (claude-opus-5-5)");
  await expect(page.locator(".ans .meta a.chip")).toHaveAttribute("href", "#/flow?k=221&s=1&ran=1");
  await page.locator("#askq").fill("Was ist mit BKP 221?");
  await page.locator("#askq").press("Enter");
  await expect(page.locator(".ans .herkunft")).toContainText("aus den Projektdaten berechnet", { timeout: 8000 });
  await expect(page.locator("#atext")).toContainText("BKP 221");
  expect(errs.filter(e => !/status of 502/.test(e))).toEqual([]);
});

test("Support-Anfrage aus der App: Einkauf sendet, Administration sieht sie", async ({ page, browser }) => {
  const errs = fehler(page);
  await login(page, "einkauf@demo.voss.ai", "/#/support");
  await page.goto("/#/bieter");
  await page.goto("/#/support");
  await page.getByLabel("Worum geht es?").selectOption("fehler");
  await page.getByLabel("Betreff").fill("Bieterliste lädt nicht");
  await page.getByLabel("Beschreibung").fill("Beim Öffnen der Bieterliste bleibt die Seite leer.");
  await page.getByRole("button", { name: "Anfrage senden" }).click();
  await expect(page.locator(".sdanke")).toContainText(/Anfrage #\d+ ist eingegangen/);
  await expect(page.locator("#sliste")).toContainText("Bieterliste lädt nicht");

  const ctx = await browser.newContext(); const p2 = await ctx.newPage();
  await login(p2, "admin@demo.voss.ai", "/#/support");
  await p2.goto("/#/support");
  await expect(p2.locator("#sliste")).toContainText("Eva Kaufmann");
  await p2.goto("/#/status");
  await expect(p2.locator("#stliste")).toContainText("Datenbank");
  await expect(p2.locator("#stzeit")).toContainText("Alle Kernsysteme in Betrieb");
  await ctx.close();
  expect(errs).toEqual([]);
});

test("Geführte Einrichtung: Administration lädt eine Person ein", async ({ page }) => {
  const errs = fehler(page);
  await login(page, "admin@demo.voss.ai", "/#/start");
  await page.goto("/#/start");
  await expect(page.locator(".ein-fortschritt")).toContainText("von 4");
  const team = page.locator('[data-schritt="team"]');
  await expect(async () => { if ((await team.getAttribute("open")) === null) await team.locator("summary").click(); await expect(team).toHaveAttribute("open", "", { timeout: 500 }); }).toPass();
  await team.getByPlaceholder("Vor- und Nachname").fill("Tina Test");
  await team.getByPlaceholder("E-Mail").fill("tina@demo.voss.ai");
  await team.getByLabel("Rolle").selectOption("lesen");
  await team.getByRole("button", { name: "Einladen" }).click();
  await expect(page.locator(".modal")).toContainText("Tina Test ist eingeladen");
  expect((await page.locator(".modal .startpw").textContent())!.trim()).toHaveLength(14);
  await expect(page.locator(".modal textarea")).toHaveValue(/tina@demo\.voss\.ai/);
  await page.locator(".modal").getByRole("button", { name: "Fertig" }).click();
  // Firmendaten speichern
  const firma = page.locator('[data-schritt="firma"]');
  await expect(async () => { if ((await firma.getAttribute("open")) === null) await firma.locator("summary").click(); await expect(firma).toHaveAttribute("open", "", { timeout: 500 }); }).toPass();
  await firma.getByLabel("Adresse").fill("Musterstrasse 1");
  await firma.getByRole("button", { name: "Speichern" }).click();
  await expect(page.locator('[data-schritt="firma"] .tag')).toHaveText("erledigt");
  expect(errs).toEqual([]);
});

test("Freigaben per Handy: Passkey einrichten, danach Freigabe nur mit Bestätigung, im Prüfprotokoll vermerkt", async ({ page }) => {
  const errs = fehler(page);
  // Virtueller Authenticator von Chromium (wie Face ID / Fingerabdruck)
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true } });
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, "el@demo.voss.ai", "/#/freigaben");
  await expect(page.locator(".hb-oben h2")).toContainText("auf Sie");
  await page.locator("#hb-pk").click();
  await page.locator(".hb-sheet input[name=pw]").fill(DEMO_PASSWORT);
  await page.locator(".hb-sheet button.pri").click();
  await expect(page.locator(".hb-geraet")).toContainText("Aktiv: Passkey");
  const karte = page.locator(".hb-karte").filter({ hasText: "Stufe B" }).filter({ has: page.locator("[data-art=freigabe]") }).first();
  const bkp = (await karte.locator(".hb-titel b").innerText()).match(/BKP (\S+)/)![1]!;
  await karte.locator("[data-art=freigabe]").click();
  await page.locator(".hb-sheet button.ok").click();
  await page.locator(".hb-sheet [data-pk]").click();
  await expect(page.locator(".toast").filter({ hasText: `BKP ${bkp} freigegeben` })).toBeVisible();
  await page.locator("[data-f=erledigt]").click();
  await expect(page.locator(".hb-liste")).toContainText("per Handy, bestätigt mit Passkey");
  await page.goto(`/#/flow?k=${bkp}&s=2&ran=1`);
  await expect(page.locator("#view")).toContainText("bestätigt mit Passkey");
  expect(errs).toEqual([]);
});

test("Baustelle mit Server: Tagebucheintrag mit Foto wird gespeichert und angezeigt", async ({ page }) => {
  const errs = fehler(page);
  await login(page, "einkauf@demo.voss.ai", "/#/baustelle?tab=tagebuch");
  await expect(page.locator(".bs-eintrag").first()).toBeVisible();
  const vorher = await page.locator(".bs-eintrag").count();
  await page.click("[data-neu-eintrag]");
  await page.fill("textarea[name=arbeiten]", "Fenster 4. OG versetzt");
  await page.setInputFiles("#bs-datei", { name: "fenster.jpg", mimeType: "image/jpeg", buffer: Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAoADwDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDQooorjOsKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigD//2Q==", "base64") });
  await expect(page.locator(".bs-fv img")).toHaveCount(1);
  await page.click(".bs-modal button.pri");
  await expect(page.locator(".bs-eintrag")).toHaveCount(vorher + 1);
  const bild = page.locator(".bs-eintrag", { hasText: "Fenster 4. OG versetzt" }).locator(".bs-foto img");
  await expect(bild).toHaveAttribute("src", /\/api\/projekte\/.+\/baustelle\/fotos\//);
  expect(await bild.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  expect(errs).toEqual([]);
});

test("Bieterprüfung im Serverbetrieb: Bonität abfragen und Auftrag bewerten", async ({ page }) => {
  const errs = fehler(page);
  await login(page, "einkauf@demo.voss.ai", "/#/bieter");
  await page.goto("/#/bieter");
  await page.locator("tr[data-bieter]").first().click();
  const blatt = page.locator(".pk-blatt");
  await expect(blatt).toContainText("Demo (fiktiv)");
  await blatt.getByRole("button", { name: /Bonität prüfen/ }).click();
  await expect(page.locator(".toast")).toContainText("Bonität von");
  await page.locator(".pk-blatt .pk-neu summary").click();
  await page.locator(".pk-blatt input[name=auftragswert_chf]").fill("90000");
  await page.locator(".pk-blatt").getByRole("button", { name: "Bewertung speichern" }).click();
  await expect(page.locator(".toast").last()).toContainText("Bewertung gespeichert");
  expect(errs).toEqual([]);
});
