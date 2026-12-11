import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { REFERENZSZENARIO as S, demoNachhaltigkeit, demoUebergabe, startDatum, unterlagenListe } from "@voss/core";
import { pruefeKette } from "../src/audit.js";
import { stufeSchlussabrechnung } from "../src/routes/abschluss.js";
import { testApp } from "./hilfen.js";

let T: Awaited<ReturnType<typeof testApp>>;
let pid = "";
beforeAll(async () => { T = await testApp(); pid = T.demo.projektId; }, 60_000);
afterAll(async () => { await T.close(); });

const url = (p = "") => `/api/projekte/${pid}${p}`;

describe("Nachhaltigkeit", () => {
  it("speichert und liefert ESG-Kennzahlen", async () => {
    const ek = await T.als("einkauf@demo.voss.ai");
    expect((await ek.get(url("/abschluss"))).json().nachhaltigkeit).toBeNull();
    expect((await ek.get(url("/esg"))).statusCode).toBe(404);
    const r = await ek.put(url("/abschluss/nachhaltigkeit"), { daten: demoNachhaltigkeit(S.projekt.gf), version: 0 });
    expect(r.statusCode).toBe(200);
    expect(r.json().version).toBe(1);
    const e = (await ek.get(url("/esg"))).json();
    expect(e.thge_erstellung_t).toBeGreaterThan(100);
    expect(e.thge_erstellung_kg_m2a).toBeGreaterThan(0);
    expect(e.ebf_m2).toBe(2150);
  });
  it("lehnt veraltete Version und ungültige Daten ab, Lesende dürfen nicht speichern", async () => {
    const ek = await T.als("einkauf@demo.voss.ai");
    expect((await ek.put(url("/abschluss/nachhaltigkeit"), { daten: demoNachhaltigkeit(2150), version: 0 })).statusCode).toBe(409);
    expect((await ek.put(url("/abschluss/nachhaltigkeit"), { daten: { ...demoNachhaltigkeit(2150), boese: 1 } })).statusCode).toBe(400);
    expect((await ek.put(url("/abschluss/nachhaltigkeit"), { daten: { ...demoNachhaltigkeit(2150), ziel_kg_m2a: -1 } })).statusCode).toBe(400);
    const le = await T.als("lesen@demo.voss.ai");
    expect((await le.put(url("/abschluss/nachhaltigkeit"), { daten: demoNachhaltigkeit(2150) })).statusCode).toBe(403);
    expect((await le.get(url("/abschluss"))).statusCode).toBe(200);
  });
});

