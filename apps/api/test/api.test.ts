import { REFERENZSZENARIO, freigabestufe, regelwerk } from "@voss/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pruefeKette } from "../src/audit.js";
import { testApp } from "./hilfen.js";

let T: Awaited<ReturnType<typeof testApp>>;
beforeAll(async () => { T = await testApp(); }, 60_000);
afterAll(async () => { await T.close(); });

const S = REFERENZSZENARIO, rw = regelwerk(S.schwellen);
const bkpMitStufe = (l: number) => S.P.filter(p => freigabestufe(p, rw).l === l).map(p => p.k);
const pfad = (rest = "") => `/api/projekte/${T.demo.projektId}${rest}`;

describe("Anmeldung", () => {
  it("lehnt falsches Passwort und unbekannte E-Mail gleich ab", async () => {
    expect((await T.anmelden("gl@demo.voss.ai", "falsch")).status).toBe(401);
    expect((await T.anmelden("niemand@x.ch", "falsch")).status).toBe(401);
  });
  it("setzt ein HttpOnly-Cookie mit SameSite=Strict", async () => {
    const r = await T.app.inject({ method: "POST", url: "/api/auth/login", headers: { "x-voss": "1" }, payload: { email: "GL@demo.voss.ai", passwort: "demo-passwort-123" } });
    expect(r.statusCode).toBe(200);
    const c = r.cookies.find(c => c.name === "voss_sid")!;
    expect(c.httpOnly).toBe(true);
    expect(c.sameSite).toBe("Strict");
  });
  it("liefert ohne Anmeldung 401", async () => {
    expect((await T.app.inject({ method: "GET", url: pfad("/cockpit") })).statusCode).toBe(401);
  });
  it("lehnt schreibende Anfragen ohne Kennzeichnungs-Header ab (CSRF)", async () => {
    const r = await T.app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "gl@demo.voss.ai", passwort: "demo-passwort-123" } });
    expect(r.statusCode).toBe(403);
  });
  it("Abmelden beendet die Sitzung", async () => {
    const u = await T.als("lesen@demo.voss.ai");
    expect((await u.get("/api/auth/me")).statusCode).toBe(200);
    await u.post("/api/auth/logout");
    expect((await u.get("/api/auth/me")).statusCode).toBe(401);
  });
});

describe("Cockpit-Daten", () => {
  it("liefert das Referenzprojekt vollständig", async () => {
    const u = await T.als("lesen@demo.voss.ai");
    const d = (await u.get(pfad("/cockpit"))).json();
    expect(d.P).toHaveLength(30);
    expect(d.BIETER).toHaveLength(114);
    expect(Object.keys(d.LV).length).toBe(Object.keys(S.LV).length);
    expect(d.P.find((p: any) => p.k === "281")).toEqual(S.P.find(p => p.k === "281"));
    expect(d.LV["281"]).toEqual(S.LV["281"]);
    expect(d.regelwerk).toEqual({ A: 25000, B: 150000, regeln: rw.regeln });
    expect(d.ich.rolle).toBe("lesen");
  });
  it("Paketdetail rechnet wie das Cockpit", async () => {
    const u = await T.als("einkauf@demo.voss.ai");
    const d = (await u.get(pfad("/pakete/281"))).json();
    expect(d.freigabe.stufe).toBe(["A", "B", "C"][freigabestufe(S.P.find(p => p.k === "281")!, rw).l]);
    expect(d.preisspiegel.angebote.length).toBeGreaterThan(0);
  });
  it("trennt Mandanten: fremde Projekte sind nicht sichtbar", async () => {
    const { legeMandantAn } = await import("../src/seed.js");
    await legeMandantAn(T.db, "Andere AG", { email: "admin@andere.ch", name: "A", rolle: "admin", passwort: "anderes-passwort" });
    const u = await T.als("admin@andere.ch", "anderes-passwort");
    expect((await u.get(pfad("/cockpit"))).statusCode).toBe(404);
    expect((await u.get("/api/projekte")).json()).toEqual([]);
  });
});

