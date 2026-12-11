import { REFERENZSZENARIO as S, bewertung, bieterFuer, simulierePreisspiegel } from "@voss/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auskunftei, bonitaetAusUmgebung, zefixAnbieter } from "../src/schnittstellen/bonitaet.js";
import { testApp } from "./hilfen.js";

let T: Awaited<ReturnType<typeof testApp>>;
beforeAll(async () => { T = await testApp(); }, 60_000);
afterAll(async () => { await T.close(); });
const pfad = (rest = "") => `/api/projekte/${T.demo.projektId}${rest}`;

describe("Bieterprüfung", () => {
  it("Demo-Mandant: Bonität und Scorecards für die Bieterliste, auch im Cockpit", async () => {
    const u = await T.als("lesen@demo.voss.ai");
    const r = (await u.get("/api/bieter/pruefung")).json();
    expect(Object.keys(r.bonitaet)).toHaveLength(S.BIETER.length);
    expect(Object.keys(r.performance).length).toBeGreaterThan(50);
    expect(r.anbieter).toEqual({ quelle: "demo", live: false });
    const c = (await u.get(pfad("/cockpit"))).json();
    expect(c.pruefung.bonitaet.B001.ampel).toMatch(/gruen|gelb|rot/);
    expect(c.BIETER.find((b: any) => b.id === "B001").uid).toMatch(/^CHE-\d{3}\.\d{3}\.\d{3}$/);
  });

  it("Preisspiegel nutzt die Performance als Qualitätsnote", async () => {
    const u = await T.als("lesen@demo.voss.ai");
    const r = (await u.get(pfad("/pakete/281"))).json();
    const mitPerf = r.preisspiegel.angebote.filter((a: any) => a.performance);
    expect(mitPerf.length).toBeGreaterThan(0);
    expect(r.preisspiegel.angebote.every((a: any) => a.bonitaet)).toBe(true);
  });

  it("Lesen darf nicht bewerten oder abfragen; Einkauf schon, mit Protokoll", async () => {
    const l = await T.als("lesen@demo.voss.ai");
    expect((await l.post("/api/bieter/B001/bonitaet")).statusCode).toBe(403);
    const e = await T.als("einkauf@demo.voss.ai");
    const b = await e.post("/api/bieter/B001/bonitaet");
    expect(b.statusCode).toBe(201);
    expect(b.json().quelle).toBe("demo");
    const vorher = (await e.get("/api/bieter/B001/pruefung")).json();
    const neu = { projekt: "Testprojekt", bkp: "112", abgeschlossen: "2026-10-01", auftragswert_chf: 120000, termintreue: 1, qualitaet: 1, kostentreue: 1, nachtraege_prozent: 25, maengel: 14, kommentar: "Abnahme verspätet" };
    const r = await e.post("/api/bieter/B001/bewertungen", neu);
    expect(r.statusCode).toBe(201);
    expect(r.json().scorecard.anzahl).toBe(vorher.scorecard.anzahl + 1);
    expect(r.json().scorecard.gesamt).toBeLessThan(vorher.scorecard.gesamt);
    const d = (await e.get("/api/bieter/B001/pruefung")).json();
    expect(d.bewertungen.at(-1).kommentar).toBe("Abnahme verspätet");
    expect(d.verlauf.length).toBeGreaterThanOrEqual(2);
    const audit = (await (await T.als("gl@demo.voss.ai")).get("/api/audit")).json();
    expect(audit.eintraege.map((x: any) => x.aktion)).toEqual(expect.arrayContaining(["bonitaet.geprueft", "bieter.bewertet"]));
    expect(audit.kette.ok).toBe(true);
  });

  it("prüft Eingaben und unbekannte Bieter", async () => {
    const e = await T.als("einkauf@demo.voss.ai");
    expect((await e.post("/api/bieter/B001/bewertungen", { projekt: "x", abgeschlossen: "2026-10-01", auftragswert_chf: 1, termintreue: 6, qualitaet: 3, kostentreue: 3, nachtraege_prozent: 0, maengel: 0 })).statusCode).toBe(400);
    expect((await e.post("/api/bieter/X999/bonitaet")).statusCode).toBe(404);
  });

  it("rote Bonität beim Bestbieter: rückt ans Ende, Empfehlung wechselt", async () => {
    const p = S.P.find(x => x.k === "281")!;
    const m = simulierePreisspiegel(p, S.LV[p.k] ?? [], bieterFuer(p.k, S.BIETER, S.BIETER));
    const u = await T.als("lesen@demo.voss.ai");
    const vorher = (await u.get(pfad("/pakete/281"))).json();
    const erster = vorher.preisspiegel.angebote[vorher.rangliste[0].i].bieter;
    await T.db.query(`INSERT INTO bonitaet (mandant_id, bieter_name, quelle, stand, score, ampel, daten) VALUES ($1, $2, 'manuell', '2026-12-01', 15, 'rot', $3)`,
      [T.demo.mandantId, erster, JSON.stringify({ hr_status: "liquidation", hinweise: ["Handelsregister: in Liquidation"] })]);
    const nachher = (await u.get(pfad("/pakete/281"))).json();
    expect(nachher.preisspiegel.angebote[nachher.rangliste[0].i].bieter).not.toBe(erster);
    expect(nachher.rangliste.at(-1).gesperrt).toBe(true);
    expect(m.bid.length).toBe(nachher.preisspiegel.angebote.length);
    // die regelbasierte Analyse nennt das Risiko
    const e = await T.als("einkauf@demo.voss.ai");
    const a = (await e.post(pfad("/pakete/281/analyse"), {})).json();
    expect(a.ergebnis.empfehlung.bieter).not.toBe(erster);
    expect(a.ergebnis.risiken.some((x: any) => x.titel === "Bonität kritisch" && x.bieter === erster)).toBe(true);
    expect(bewertung(m)[0]).toBeTruthy();
  });

  it("Mandantenexport enthält Bonität und Bewertungen", async () => {
    const a = await T.als("admin@demo.voss.ai");
    const x = (await a.get("/api/mandant/export")).json();
    expect(x.bonitaet.length).toBeGreaterThan(0);
    expect(x.auftragsbewertungen.length).toBeGreaterThan(0);
  });
});