describe("Schlussabrechnung und Übergabe", () => {
  it("Freigaben setzt nur der Server", async () => {
    const ek = await T.als("einkauf@demo.voss.ai");
    const d = demoUebergabe(S.P, startDatum(S.projekt.start));
    const r = (await ek.put(url("/abschluss/uebergabe"), { daten: d })).json();
    const frei = Object.values(r.daten.abrechnung as Record<string, { status: string; freigabe?: unknown }>);
    expect(frei.some(e => e.status === "freigegeben")).toBe(false);
    expect(frei.every(e => !e.freigabe)).toBe(true);
  });
  it("Freigabe nach Stufe: Einkauf nie, Einkaufsleitung bis Schwelle B, darüber Geschäftsleitung", async () => {
    expect(stufeSchlussabrechnung(100_000, 150_000)).toBe(1);
    expect(stufeSchlussabrechnung(200_000, 150_000)).toBe(2);
    const ek = await T.als("einkauf@demo.voss.ai"), el = await T.als("el@demo.voss.ai"), gl = await T.als("gl@demo.voss.ai");
    // 112 (ca. 110k) und 211 (ca. 300k) vorbereiten: geprüft
    const d = (await ek.get(url("/abschluss"))).json().uebergabe.daten;
    d.abrechnung["112"].status = "geprueft"; d.abrechnung["211"].status = "geprueft"; d.abrechnung["13"].status = "offen";
    expect((await ek.put(url("/abschluss/uebergabe"), { daten: d })).statusCode).toBe(200);
    expect((await ek.post(url("/schlussabrechnung/112/freigabe"))).statusCode).toBe(403);
    expect((await el.post(url("/schlussabrechnung/13/freigabe"))).statusCode).toBe(400);
    expect((await el.post(url("/schlussabrechnung/211/freigabe"))).statusCode).toBe(403);
    const ok = await el.post(url("/schlussabrechnung/112/freigabe"));
    expect(ok.statusCode).toBe(200);
    expect(ok.json().daten.abrechnung["112"].freigabe.von).toBe("Elias Lang");
    expect((await gl.post(url("/schlussabrechnung/211/freigabe"))).statusCode).toBe(200);
    // Einkauf kann eine freigegebene Abrechnung nicht mehr ändern
    const d2 = (await ek.get(url("/abschluss"))).json().uebergabe.daten;
    d2.abrechnung["112"].nachtraege = 999_999; d2.abrechnung["112"].status = "offen";
    const r = (await ek.put(url("/abschluss/uebergabe"), { daten: d2 })).json();
    expect(r.daten.abrechnung["112"].status).toBe("freigegeben");
    expect(r.daten.abrechnung["112"].nachtraege).not.toBe(999_999);
  });
  it("Dokumente: Upload setzt die Unterlage auf vorhanden, Download liefert den Inhalt", async () => {
    const ek = await T.als("einkauf@demo.voss.ai");
    const inhalt = Buffer.from("%PDF-1.4 Test").toString("base64");
    const r = await ek.post(url("/dokumente"), { unterlage: "232:sina", dateiname: "SiNa Elektro.pdf", mime: "application/pdf", inhalt });
    expect(r.statusCode).toBe(201);
    const id = r.json().dokument.id;
    expect(r.json().daten.unterlagen["232:sina"]).toEqual({ status: "vorhanden", dokument: id });
    const dl = await ek.get(url(`/dokumente/${id}`));
    expect(dl.statusCode).toBe(200);
    expect(dl.body).toBe("%PDF-1.4 Test");
    expect(dl.headers["content-disposition"]).toContain("attachment");
    expect((await ek.post(url("/dokumente"), { unterlage: "232:sina", dateiname: "x.html", mime: "text/html", inhalt })).statusCode).toBe(400);
    expect((await ek.post(url("/dokumente"), { unterlage: "999:gibts-nicht", dateiname: "x.pdf", mime: "application/pdf", inhalt })).statusCode).toBe(400);
    expect((await ek.post(url("/dokumente"), { unterlage: "232:sina", dateiname: "gross.pdf", mime: "application/pdf", inhalt: Buffer.alloc(3 * 1024 * 1024 + 1).toString("base64") })).statusCode).toBe(413);
    expect((await ek.del(url(`/dokumente/${id}`))).statusCode).toBe(403);
    const el = await T.als("el@demo.voss.ai");
    const del = await el.del(url(`/dokumente/${id}`));
    expect(del.statusCode).toBe(200);
    expect(del.json().daten.unterlagen["232:sina"].status).toBe("fehlt");
  });
  it("Übergabe: nur Geschäftsleitung, mit offenen Punkten nur mit Vorbehalt, danach gesperrt", async () => {
    const el = await T.als("el@demo.voss.ai"), gl = await T.als("gl@demo.voss.ai"), ek = await T.als("einkauf@demo.voss.ai");
    expect((await el.post(url("/uebergabe"), { empfaenger: "Muster Immobilien AG" })).statusCode).toBe(403);
    expect((await gl.post(url("/uebergabe"), { empfaenger: "Muster Immobilien AG" })).statusCode).toBe(400);
    const r = await gl.post(url("/uebergabe"), { empfaenger: "Muster Immobilien AG", bemerkung: "Vorbehalt: SiNa folgt bis Ende Monat" });
    expect(r.statusCode).toBe(200);
    expect(r.json().daten.uebergeben.empfaenger).toBe("Muster Immobilien AG");
    const d = (await ek.get(url("/abschluss"))).json().uebergabe.daten;
    expect((await ek.put(url("/abschluss/uebergabe"), { daten: d })).statusCode).toBe(409);
    expect((await gl.post(url("/uebergabe"), { empfaenger: "X AG", bemerkung: "nochmal" })).statusCode).toBe(409);
    expect((await ek.post(url("/dokumente"), { unterlage: unterlagenListe(S.P)[0]!.key, dateiname: "a.pdf", mime: "application/pdf", inhalt: "JVBERg==" })).statusCode).toBe(409);
  });
  it("alles im Prüfprotokoll, Kette intakt, im Datenexport enthalten", async () => {
    const aktionen = (await T.db.query<{ aktion: string }>("SELECT aktion FROM audit_log WHERE mandant_id = $1", [T.demo.mandantId])).map(r => r.aktion);
    for (const a of ["abschluss.nachhaltigkeit.gespeichert", "abschluss.uebergabe.gespeichert", "schlussabrechnung.freigegeben", "dokument.hochgeladen", "dokument.geloescht", "projekt.uebergeben"]) expect(aktionen).toContain(a);
    expect((await pruefeKette(T.db, T.demo.mandantId)).ok).toBe(true);
    const ad = await T.als("admin@demo.voss.ai");
    const x = (await ad.get("/api/mandant/export")).json();
    expect(x.abschluss.map((a: { bereich: string }) => a.bereich).sort()).toEqual(["nachhaltigkeit", "uebergabe"]);
  });
  it("andere Mandanten sehen nichts", async () => {
    const { legeMandantAn } = await import("../src/seed.js");
    await legeMandantAn(T.db, "Fremd AG", { email: "a@fremd.ch", name: "F", rolle: "admin", passwort: "demo-passwort-123" });
    const f = await T.als("a@fremd.ch");
    expect((await f.get(url("/abschluss"))).statusCode).toBe(404);
  });
});