describe("Freigaben nach Stufe", () => {
  it("Einkauf darf Stufe A freigeben, aber nicht Stufe B", async () => {
    const u = await T.als("einkauf@demo.voss.ai");
    const [a] = bkpMitStufe(0), [b] = bkpMitStufe(1);
    const r = await u.post(pfad(`/pakete/${a}/entscheide`), { art: "freigabe" });
    expect(r.statusCode).toBe(201);
    expect(r.json().bieter_name).toBeTruthy();
    const r2 = await u.post(pfad(`/pakete/${b}/entscheide`), { art: "freigabe" });
    expect(r2.statusCode).toBe(403);
    expect(r2.json().fehler).toContain("Einkaufsleitung");
  });
  it("Einkaufsleitung darf B, aber nicht C; Geschäftsleitung darf C", async () => {
    const el = await T.als("el@demo.voss.ai"), gl = await T.als("gl@demo.voss.ai");
    const [b] = bkpMitStufe(1), [c] = bkpMitStufe(2);
    expect((await el.post(pfad(`/pakete/${b}/entscheide`), { art: "freigabe" })).statusCode).toBe(201);
    expect((await el.post(pfad(`/pakete/${c}/entscheide`), { art: "freigabe" })).statusCode).toBe(403);
    expect((await gl.post(pfad(`/pakete/${c}/entscheide`), { art: "freigabe" })).statusCode).toBe(201);
  });
  it("Nur-Lesen und Administration entscheiden nie", async () => {
    const [a] = bkpMitStufe(0);
    for (const e of ["lesen@demo.voss.ai", "admin@demo.voss.ai"])
      expect((await (await T.als(e)).post(pfad(`/pakete/${a}/entscheide`), { art: "ablehnen", begruendung: "x" })).statusCode).toBe(403);
  });
  it("ein Paket wird nur einmal vergeben", async () => {
    const gl = await T.als("gl@demo.voss.ai");
    const [, c2] = bkpMitStufe(2);
    expect((await gl.post(pfad(`/pakete/${c2}/entscheide`), { art: "freigabe" })).statusCode).toBe(201);
    expect((await gl.post(pfad(`/pakete/${c2}/entscheide`), { art: "freigabe" })).statusCode).toBe(409);
  });
  it("Verhandeln und Ablehnen verlangen eine Begründung", async () => {
    const gl = await T.als("gl@demo.voss.ai");
    const [, , c3] = bkpMitStufe(2);
    expect((await gl.post(pfad(`/pakete/${c3}/entscheide`), { art: "verhandeln" })).statusCode).toBe(400);
    expect((await gl.post(pfad(`/pakete/${c3}/entscheide`), { art: "verhandeln", begruendung: "Preis zu hoch" })).statusCode).toBe(201);
  });
  it("Entscheide erscheinen in der Projektübersicht mit Person und Rolle", async () => {
    const u = await T.als("lesen@demo.voss.ai");
    const E = (await u.get(pfad("/entscheide"))).json();
    expect(E.length).toBeGreaterThanOrEqual(4);
    expect(E[0]).toMatchObject({ art: "freigabe", benutzer: "Eva Kaufmann", rolle: "einkauf" });
  });
});

describe("Regelwerk", () => {
  it("nur Geschäftsleitung und Administration ändern es; Änderung wirkt auf Freigabestufen", async () => {
    const el = await T.als("el@demo.voss.ai"), gl = await T.als("gl@demo.voss.ai");
    expect((await el.put("/api/regelwerk", { A: 50000, B: 150000, regeln: {} })).statusCode).toBe(403);
    expect((await gl.put("/api/regelwerk", { A: 200000, B: 100000, regeln: {} })).statusCode).toBe(400);
    const r = await gl.put("/api/regelwerk", { A: 50000, B: 200000, regeln: { werk: false } });
    expect(r.statusCode).toBe(200);
    expect((await gl.get("/api/regelwerk")).json()).toEqual({ A: 50000, B: 200000, regeln: { ...regelwerk(S.schwellen).regeln, werk: false } });
    await gl.put("/api/regelwerk", { A: 25000, B: 150000, regeln: { werk: true } });
  });
});

describe("Importe", () => {
  it("Einkauf importiert eine Bieterliste, bösartige Werte werden bereinigt", async () => {
    const u = await T.als("einkauf@demo.voss.ai");
    const r = await u.post("/api/bieter/import", { csv: "Firma;BKP;Bewertung\n<script>x</script> AG;281 <b>;9\nMuster AG;281;4,5", dateiname: "bieter.csv" });
    expect(r.statusCode).toBe(200);
    expect(r.json().anzahl).toBe(2);
    const d = (await u.get(pfad("/cockpit"))).json();
    expect(d.BIETER.map((b: any) => b.bkp)).toEqual([["281"], ["281"]]);
    expect(d.BIETER[0].rating).toBe(5);
  });
  it("Nur-Lesen darf nicht importieren", async () => {
    const u = await T.als("lesen@demo.voss.ai");
    expect((await u.post("/api/bieter/import", { csv: "Firma;BKP\nX;281" })).statusCode).toBe(403);
  });
  it("LV-Import ersetzt nur die BKP aus der Datei", async () => {
    const u = await T.als("einkauf@demo.voss.ai");
    const r = await u.post(pfad("/lv/import"), { csv: "BKP;Text;Menge;Einheit;Gewicht\n281;Vinyl neu;1'700;m²;80" });
    expect(r.statusCode).toBe(200);
    const d = (await u.get(pfad("/cockpit"))).json();
    expect(d.LV["281"]).toEqual([["Vinyl neu", 1700, "m²", 80]]);
    expect(d.LV["282"]).toEqual(S.LV["282"]);
  });
});

