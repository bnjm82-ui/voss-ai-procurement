import { describe, expect, it } from "vitest";
import {
  anforderungen, demoAbwicklung, garantiefristen, nachweisStatus, pruefeNachtrag, pruefeRechnung, sicherheitBetrag, vertragsreife, vorgabeSatz,
  MWST_SATZ, type Nachtrag, type Nachweis, type Rechnung, type Vertrag
} from "../src/index.js";

const heute = new Date("2026-12-11T10:00:00Z");
const S = { A: 25000, B: 150000 };
const v: Vertrag = {
  bkp: "211", bezeichnung: "Baumeister", unternehmer: { id: "B010", name: "Muster Bau AG", ort: "Bern" }, summe: 300_000, art: "W", preisart: "Einheitspreis",
  positionen: [{ nr: "211.010", t: "Durchbruch Beton", u: "Stk", ep: 1200 }, { nr: "211.020", t: "Schacht", u: "m", ep: 450 }], unterzeichnet: "2026-10-01", abnahme: null
};
const nt = (x: Partial<Nachtrag>): Nachtrag => ({ id: "n1", bkp: "211", nr: "N-211-01", titel: "Test", grund: "Bestellungsänderung", eingereicht: "2026-12-01", angekuendigt: true, status: "offen", betrag: 12000, positionen: [{ nr: "1", t: "Durchbruch", menge: 10, u: "Stk", ep: 1200, vertragNr: "211.010" }], ...x });

describe("SIA 118 Sätze und Fristen", () => {
  it("Rückbehalt/Sicherheit 10 %, ab CHF 500'000 5 %, höchstens CHF 2 Mio.", () => {
    expect(vorgabeSatz(300_000)).toBe(0.1);
    expect(vorgabeSatz(500_000)).toBe(0.05);
    expect(sicherheitBetrag({ summe: 300_000 })).toBe(30_000);
    expect(sicherheitBetrag({ summe: 60_000_000 })).toBe(2_000_000);
  });
  it("Rügefrist 2 Jahre, Verjährung 5 Jahre ab Abnahme", () => {
    const g = garantiefristen("2025-02-01", heute);
    expect(g.ruegefristEnde).toBe("2027-02-01");
    expect(g.verjaehrung).toBe("2030-02-01");
    expect(g.phase).toBe("ruegefrist");
    expect(g.ampel).toBe("gelb"); // weniger als 90 Tage bis Ende Rügefrist
    expect(garantiefristen("2023-01-10", heute).phase).toBe("verjaehrung");
    expect(garantiefristen("2020-01-10", heute).ampel).toBe("rot");
  });
});

describe("Nachtragsprüfung", () => {
  it("Vertragspreise eingehalten: freigeben, Stufe nach Betrag", () => {
    const p = pruefeNachtrag(nt({}), v, [], S);
    expect(p.empfehlung).toBe("freigeben");
    expect(p.empfohlen).toBe(12000);
    expect(p.stufe).toBe(0);
  });
  it("überhöhter Einheitspreis wird auf Vertragspreis gesetzt", () => {
    const p = pruefeNachtrag(nt({ betrag: 13440, positionen: [{ nr: "1", t: "x", menge: 10, u: "Stk", ep: 1344, vertragNr: "211.010" }] }), v, [], S);
    expect(p.empfohlen).toBe(12000);
    expect(p.empfehlung).toBe("verhandeln");
  });
  it("Rechenfehler und Mehrmenge im Pauschalvertrag", () => {
    expect(pruefeNachtrag(nt({ betrag: 13000 }), v, [], S).befunde.some(b => b.art === "bad")).toBe(true);
    const p = pruefeNachtrag(nt({ grund: "Mehrmenge" }), { ...v, preisart: "Pauschal" }, [], S);
    expect(p.empfehlung).toBe("ablehnen");
    expect(p.empfohlen).toBe(0);
  });
  it("kumuliert über 10 % der Vertragssumme: eine Stufe höher", () => {
    const frueher = nt({ id: "n0", status: "freigegeben", betrag: 25000 });
    const p = pruefeNachtrag(nt({}), v, [frueher], S);
    expect(p.eskaliert).toBe(true);
    expect(p.stufe).toBe(1);
  });
});

