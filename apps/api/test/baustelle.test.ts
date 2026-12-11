import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PushAbo, PushDienst, PushNachricht } from "../src/push.js";
import { meldeFristen } from "../src/routes/baustelle.js";
import { testApp } from "./hilfen.js";

// Kleinstes gültiges JPEG-Kopfstück genügt der Prüfung (Signatur FF D8 FF)
const JPEG = Buffer.concat([Buffer.from("ffd8ffe000104a464946000101", "hex"), Buffer.alloc(200, 1)]).toString("base64");

describe("Baustelle", () => {
  const gesendet: PushNachricht[] = [];
  const push: PushDienst = { schluessel: async () => "x", sende: async (_a: PushAbo, n: PushNachricht) => { gesendet.push(n); return "ok"; } };
  let T: Awaited<ReturnType<typeof testApp>>;
  beforeAll(async () => { T = await testApp(undefined, { push }); });
  afterAll(async () => T.close());
  const url = (p = "") => `/api/projekte/${T.demo.projektId}/baustelle${p}`;

  it("Demo-Mandant hat die Bauphase mit festem Stichtag", async () => {
    const u = await T.als("lesen@demo.voss.ai");
    const r = await u.get(url());
    expect(r.statusCode).toBe(200);
    const b = r.json();
    expect(b.stichtag).toBe("2027-06-16");
    expect(b.vertraege).toHaveLength(12);
    expect(b.maengel).toHaveLength(9);
    expect(b.tagebuch.length).toBeGreaterThan(20);
    const l = (await u.get(url("/lage"))).json();
    expect(l.fortschritt.ist).toBeGreaterThan(50);
    expect(l.warnungen.some((f: { bkp: string; art: string }) => f.bkp === "221" && f.art === "konventionalstrafe")).toBe(true);
    expect((await u.get(url("/fortschritt"))).json().pakete).toHaveLength(12);
    // Nur lesen: nichts erfassen
    expect((await u.post(url("/maengel"), { bkp: "221", titel: "Test", quelle: "begehung", schwere: "gering", entdeckt_am: "2027-06-16", frist: "2027-06-30" })).statusCode).toBe(403);
  });

  it("Tagebuch mit Foto vom Handy, ein Eintrag je Tag, Nachtrag, Prüfprotokoll", async () => {
    const e = await T.als("einkauf@demo.voss.ai");
    const f = await e.post(url("/fotos"), { titel: "Fenster Süd", bkp: "221", mime: "image/jpeg", daten: JPEG });
    expect(f.statusCode).toBe(201);
    const foto = f.json();
    const bild = await e.get(url(`/fotos/${foto.id}`));
    expect(bild.headers["content-type"]).toBe("image/jpeg");
    expect(bild.rawPayload.subarray(0, 3).toString("hex")).toBe("ffd8ff");
    expect((await e.post(url("/fotos"), { titel: "x", mime: "image/png", daten: JPEG })).statusCode).toBe(400);

    const eintrag = { datum: "2027-06-15", wetter: "regen", tmin: 12, tmax: 17, personal: [{ firma: "Pradella Gebäudehülle AG", bkp: "221", anzahl: 4 }], arbeiten: "Fenster 3. OG versetzt", fortschritt: [{ bkp: "221", prozent: 80 }], fotos: [foto] };
    // 15.06. hat schon einen Eintrag (Demo): Konflikt
    expect((await e.post(url("/tagebuch"), eintrag)).statusCode).toBe(409);
    expect((await e.post(url("/tagebuch"), { ...eintrag, datum: "2027-06-19" })).statusCode).toBe(400); // Zukunft
    expect((await e.post(url("/tagebuch"), { ...eintrag, datum: "2027-06-12", fortschritt: [{ bkp: "999", prozent: 5 }] })).statusCode).toBe(400);
    const neu = await e.post(url("/tagebuch"), { ...eintrag, datum: "2027-06-12" });
    expect(neu.statusCode).toBe(201);
    expect((await e.post(url(`/tagebuch/${neu.json().id}/nachtrag`), { text: "Lieferschein nachgereicht" })).statusCode).toBe(200);
    const b = (await e.get(url())).json();
    const x = b.tagebuch.find((t: { datum: string }) => t.datum === "2027-06-12");
    expect(x.fotos[0].id).toBe(foto.id);
    expect(x.nachtraege[0].text).toBe("Lieferschein nachgereicht");
    expect(x.verfasser).toBe("Eva Kaufmann");
    const [a] = await T.db.query<{ n: number }>("SELECT count(*)::int AS n FROM audit_log WHERE aktion LIKE 'bautagebuch.%'");
    expect(a!.n).toBe(2);
  });

  it("Mängel: Nummer, Status, Abschluss nur mit Projektrecht", async () => {
    const e = await T.als("einkauf@demo.voss.ai"), el = await T.als("el@demo.voss.ai");
    const r = await e.post(url("/maengel"), { bkp: "221", titel: "Silikonfuge fehlt", ort: "1. OG", quelle: "begehung", schwere: "gering", entdeckt_am: "2027-06-16", frist: "2027-06-30" });
    expect(r.statusCode).toBe(201);
    expect(r.json().nr).toBe(10);
    const id = r.json().id;
    expect((await e.patch(url(`/maengel/${id}`), { status: "behoben" })).statusCode).toBe(200);
    expect((await e.patch(url(`/maengel/${id}`), { status: "erledigt" })).statusCode).toBe(403);
    expect((await el.patch(url(`/maengel/${id}`), { status: "erledigt", notiz: "Geprüft" })).statusCode).toBe(200);
    const m = (await e.get(url())).json().maengel.find((x: { id: string }) => x.id === id);
    expect(m.status).toBe("erledigt");
    expect([m.behoben_am, m.erledigt_am]).toEqual(["2027-06-16", "2027-06-16"]);
    expect(m.verlauf).toHaveLength(3);
  });

  it("Werkvertrag, Vollendung und Abnahme starten die Garantiefrist", async () => {
    const e = await T.als("einkauf@demo.voss.ai"), gl = await T.als("gl@demo.voss.ai");
    const v = { bezeichnung: "Metallbau", unternehmer: "Sorella Innenausbau AG", werkpreis: 43900, beginn: "2027-06-01", ende: "2027-06-30", strafeProTag: 200, strafeMaxProzent: 10 };
    expect((await e.put(url("/vertraege/272"), v)).statusCode).toBe(403);
    expect((await gl.put(url("/vertraege/272"), { ...v, ende: "2027-05-01" })).statusCode).toBe(400);
    expect((await gl.put(url("/vertraege/272"), v)).statusCode).toBe(200);
    expect((await gl.post(url("/vertraege/211/abnahme"), { datum: "2027-06-15", notiz: "Zwei Mängel", vorbehaltStrafe: true })).statusCode).toBe(200);
    expect((await gl.post(url("/vertraege/211/abnahme"), { datum: "2027-06-15" })).statusCode).toBe(404);
    const l = (await gl.get(url("/lage"))).json();
    const g = l.garantien.find((x: { bkp: string }) => x.bkp === "211");
    expect(g.ruegefristBis).toBe("2029-06-15");
    expect(l.fristen.some((f: { id: string }) => f.id === "vorbehalt-211")).toBe(false);
    const b = (await gl.get(url())).json();
    expect(b.vertraege.find((x: { bkp: string }) => x.bkp === "211").abnahmeNotiz).toContain("Vorbehalt Konventionalstrafe");
  });

  it("Fristen-Erinnerung per Push und Mail, einmal je Tag", async () => {
    const gl = await T.als("gl@demo.voss.ai");
    await T.db.query("INSERT INTO push_abo (mandant_id, benutzer_id, endpoint, p256dh, auth) SELECT mandant_id, id, 'https://push.example/gl', 'k', 'a' FROM benutzer WHERE email = 'gl@demo.voss.ai'");
    // Automatischer Lauf überspringt Demo-Mandanten (fester Stichtag)
    expect((await meldeFristen(T.db, push, T.app.mail)).fristen).toBe(0);
    const r = await gl.post(url("/fristen/erinnern"));
    expect(r.statusCode).toBe(200);
    expect(r.json().fristen).toBeGreaterThan(2);
    expect(r.json().push).toBe(1);
    expect(r.json().mails).toBe(2);
    expect(gesendet.at(-1)!.url).toBe("#/baustelle?tab=fristen");
    expect(gesendet.at(-1)!.titel).toMatch(/Fristen überfällig/);
    const [m] = await T.db.query<{ text: string }>("SELECT text FROM mail_ausgang WHERE anlass = 'baustelle.fristen' LIMIT 1");
    expect(m!.text).toContain("Mängelbehebung");
    expect((await gl.post(url("/fristen/erinnern"))).json().fristen).toBe(0);
    const e = await T.als("einkauf@demo.voss.ai");
    expect((await e.post(url("/fristen/erinnern"))).statusCode).toBe(403);
  });

  it("Datenexport enthält die Baustelle samt Fotos", async () => {
    const x = (await (await T.als("admin@demo.voss.ai")).get("/api/mandant/export")).json();
    expect(x.baustelle.werkvertraege.length).toBeGreaterThanOrEqual(12);
    expect(x.baustelle.maengel.length).toBeGreaterThanOrEqual(9);
    expect(x.baustelle.baufotos[0].daten_base64.replace(/\s/g, "")).toBe(JPEG);
  });

  it("andere Mandanten sehen nichts", async () => {
    const r = await T.app.inject({ method: "GET", url: url() });
    expect(r.statusCode).toBe(401);
    const e = await T.als("einkauf@demo.voss.ai");
    expect((await e.get(`/api/projekte/00000000-0000-4000-8000-000000000000/baustelle`)).statusCode).toBe(404);
  });
});
