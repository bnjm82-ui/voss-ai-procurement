import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pruefeKette } from "../src/audit.js";
import { legeMandantAn } from "../src/seed.js";
import { supportKontakt } from "../src/routes/kundenalltag.js";
import { PW, testApp } from "./hilfen.js";

let T: Awaited<ReturnType<typeof testApp>>;
beforeAll(async () => { T = await testApp(); }, 60_000);
afterAll(async () => { await T.close(); });

describe("Status und Kontakt", () => {
  it("Status ist ohne Anmeldung abrufbar und verrät keine Mandantendaten", async () => {
    const r = await T.app.inject({ method: "GET", url: "/api/status" });
    expect(r.statusCode).toBe(200);
    const s = r.json();
    expect(s.ok).toBe(true);
    expect(s.komponenten.map((k: { id: string }) => k.id)).toEqual(["api", "datenbank", "ki"]);
    expect(s.komponenten[2].zustand).toBe("regelbasiert");
    expect(r.body).not.toContain("Demo AG");
  });
  it("Kontakt: ohne Umgebungsvariablen leer (Oberfläche zeigt Platzhalter)", () => {
    expect(supportKontakt({})).toEqual({ email: null, telefon: null, zeiten: null, status_url: null });
    expect(supportKontakt({ SUPPORT_EMAIL: " support@voss.ch " }).email).toBe("support@voss.ch");
  });
});

describe("Einrichtung", () => {
  it("zeigt den Stand für einen neuen Mandanten: nichts erledigt", async () => {
    await legeMandantAn(T.db, "Neu Bau AG", { email: "admin@neubau.ch", name: "Nora Neu", rolle: "admin", passwort: PW });
    const a = await T.als("admin@neubau.ch");
    const e = (await a.get("/api/einrichtung")).json();
    expect(e.erledigt).toBe(0);
    expect(e.gesamt).toBe(4);
    expect(e.darf).toEqual({ firma: true, team: true, projekt: true, rollen: true });

    // Firma
    expect((await a.put("/api/einrichtung/firma", { firma: "Neu Bau AG", adresse: "Bahnhofstrasse 1", plz_ort: "8001 Zürich", uid: "CHE-123.456.789" })).statusCode).toBe(200);
    // Team: Einladung mit Einmal-Passwort, Wechsel bei erster Anmeldung erzwungen
    const inv = await a.post("/api/einrichtung/einladen", { email: "gl@neubau.ch", name: "Gina Leiter", rolle: "geschaeftsleitung" });
    expect(inv.statusCode).toBe(201);
    const pw = inv.json().startpasswort as string;
    expect(pw).toHaveLength(14);
    const gl = await T.als("gl@neubau.ch", pw);
    expect((await gl.get("/api/auth/me")).json().passwortWechsel).toBe(true);
    expect((await a.post("/api/einrichtung/einladen", { email: "GL@neubau.ch", name: "Doppelt", rolle: "lesen" })).statusCode).toBe(409);
    // Projekt mit Paketen
    const p = (await a.post("/api/projekte", { name: "Neubau Werkhof", kurz: "Werkhof" })).json();
    await a.post(`/api/projekte/${p.id}/pakete/import`, { csv: "BKP;Bezeichnung;Budget\n211;Baumeister;500000\n", dateiname: "p.csv" });
    // Rollen
    expect((await a.post("/api/einrichtung/rollen-geprueft")).statusCode).toBe(200);

    const f = (await a.get("/api/einrichtung")).json();
    expect(f.schritte).toEqual({ firma: true, team: true, projekt: true, rollen: true });
    expect(f.firma.uid).toBe("CHE-123.456.789");
    expect((await a.get("/api/auth/me")).json().mandant.name).toBe("Neu Bau AG");
    const [m] = await T.db.query<{ id: string }>("SELECT id FROM mandant WHERE name = 'Neu Bau AG'");
    expect((await pruefeKette(T.db, m!.id)).ok).toBe(true);
  });
  it("nur die Administration pflegt Firma und lädt ein", async () => {
    const el = await T.als("el@demo.voss.ai");
    expect((await el.put("/api/einrichtung/firma", { firma: "Übernahme AG" })).statusCode).toBe(403);
    expect((await el.post("/api/einrichtung/einladen", { email: "x@y.ch", name: "X", rolle: "admin" })).statusCode).toBe(403);
    expect((await el.post("/api/einrichtung/rollen-geprueft")).statusCode).toBe(403);
    const e = (await el.get("/api/einrichtung")).json();
    expect(e.darf.projekt).toBe(true);
    expect(e.darf.firma).toBe(false);
  });
});

describe("Support-Anfragen", () => {
  it("legt eine Anfrage an, protokolliert sie und zeigt sie nur berechtigten Personen", async () => {
    const ek = await T.als("einkauf@demo.voss.ai");
    const r = await ek.post("/api/support/tickets", { kategorie: "fehler", dringlichkeit: "hoch", betreff: "Import bricht ab", text: "Beim Import der CSV kommt eine Fehlermeldung.", kontext: { ansicht: "#/data" } });
    expect(r.statusCode).toBe(201);
    const t = r.json();
    expect(t.nummer).toBeGreaterThan(0);
    expect(t.status).toBe("offen");

    expect((await ek.get("/api/support/tickets")).json()).toHaveLength(1);
    const lesen = await T.als("lesen@demo.voss.ai");
    expect((await lesen.get("/api/support/tickets")).json()).toHaveLength(0);
    const admin = await T.als("admin@demo.voss.ai");
    const alle = (await admin.get("/api/support/tickets")).json();
    expect(alle[0].benutzer).toBe("Eva Kaufmann");
    // Fremder Mandant sieht nichts
    const fremd = await T.als("admin@neubau.ch");
    expect((await fremd.get("/api/support/tickets")).json()).toHaveLength(0);
    expect((await fremd.post(`/api/support/tickets/${t.id}/erledigt`)).statusCode).toBe(404);
    expect((await lesen.post(`/api/support/tickets/${t.id}/erledigt`)).statusCode).toBe(404);
    expect((await ek.post(`/api/support/tickets/${t.id}/erledigt`)).json().status).toBe("erledigt");

    const audit = (await admin.get("/api/audit")).json().eintraege as { aktion: string }[];
    expect(audit.some(a => a.aktion === "support.anfrage")).toBe(true);
  });
  it("prüft die Eingaben", async () => {
    const ek = await T.als("einkauf@demo.voss.ai");
    expect((await ek.post("/api/support/tickets", { kategorie: "unbekannt", betreff: "abc", text: "zu kurz" })).statusCode).toBe(400);
    expect((await T.app.inject({ method: "POST", url: "/api/support/tickets", headers: { "x-voss": "1" }, payload: {} })).statusCode).toBe(401);
  });
  it("gehört zum Datenexport des Mandanten", async () => {
    const admin = await T.als("admin@demo.voss.ai");
    const x = (await admin.get("/api/mandant/export")).json();
    expect(x.support.length).toBeGreaterThan(0);
  });
});