describe("Bonitätsanbieter", () => {
  it("wählt den Anbieter aus der Umgebung", () => {
    expect(bonitaetAusUmgebung({}).quelle).toBe("demo");
    expect(() => bonitaetAusUmgebung({ BONITAET: "zefix" })).toThrow(/ZEFIX_BENUTZER/);
    expect(bonitaetAusUmgebung({ BONITAET: "crif" }).quelle).toBe("crif");
  });
  it("Auskunfteien ohne Anschluss erfinden keine Werte", async () => {
    const b = S.BIETER[0]!;
    await expect(auskunftei("creditreform").pruefe(b)).rejects.toThrow(/Zugang fehlt/);
    await expect(auskunftei("moneyhouse", "https://x", "k").pruefe(b)).rejects.toThrow(/noch nicht eingerichtet/);
  });
  it("Zefix: Status und UID aus dem Handelsregister, ohne Bonitätsindex nie grün", async () => {
    const aufrufe: string[] = [];
    const f = (async (url: string, init: RequestInit) => {
      aufrufe.push(`${init.method ?? "GET"} ${url} ${(init.headers as Record<string, string>).authorization}`);
      return new Response(JSON.stringify([{ name: "Alvero Rückbau AG", uid: "CHE123456789", status: "ACTIVE" }]), { status: 200 });
    }) as typeof fetch;
    const x = await zefixAnbieter("u", "p", "https://zefix.test/api/v1", f).pruefe(S.BIETER[0]!);
    expect(aufrufe[0]).toBe(`POST https://zefix.test/api/v1/company/search Basic ${Buffer.from("u:p").toString("base64")}`);
    expect(x).toMatchObject({ quelle: "zefix", uid: "CHE-123.456.789", hr_status: "aktiv", ampel: "gelb" });
    const g = await zefixAnbieter("u", "p", "https://zefix.test/api/v1", (async () => new Response(JSON.stringify([{ name: "Alvero Rückbau AG", status: "CANCELLED" }]))) as typeof fetch).pruefe(S.BIETER[0]!);
    expect(g.ampel).toBe("rot");
  });
});
