import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { aktuellerSchritt, base32, code, pruefeCode } from "../src/auth/totp.js";
import { loescheMandant } from "../src/betrieb.js";
import { legeMandantAn } from "../src/seed.js";
import { PW, testApp } from "./hilfen.js";

describe("TOTP (RFC 6238)", () => {
  const g = base32(Buffer.from("12345678901234567890"));
  it("Base32 und Testvektoren", () => {
    expect(g).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(code(g, Math.floor(59 / 30))).toBe("287082");
    expect(code(g, Math.floor(1111111109 / 30))).toBe("081804");
    expect(code(g, Math.floor(1234567890 / 30))).toBe("005924");
  });
  it("akzeptiert ±1 Zeitfenster, lehnt Wiederholung und Unsinn ab", () => {
    const t = 1_800_000_000_000, s = aktuellerSchritt(t);
    expect(pruefeCode(g, code(g, s - 1), 0, t)).toBe(s - 1);
    expect(pruefeCode(g, code(g, s + 2), 0, t)).toBeNull();
    expect(pruefeCode(g, code(g, s), s, t)).toBeNull();
    expect(pruefeCode(g, "abc", 0, t)).toBeNull();
  });
});

describe("Sicherheit und Betrieb", () => {
  let T: Awaited<ReturnType<typeof testApp>>;
  beforeAll(async () => { T = await testApp(); }, 60_000);
  afterAll(async () => { await T.close(); });
  const login = (email: string, passwort: string, c?: string) =>
    T.app.inject({ method: "POST", url: "/api/auth/login", headers: { "x-voss": "1" }, payload: { email, passwort, ...(c ? { code: c } : {}) } });

  it("Zwei-Faktor: einrichten, aktivieren, Anmeldung nur mit Code, Wiederholung abgelehnt", async () => {
    const u = await T.als("einkauf@demo.voss.ai");
    const e = (await u.post("/api/auth/2fa/einrichten")).json();
    expect(e.uri).toMatch(/^otpauth:\/\/totp\/Voss%20AI%20Procurement:einkauf%40demo\.voss\.ai\?secret=/);
    expect((await u.post("/api/auth/2fa/aktivieren", { code: "000000" })).statusCode).toBe(400);
    const s = aktuellerSchritt();
    expect((await u.post("/api/auth/2fa/aktivieren", { code: code(e.geheimnis, s) })).statusCode).toBe(200);
    expect((await u.get("/api/auth/me")).json().zweiFaktor).toBe(true);
    const ohne = await login("einkauf@demo.voss.ai", PW);
    expect(ohne.statusCode).toBe(401);
    expect(ohne.json().zweiFaktor).toBe(true);
    // gleicher Code wie bei der Aktivierung: Wiederholung
    expect((await login("einkauf@demo.voss.ai", PW, code(e.geheimnis, s))).statusCode).toBe(401);
    const mit = await login("einkauf@demo.voss.ai", PW, code(e.geheimnis, s + 1));
    expect(mit.statusCode).toBe(200);
    // Falsches Passwort verrät nichts über 2FA
    expect((await login("einkauf@demo.voss.ai", "falsch-falsch")).json().zweiFaktor).toBeUndefined();
  });

  it("Administration setzt Passwort und Zwei-Faktor zurück; danach erst eigenes Passwort setzen", async () => {
    const admin = await T.als("admin@demo.voss.ai");
    const L = (await admin.get("/api/benutzer")).json();
    const eva = L.find((x: any) => x.email === "einkauf@demo.voss.ai");
    expect(eva.totp_aktiv).toBe(true);
    expect((await admin.patch(`/api/benutzer/${eva.id}`, { zwei_faktor_zuruecksetzen: true })).json().zweiFaktor).toBe(false);
    const r = (await admin.patch(`/api/benutzer/${eva.id}`, { passwort_zuruecksetzen: true })).json();
    expect(r.startpasswort).toHaveLength(14);
    expect((await login("einkauf@demo.voss.ai", PW)).statusCode).toBe(401);
    const u = await T.als("einkauf@demo.voss.ai", r.startpasswort);
    expect((await u.get("/api/auth/me")).json().passwortWechsel).toBe(true);
    expect((await u.get("/api/projekte")).statusCode).toBe(403);
    expect((await u.post("/api/auth/passwort", { alt: r.startpasswort, neu: r.startpasswort })).statusCode).toBe(400);
    expect((await u.post("/api/auth/passwort", { alt: r.startpasswort, neu: "ein-neues-passwort" })).statusCode).toBe(200);
    expect((await u.get("/api/projekte")).statusCode).toBe(200);
    const audit = (await admin.get("/api/audit")).json().eintraege.map((e: any) => e.aktion);
    expect(audit).toEqual(expect.arrayContaining(["2fa.aktiviert", "2fa.zurueckgesetzt", "passwort.zurueckgesetzt"]));
  });

  it("Zwei-Faktor-Pflicht im Mandanten: erst nach Einrichtung Zugriff auf Daten", async () => {
    const admin = await T.als("admin@demo.voss.ai");
    expect((await admin.put("/api/mandant", { zwei_faktor_pflicht: true })).statusCode).toBe(400);
    const e = (await admin.post("/api/auth/2fa/einrichten")).json();
    await admin.post("/api/auth/2fa/aktivieren", { code: code(e.geheimnis, aktuellerSchritt()) });
    expect((await admin.put("/api/mandant", { zwei_faktor_pflicht: true })).statusCode).toBe(200);
    const gl = await T.als("gl@demo.voss.ai");
    expect((await gl.get("/api/auth/me")).json().zweiFaktorPflicht).toBe(true);
    expect((await gl.get("/api/projekte")).statusCode).toBe(403);
    expect((await gl.post("/api/auth/2fa/deaktivieren", { passwort: PW })).statusCode).toBe(403);
    expect((await admin.put("/api/mandant", { zwei_faktor_pflicht: false })).statusCode).toBe(200);
    expect((await gl.get("/api/projekte")).statusCode).toBe(200);
    expect((await admin.post("/api/auth/2fa/deaktivieren", { passwort: PW })).statusCode).toBe(200);
  });

  it("Datenexport des Mandanten und Prüfprotokoll als CSV", async () => {
    const admin = await T.als("admin@demo.voss.ai");
    const x = await admin.get("/api/mandant/export");
    expect(x.statusCode).toBe(200);
    const d = x.json();
    expect(d.format).toBe("voss-export/1");
    expect(d.pakete).toHaveLength(30);
    expect(JSON.stringify(d.benutzer)).not.toContain("passwort_hash");
    expect(JSON.stringify(d)).not.toContain("totp_secret");
    expect((await (await T.als("gl@demo.voss.ai")).get("/api/mandant/export")).statusCode).toBe(403);
    const a = await admin.get("/api/audit/export.csv");
    expect(a.body.split("\r\n")[0]).toContain("Vorgänger-Hash");
    expect(a.body).toContain("mandant.exportiert");
  });

  it("Mandant löschen entfernt alle Daten samt Protokoll, andere Mandanten bleiben unberührt", async () => {
    const id = await legeMandantAn(T.db, "Kunde Test AG", { email: "admin@kunde.ch", name: "Kim Admin", rolle: "admin", passwort: "kunde-passwort-1" });
    const k = await T.als("admin@kunde.ch", "kunde-passwort-1");
    expect((await k.post("/api/projekte", { name: "Projekt Kunde", kurz: "PK" })).statusCode).toBe(201);
    await expect(loescheMandant(T.db, id, "Falscher Name")).rejects.toThrow("Name stimmt nicht");
    // ohne Freigabe bleibt das Protokoll gesperrt
    await expect(T.db.query("DELETE FROM audit_log WHERE mandant_id = $1", [id])).rejects.toThrow();
    expect(await loescheMandant(T.db, id, "Kunde Test AG")).toBe(true);
    for (const tab of ["benutzer", "projekt", "audit_log"]) expect((await T.db.query(`SELECT 1 FROM ${tab} WHERE mandant_id = $1`, [id])).length).toBe(0);
    await expect(T.db.query("DELETE FROM audit_log WHERE mandant_id = $1", [T.demo.mandantId])).rejects.toThrow();
    const admin = await T.als("admin@demo.voss.ai");
    expect((await admin.get("/api/audit")).json().kette.ok).toBe(true);
  });

  it("Health prüft die Datenbank", async () => {
    expect((await T.app.inject({ url: "/api/health" })).json()).toEqual({ ok: true });
  });
});