describe("Benutzerverwaltung", () => {
  it("Administration legt Benutzer an; neuer Benutzer kann sich anmelden", async () => {
    const a = await T.als("admin@demo.voss.ai");
    const r = await a.post("/api/benutzer", { email: "neu@demo.voss.ai", name: "Nora Neu", rolle: "einkauf", passwort: "sicheres-passwort" });
    expect(r.statusCode).toBe(201);
    expect((await T.anmelden("neu@demo.voss.ai", "sicheres-passwort")).status).toBe(200);
    expect((await a.post("/api/benutzer", { email: "kurz@demo.voss.ai", name: "K", rolle: "einkauf", passwort: "kurz" })).statusCode).toBe(400);
  });
  it("deaktivierte Benutzer verlieren ihre Sitzung", async () => {
    const a = await T.als("admin@demo.voss.ai"), n = await T.als("neu@demo.voss.ai", "sicheres-passwort");
    expect((await n.get("/api/auth/me")).statusCode).toBe(200);
    const id = (await a.get("/api/benutzer")).json().find((u: any) => u.email === "neu@demo.voss.ai").id;
    expect((await a.patch(`/api/benutzer/${id}`, { aktiv: false })).statusCode).toBe(200);
    expect((await n.get("/api/auth/me")).statusCode).toBe(401);
    expect((await T.anmelden("neu@demo.voss.ai", "sicheres-passwort")).status).toBe(401);
  });
  it("Administration kann sich nicht selbst aussperren", async () => {
    const a = await T.als("admin@demo.voss.ai");
    const me = (await a.get("/api/auth/me")).json();
    expect((await a.patch(`/api/benutzer/${me.id}`, { aktiv: false })).statusCode).toBe(400);
  });
  it("andere Rollen sehen die Benutzerverwaltung nicht", async () => {
    expect((await (await T.als("gl@demo.voss.ai")).get("/api/benutzer")).statusCode).toBe(403);
  });
});

describe("Prüfprotokoll", () => {
  it("protokolliert Entscheide und ist als Kette intakt", async () => {
    const gl = await T.als("gl@demo.voss.ai");
    const d = (await gl.get("/api/audit")).json();
    expect(d.kette.ok).toBe(true);
    const aktionen = d.eintraege.map((e: any) => e.aktion);
    for (const a of ["entscheid.freigabe", "regelwerk.geaendert", "bieter.importiert", "benutzer.angelegt", "login", "login.fehlgeschlagen"]) expect(aktionen).toContain(a);
  });
  it("Einkauf sieht das Protokoll nicht", async () => {
    expect((await (await T.als("einkauf@demo.voss.ai")).get("/api/audit")).statusCode).toBe(403);
  });
  it("lässt sich nicht ändern oder löschen", async () => {
    await expect(T.db.query("UPDATE audit_log SET aktion = 'x'")).rejects.toThrow(/unveränderlich/);
    await expect(T.db.query("DELETE FROM audit_log")).rejects.toThrow(/unveränderlich/);
  });
  it("erkennt Manipulation, auch wenn der Trigger umgangen wird", async () => {
    await T.db.exec("ALTER TABLE audit_log DISABLE TRIGGER audit_keine_aenderung");
    const [e] = await T.db.query<{ id: number }>("SELECT id FROM audit_log WHERE mandant_id = $1 AND aktion = 'entscheid.freigabe' LIMIT 1", [T.demo.mandantId]);
    await T.db.query("UPDATE audit_log SET details = '{\"betrag\": 1}' WHERE id = $1", [e!.id]);
    await T.db.exec("ALTER TABLE audit_log ENABLE TRIGGER audit_keine_aenderung");
    const k = await pruefeKette(T.db, T.demo.mandantId);
    expect(k.ok).toBe(false);
    expect(k.bruchBei).toBe(e!.id);
  });
});
