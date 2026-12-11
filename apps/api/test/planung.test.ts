import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pruefeKette } from "../src/audit.js";
import { testApp } from "./hilfen.js";

let T: Awaited<ReturnType<typeof testApp>>;
beforeAll(async () => { T = await testApp(); }, 60_000);
afterAll(async () => { await T.close(); });
const pfad = (rest = "") => `/api/projekte/${T.demo.projektId}${rest}`;

describe("Planfreigaben", () => {
  it("liefert die Demo-Pläne mit Revisionen und Freigaben", async () => {
    const u = await T.als("lesen@demo.voss.ai");
    const d = (await u.get(pfad("/planung"))).json();
    expect(d.plaene.map((p: any) => p.nr)).toEqual(["ARC-201", "FAS-401", "HLKS-301", "TWP-110"]);
    const arc = d.plaene[0];
    expect(arc.revisionen.map((r: any) => r.index)).toEqual(["A", "B", "C"]);
    expect(arc.revisionen[1].freigaben[1]).toMatchObject({ rolle: "bauherr", name: "Elias Lang", entscheid: "freigegeben" });
    expect(d.schwellen).toEqual({ A: 25000, B: 150000 });
  });

  it("Ablauf: Revision erfassen, Planung prüft, Bauherrschaft nach Stufe, Vier-Augen-Prinzip", async () => {
    const ek = await T.als("einkauf@demo.voss.ai"), el = await T.als("el@demo.voss.ai"), gl = await T.als("gl@demo.voss.ai"), le = await T.als("lesen@demo.voss.ai");
    const plan = (await ek.post(pfad("/plaene"), { nr: "ARC-301", titel: "Grundriss 3. OG", disziplin: "architektur", geschoss: "3. OG", massstab: "1:50" })).json();
    expect(plan.revisionen).toEqual([]);
    expect((await ek.post(pfad("/plaene"), { nr: "arc-301", titel: "x", disziplin: "architektur" })).statusCode).toBe(409);
    expect((await le.post(`/api/plaene/${plan.id}/revisionen`, { beschreibung: "x" })).statusCode).toBe(403);

    const r = await ek.post(`/api/plaene/${plan.id}/revisionen`, { beschreibung: "Küche gespiegelt", verfasser: "Atelier", aenderung: { grund: "bauherr", termin_tage: 2, kosten: [{ bkp: "258", ebkp: "J01", betrag: 40000 }] } });
    expect(r.statusCode).toBe(201);
    const rev = r.json();
    expect(rev.index).toBe("A");
    const fr = (who: typeof ek, body: object) => who.post(`/api/planrevisionen/${rev.id}/freigabe`, body);

    // Bauherrschaft vor Planung: falsche Reihenfolge
    expect((await fr(el, { rolle: "bauherr", entscheid: "freigegeben" })).statusCode).toBe(409);
    // wer erfasst hat, prüft nicht selbst
    expect((await fr(ek, { rolle: "planung", entscheid: "freigegeben" })).json().fehler).toMatch(/Vier-Augen/);
    expect((await fr(le, { rolle: "planung", entscheid: "freigegeben" })).statusCode).toBe(403);
    expect((await fr(el, { rolle: "planung", entscheid: "freigegeben", kommentar: "geprüft" })).statusCode).toBe(201);
    // Stufe B (CHF 40 000): Einkauf darf nicht, Einkaufsleitung hat schon für die Planung unterschrieben
    expect((await fr(ek, { rolle: "bauherr", entscheid: "freigegeben" })).statusCode).toBe(403);
    expect((await fr(el, { rolle: "bauherr", entscheid: "freigegeben" })).statusCode).toBe(409);
    expect((await fr(gl, { rolle: "bauherr", entscheid: "zurueckgewiesen" })).statusCode).toBe(400); // Begründung fehlt
    const ok = await fr(gl, { rolle: "bauherr", entscheid: "freigegeben", kommentar: "einverstanden" });
    expect(ok.statusCode).toBe(201);
    const r2 = ok.json().revisionen[0];
    expect(r2.freigaben.map((f: any) => [f.rolle, f.name, f.funktion])).toEqual([["planung", "Elias Lang", "Einkaufsleitung"], ["bauherr", "Gabriela Leitner", "Geschäftsleitung"]]);
    expect((await fr(gl, { rolle: "bauherr", entscheid: "freigegeben" })).statusCode).toBe(409);

    const n = (await ek.post(`/api/plaene/${plan.id}/revisionen`, { beschreibung: "Nachführung" })).json();
    expect(n.index).toBe("B");

    const log = await T.db.query<{ aktion: string }>("SELECT aktion FROM audit_log WHERE mandant_id = $1 AND aktion LIKE 'plan.%' ORDER BY id", [T.demo.mandantId]);
    expect(log.map(l => l.aktion)).toEqual(["plan.angelegt", "plan.revision", "plan.freigegeben", "plan.freigegeben", "plan.revision"]);
    expect((await pruefeKette(T.db, T.demo.mandantId)).ok).toBe(true);
  });
});

describe("Kostenschätzung nach eBKP-H", () => {
  it("speichert einen Stand und rechnet das Total selbst nach", async () => {
    const ek = await T.als("einkauf@demo.voss.ai"), le = await T.als("lesen@demo.voss.ai");
    const body = {
      bezeichnung: "Vorprojekt Stand 1", modell: "beispiel.ifc", phase: "schaetzung", gf: 100,
      zuschlaege: { B: 0, V: 0, W: 0, Y: 0, Z: 10 },
      positionen: [{ id: "E03-fenster", code: "E03", text: "Fenster", einheit: "Stk", menge: 2, kennwert: 3000, betrag: 999999 }]
    };
    expect((await le.post(pfad("/kostenschaetzungen"), body)).statusCode).toBe(403);
    const r = await ek.post(pfad("/kostenschaetzungen"), body);
    expect(r.statusCode).toBe(201);
    expect(r.json().schaetzung).toMatchObject({ bauwerk: 6000, mwst: 600, total: 6600, genauigkeit: 15 });
    const liste = (await le.get(pfad("/planung"))).json().schaetzungen;
    expect(liste[0]).toMatchObject({ bezeichnung: "Vorprojekt Stand 1", total: 6600, benutzer: "Eva Kaufmann" });
    const d = (await le.get(`/api/kostenschaetzungen/${liste[0].id}`)).json();
    expect(d.daten.positionen[0].betrag).toBe(6000);
    expect((await ek.post(pfad("/kostenschaetzungen"), { ...body, positionen: [{ ...body.positionen[0], code: "X99" }] })).statusCode).toBe(400);
  });
});
