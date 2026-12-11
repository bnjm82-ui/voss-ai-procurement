import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pruefeKette } from "../src/audit.js";
import { heuteKw } from "../src/routes/finanzierung.js";
import { testApp } from "./hilfen.js";

let T: Awaited<ReturnType<typeof testApp>>;
let url: string;
beforeAll(async () => { T = await testApp(); url = `/api/projekte/${T.demo.projektId}`; }, 60_000);
afterAll(async () => { await T.close(); });

describe("Prognose und Baukredit", () => {
  it("liefert Prognose, Kreditstand und frühere Berichte; Investor (Nur lesen) darf lesen, aber nichts ändern", async () => {
    const l = await T.als("lesen@demo.voss.ai");
    const r = await l.get(`${url}/finanzierung`);
    expect(r.statusCode).toBe(200);
    const f = r.json();
    expect(f.heute_kw).toBe(6);
    expect(f.prognose.pakete).toHaveLength(30);
    expect(f.prognose.summe.ampel).toBe("gelb");
    expect(f.kredit.bank).toContain("fiktiv");
    expect(f.kreditstand.tranchen[0].status).toBe("faellig");
    expect(f.berichte).toHaveLength(2);
    expect(f.darf).toMatchObject({ pflegen: false, beantragen: false, hochladen: false });
    expect((await l.post(`${url}/finanzierung/fortschritt`, { prozent: 10, datum: "2027-03-01" })).statusCode).toBe(403);
  });

  it("Vergaben fliessen mit der Vergabesumme ein", async () => {
    const gl = await T.als("gl@demo.voss.ai");
    const vor = (await gl.get(`${url}/finanzierung`)).json().prognose.summe;
    await T.db.query(`INSERT INTO entscheid (mandant_id, paket_id, art, stufe, betrag, benutzer_id)
      SELECT p.mandant_id, p.id, 'freigabe', 1, p.angebot - 5000, (SELECT id FROM benutzer WHERE email = 'gl@demo.voss.ai') FROM paket p WHERE p.projekt_id = $1 AND p.bkp = '211'`, [T.demo.projektId]);
    const nach = (await gl.get(`${url}/finanzierung`)).json().prognose;
    expect(nach.summe.vergebenAnzahl).toBe(vor.vergebenAnzahl + 1);
    expect(nach.pakete.find((p: { k: string }) => p.k === "211").vergeben).toBe(true);
  });

  it("Tranche: erst mit allen Nachweisen beantragbar, nur durch die Geschäftsleitung; Auszahlung verbuchen", async () => {
    const gl = await T.als("gl@demo.voss.ai"), el = await T.als("el@demo.voss.ai");
    expect((await gl.post(`${url}/finanzierung/tranchen/1/antrag`)).json().fehler).toBe("Es fehlen noch Nachweise");
    // Einkaufsleitung belegt den fehlenden Nachweis, darf aber nicht beantragen
    const n = await el.put(`${url}/finanzierung/tranchen/1/nachweise/vergaben`, { erfuellt: true });
    expect(n.statusCode).toBe(200);
    expect(n.json().tranchen[0].status).toBe("bereit");
    expect((await el.post(`${url}/finanzierung/tranchen/1/antrag`)).statusCode).toBe(403);
    const a = await gl.post(`${url}/finanzierung/tranchen/1/antrag`);
    expect(a.statusCode).toBe(200);
    expect(a.json().tranchen[0].status).toBe("beantragt");
    expect((await el.put(`${url}/finanzierung/tranchen/1/nachweise/vergaben`, { erfuellt: false })).statusCode).toBe(409);
    expect((await gl.post(`${url}/finanzierung/tranchen/2/antrag`)).json().fehler).toBe("Baufortschritt für diese Tranche noch nicht erreicht");
    const z = await gl.post(`${url}/finanzierung/tranchen/1/auszahlung`, { betrag: 500000, datum: "2027-03-02" });
    expect(z.json().ausbezahlt).toBe(500000);
    expect(z.json().tranchen[0].status).toBe("ausbezahlt");
  });

  it("Baufortschritt melden schaltet die nächste Tranche frei; Kredit anpassen behält Status", async () => {
    const gl = await T.als("gl@demo.voss.ai");
    const r = await gl.post(`${url}/finanzierung/fortschritt`, { prozent: 27, datum: "2027-05-10", notiz: "Rückbau fertig" });
    expect(r.statusCode).toBe(201);
    expect(r.json().fortschritt).toBe(27);
    expect(r.json().tranchen[1].status).toBe("faellig");
    const k = (await gl.get(`${url}/finanzierung`)).json().kredit;
    const neu = await gl.put(`${url}/finanzierung/kredit`, { ...k, bank: "Andere Bank AG", tranchen: k.tranchen.map((t: object) => ({ ...t, ausbezahlt_am: null })) });
    expect(neu.statusCode).toBe(200);
    expect(neu.json().tranchen[0].ausbezahlt_am).toBe("2027-03-02");
    expect(neu.json().fortschritt).toHaveLength(1);
    expect((await gl.put(`${url}/finanzierung/kredit`, { ...k, tranchen: k.tranchen.slice(1) })).statusCode).toBe(409);
  });

  it("Regeln der Prognose: Rot unter Gelb wird abgelehnt", async () => {
    const gl = await T.als("gl@demo.voss.ai");
    expect((await gl.put(`${url}/finanzierung/regeln`, { reserveOffen: 3, reserveVergeben: 1, nachtragAnteil: 50, gelbAb: 5, rotAb: 2, terminGelbAb: 1, terminRotAb: 3 })).statusCode).toBe(400);
    expect((await gl.put(`${url}/finanzierung/regeln`, { reserveOffen: 0, reserveVergeben: 0, nachtragAnteil: 50, gelbAb: 2, rotAb: 5, terminGelbAb: 1, terminRotAb: 3 })).statusCode).toBe(200);
    expect((await gl.get(`${url}/finanzierung`)).json().regeln.reserveOffen).toBe(0);
  });

  it("Monatsbericht friert die Kennzahlen ein", async () => {
    const gl = await T.als("gl@demo.voss.ai");
    const r = await gl.post(`${url}/berichte`, { monat: "2027-02", kommentar: "Vergaben im Plan" });
    expect(r.statusCode).toBe(201);
    expect(r.json().kennzahlen.kreditAusbezahlt).toBe(500000);
    expect((await gl.get(`${url}/finanzierung`)).json().berichte[0].monat).toBe("2027-02");
    expect((await gl.post(`${url}/berichte`, { monat: "2027-13" })).statusCode).toBe(400);
  });
});