describe("Rechnungsprüfung", () => {
  const r = (x: Partial<Rechnung>): Rechnung => ({ id: "r1", bkp: "211", nr: "AR-1", art: "Abschlag", datum: "2026-12-01", leistungKumuliert: 150_000, nachtraege: [], rueckbehaltAbgezogen: 15_000, bisherBezahlt: 0, mwstSatz: MWST_SATZ, gefordert: 145_935, status: "offen", ...x });
  it("korrekte Abschlagsrechnung mit 10 % Rückbehalt", () => {
    const p = pruefeRechnung(r({}), v, [], 0.5, S);
    expect(p.rueckbehalt).toBe(15_000);
    expect(p.netto).toBe(135_000);
    expect(p.zahlbar).toBeCloseTo(145_935, 2);
    expect(p.ampel).toBe("gruen");
  });
  it("Leistungsstand über Bauleitung und nicht freigegebener Nachtrag werden gekürzt", () => {
    const n = nt({ id: "nx", betrag: 9000 });
    const p = pruefeRechnung(r({ leistungKumuliert: 189_000, nachtraege: ["nx"] }), v, [n], 0.5, S);
    expect(p.leistungGeprueft).toBe(150_000);
    expect(p.ampel).toBe("rot");
  });
  it("Schlussrechnung: Rückbehalt erst mit Sicherheit abgelöst", () => {
    const va = { ...v, abnahme: "2026-11-30" };
    const s = r({ art: "Schluss", leistungKumuliert: 300_000, bisherBezahlt: 240_000, rueckbehaltAbgezogen: 0 });
    expect(pruefeRechnung(s, va, [], 1, S, false).rueckbehalt).toBe(30_000);
    expect(pruefeRechnung(s, va, [], 1, S, true).rueckbehalt).toBe(0);
  });
});

describe("Versicherungen, Garantien, Vertragsreife", () => {
  const n = (x: Partial<Nachweis>): Nachweis => ({ id: "x", unternehmer: "B010", typ: "haftpflicht", aussteller: "AXA", nummer: "1", betrag: 5_000_000, gueltigBis: "2027-12-31", ...x });
  const voll = [n({}), n({ id: "e", typ: "eignung", betrag: null }), n({ id: "s", typ: "sozial", betrag: null }), n({ id: "l", typ: "gav", betrag: null }), n({ id: "g", typ: "erfuellung", betrag: 30_000 })];
  it("Ampel: abgelaufen rot, bald ablaufend gelb, Deckung zu tief rot", () => {
    const a = anforderungen(v, heute).find(x => x.typ === "haftpflicht")!;
    expect(nachweisStatus(a, [n({ gueltigBis: "2026-12-01" })], heute).ampel).toBe("rot");
    expect(nachweisStatus(a, [n({ betrag: 2_000_000 })], heute).ampel).toBe("rot");
    expect(nachweisStatus({ ...a, bis: null }, [n({ gueltigBis: "2027-01-20" })], heute).ampel).toBe("gelb");
    expect(nachweisStatus(a, [n({})], heute).ampel).toBe("gruen");
  });
  it("Unterzeichnung gesperrt ohne Nachweise oder bei roter Bonität", () => {
    expect(vertragsreife(v, [], heute).bereit).toBe(false);
    expect(vertragsreife(v, voll, heute).bereit).toBe(true);
    expect(vertragsreife(v, voll.filter(x => x.typ !== "gav"), heute).bereit).toBe(false); // Solidarhaftung: GAV-Nachweis Pflicht
    expect(vertragsreife(v, voll, heute, { ampel: "rot" }).bereit).toBe(false);
    expect(vertragsreife(v, voll, heute, { ampel: "gelb", ueberLimite: true }).ampel).toBe("gelb");
  });
  it("Demo-Daten sind vollständig und prüfbar", () => {
    const V: Vertrag[] = [v, { ...v, bkp: "112", abnahme: "2025-02-01", unternehmer: { id: "B001", name: "A", ort: "Z" } }, { ...v, bkp: "222", preisart: "Pauschal", unternehmer: { id: "B002", name: "B", ort: "Z" } }];
    const d = demoAbwicklung(V, heute);
    expect(d.nachtraege.length).toBeGreaterThan(2);
    expect(d.rechnungen.some(r => r.art === "Schluss")).toBe(true);
    for (const x of d.nachtraege) expect(() => pruefeNachtrag(x, V.find(y => y.bkp === x.bkp)!, d.nachtraege, S)).not.toThrow();
    for (const x of d.rechnungen) expect(pruefeRechnung(x, V.find(y => y.bkp === x.bkp)!, d.nachtraege, d.leistungsstand[x.bkp]!, S).zahlbar).toBeGreaterThanOrEqual(0);
  });
});
