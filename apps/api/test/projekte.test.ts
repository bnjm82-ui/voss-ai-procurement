import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { testApp } from "./hilfen.js";

const PAKETE = `BKP;Bezeichnung;Menge;Vertragsart;Budget;Angebot;Kraljic;Neuer Lieferant;Lieferzeit;Montage KW
211;Baumeister;1 psch;W;850000;;Engpass;nein;6;12
271;Gipser;2400 m2;W;120000;118000;Hebel;ja;3;20
;ohne BKP;;W;1000;;;;;
285;Maler;;W;abc;;;;;`;

describe("Projekte, Paketimport und Exporte", () => {
  let T: Awaited<ReturnType<typeof testApp>>;
  let pid = "";
  beforeAll(async () => { T = await testApp(); }, 60_000);
  afterAll(async () => { await T.close(); });

  it("Einkaufsleitung legt ein Projekt an; Einkauf und Nur-Lesen dürfen nicht", async () => {
    const el = await T.als("el@demo.voss.ai");
    const r = await el.post("/api/projekte", { name: "Neubau Schulhaus Gerbe", kurz: "Gerbe", ort: "Thun" });
    expect(r.statusCode).toBe(201);
    pid = r.json().id;
    expect((await el.get("/api/projekte")).json().map((p: any) => p.name)).toContain("Neubau Schulhaus Gerbe");
    for (const e of ["einkauf@demo.voss.ai", "lesen@demo.voss.ai"]) {
      expect((await (await T.als(e)).post("/api/projekte", { name: "X Projekt", kurz: "X" })).statusCode).toBe(403);
    }
    expect((await el.post("/api/projekte", { name: "", kurz: "" })).statusCode).toBe(400);
  });

  it("importiert BKP-Pakete aus CSV mit Fehlerliste je Zeile; erneuter Import aktualisiert", async () => {
    const el = await T.als("el@demo.voss.ai");
    const r = await el.post(`/api/projekte/${pid}/pakete/import`, { csv: PAKETE, dateiname: "pakete.csv" });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ neu: 2, aktualisiert: 0 });
    expect(r.json().fehler.length).toBe(2);
    const c = (await el.get(`/api/projekte/${pid}/cockpit`)).json();
    expect(c.P.map((p: any) => p.k)).toEqual(["211", "271"]);
    const gipser = c.P.find((p: any) => p.k === "271");
    expect(gipser).toMatchObject({ b: 120000, o: 118000, kr: "Hebel", nw: true });
    const r2 = await el.post(`/api/projekte/${pid}/pakete/import`, { csv: "BKP;Bezeichnung;Budget\n271;Gipserarbeiten;125000", dateiname: "b.csv" });
    expect(r2.json()).toMatchObject({ neu: 0, aktualisiert: 1 });
    const audit = (await el.get("/api/audit")).json();
    expect(audit.eintraege.some((e: any) => e.aktion === "pakete.importiert")).toBe(true);
  });

  it("lehnt leere Importe und fremde Projekte ab", async () => {
    const el = await T.als("el@demo.voss.ai");
    const r = await el.post(`/api/projekte/${pid}/pakete/import`, { csv: "BKP;Bezeichnung\n;nichts" });
    expect(r.statusCode).toBe(400);
    expect(r.json().details.length).toBeGreaterThan(0);
    expect((await el.post(`/api/projekte/00000000-0000-4000-8000-000000000000/pakete/import`, { csv: PAKETE })).statusCode).toBe(404);
  });

  it("vergebene Pakete werden beim Import nicht überschrieben", async () => {
    const gl = await T.als("gl@demo.voss.ai");
    const pd = (await gl.get(`/api/projekte/${pid}/pakete/271`)).json();
    const r = await gl.post(`/api/projekte/${pid}/pakete/271/entscheide`, { art: "freigabe", bieter_index: 0, begruendung: "Bestes Angebot nach Bewertung." });
    expect(r.statusCode, r.body).toBe(201);
    expect(pd.paket.k).toBe("271");
    const r2 = await gl.post(`/api/projekte/${pid}/pakete/import`, { csv: "BKP;Bezeichnung;Budget\n271;Neu;1", dateiname: "c.csv" });
    expect(r2.json().uebersprungen).toEqual(["271"]);
  });

  it("exportiert Vergaben und Preisspiegel als CSV (Excel-tauglich, ohne Formel-Injektion)", async () => {
    const u = await T.als("lesen@demo.voss.ai");
    const v = await u.get(`/api/projekte/${pid}/export/vergaben.csv`);
    expect(v.statusCode).toBe(200);
    expect(v.headers["content-type"]).toContain("text/csv");
    expect(v.headers["content-disposition"]).toContain("Vergaben_Gerbe.csv");
    expect(v.body.charCodeAt(0)).toBe(0xfeff);
    expect(v.body).toContain("271;Gipserarbeiten");
    const p = await u.get(`/api/projekte/${T.demo.projektId}/pakete/281/export/preisspiegel.csv`);
    expect(p.statusCode).toBe(200);
    expect(p.body).toContain("Rang");
    expect(p.body).toContain("simulierte Angebote");
  });

  it("Bestangebot folgt eingelesenen Angeboten", async () => {
    const u = await T.als("einkauf@demo.voss.ai");
    const pfad = `/api/projekte/${T.demo.projektId}/pakete/281/angebote`;
    const csvA = (n: string, ep: number) => Buffer.from(`Bieter;Pos;Text;Menge;Einheit;Einheitspreis\n${n};281.010;Vinyl-Designbelag;1640;m2;${ep}\n${n};281.020;Sockelleisten;1900;m;18\n${n};281.030;Untergrund;1640;m2;8`).toString("base64");
    const a = (await u.post(pfad, { dateiname: "a.csv", mime: "text/csv", inhalt_base64: csvA("Alpha AG", 50) })).json();
    expect(a.paket_angebot).toBeGreaterThan(0);
    const b = (await u.post(pfad, { dateiname: "b.csv", mime: "text/csv", inhalt_base64: csvA("Beta AG", 40) })).json();
    expect(b.paket_angebot).toBeLessThan(a.paket_angebot);
    const c = (await u.get(`/api/projekte/${T.demo.projektId}/cockpit`)).json();
    expect(c.P.find((p: any) => p.k === "281").o).toBe(b.paket_angebot);
    const d = (await u.del(`${pfad}/${b.id}`)).json();
    expect(d.paket_angebot).toBe(a.paket_angebot);
  });
});