describe("Datenraum", () => {
  it("Hochladen mit Prüfsumme und Version, Abruf wird protokolliert, Löschen nur mit Projektrecht", async () => {
    const ek = await T.als("einkauf@demo.voss.ai"), l = await T.als("lesen@demo.voss.ai"), gl = await T.als("gl@demo.voss.ai");
    const start = (await l.get(`${url}/datenraum`)).json();
    expect(start.ordner).toHaveLength(7);
    expect(start.dokumente.length).toBeGreaterThanOrEqual(8);
    const inhalt = Buffer.from("Testbericht").toString("base64");
    const a = await ek.post(`${url}/datenraum`, { ordner: "berichte", name: "Monatsbericht 2027-02.pdf", typ: "application/pdf", inhalt });
    expect(a.statusCode).toBe(201);
    expect(a.json().version).toBe(1);
    expect(a.json().sha256).toHaveLength(64);
    const b = await ek.post(`${url}/datenraum`, { ordner: "berichte", name: "monatsbericht 2027-02.pdf", inhalt });
    expect(b.json().version).toBe(2);
    expect((await l.post(`${url}/datenraum`, { ordner: "berichte", name: "x.pdf", inhalt })).statusCode).toBe(403);
    expect((await ek.post(`${url}/datenraum`, { ordner: "geheim", name: "x.pdf", inhalt })).statusCode).toBe(400);

    const d = await l.get(`${url}/datenraum/${a.json().id}/datei`);
    expect(d.statusCode).toBe(200);
    expect(d.body).toBe("Testbericht");
    expect(d.headers["content-disposition"]).toContain("attachment");
    expect(d.headers["content-type"]).toBe("application/octet-stream");
    const nach = (await l.get(`${url}/datenraum`)).json();
    expect(nach.zugriffe[0]).toMatchObject({ aktion: "heruntergeladen", benutzer: "Lea Sommer" });
    expect(nach.dokumente.find((x: { id: string }) => x.id === a.json().id).abrufe).toBe(1);

    expect((await ek.del(`${url}/datenraum/${a.json().id}`)).statusCode).toBe(403);
    expect((await gl.del(`${url}/datenraum/${a.json().id}`)).statusCode).toBe(200);
    expect((await l.get(`${url}/datenraum/${a.json().id}/datei`)).statusCode).toBe(404);
  });

  it("fremde Mandanten sehen nichts; Prüfprotokoll bleibt intakt", async () => {
    const r = await T.app.inject({ method: "GET", url: `${url}/finanzierung` });
    expect(r.statusCode).toBe(401);
    expect((await pruefeKette(T.db, T.demo.mandantId)).ok).toBe(true);
  });
});

describe("Kalenderwoche", () => {
  it("ISO-Woche, Demo im Referenzszenario KW 6", () => {
    expect(heuteKw(true)).toBe(6);
    expect(heuteKw(false, new Date("2027-01-04T12:00:00Z"))).toBe(1);
    expect(heuteKw(false, new Date("2026-12-31T12:00:00Z"))).toBe(53);
  });
});
