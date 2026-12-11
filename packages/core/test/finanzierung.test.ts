import { describe, expect, it } from "vitest";
import {
  antragHindernis, berichtKennzahlen, kreditStand, kwFuerFortschritt, planFortschritt, prognose, REFERENZSZENARIO, standardKredit, standardTranchen,
  type Paket
} from "../src/index.js";

const p = (x: Partial<Paket>): Paket => ({ k: "211", n: "Baumeister", q: "", a: "W", b: 100000, o: 100000, kr: "Hebel", nw: false, lz: 2, mk: 10, src: "", sp: "", ...x });

describe("Endkostenprognose", () => {
  it("offene Pakete: Bestangebot plus Reserve für Unvorhergesehenes", () => {
    const r = prognose({ P: [p({ o: 100000 })], vergeben: {}, heuteKW: 1 });
    expect(r.summe.prognose).toBe(103000);
    expect(r.summe.ampel).toBe("gelb");
  });
  it("vergebene Pakete: Vergabesumme, genehmigte und gewichtete offene Nachträge, Reserve nur auf Werkleistungen", () => {
    const r = prognose({
      P: [p({}), p({ k: "258", a: "L", b: 50000, o: 50000 })],
      vergeben: { "211": 98000, "258": 49000 },
      nachtraege: [
        { bkp: "211", nr: "N1", titel: "Zusatzdurchbruch", betrag: 4000, status: "genehmigt" },
        { bkp: "211", nr: "N2", titel: "Regie", betrag: 2000, status: "offen" },
        { bkp: "211", nr: "N3", titel: "abgelehnt", betrag: 9000, status: "abgelehnt" }
      ],
      heuteKW: 1, regeln: { reserveVergeben: 2, nachtragAnteil: 50 }
    });
    const b = r.pakete[0]!;
    expect(b.prognose).toBeCloseTo(98000 + 4000 + 1000 + 1960);
    expect(r.regeln.reserveOffen).toBe(3);
    expect(r.pakete[1]!.reserve).toBe(0);
    expect(r.summe.vergebenAnzahl).toBe(2);
    expect(r.summe.offenBrutto).toBe(2000);
    expect(r.treiber[0]!.k).toBe("211");
  });
  it("Ampel nach Schwellen", () => {
    const mk = (o: number) => prognose({ P: [p({ o })], vergeben: { "211": o }, heuteKW: 1, regeln: { reserveVergeben: 0 } }).summe.ampel;
    expect(mk(101000)).toBe("gruen");
    expect(mk(103000)).toBe("gelb");
    expect(mk(106000)).toBe("rot");
  });
  it("Terminprognose: überschrittene Bestellfrist verschiebt das Ende", () => {
    // Bestellfrist = 10 - 2 - 2 = KW 6; heute KW 9 → 3 Wochen Verzug
    const r = prognose({ P: [p({})], vergeben: {}, heuteKW: 9 });
    expect(r.termin.planEnde).toBe(16);
    expect(r.termin.prognoseEnde).toBe(19);
    expect(r.termin.ampel).toBe("rot");
    expect(prognose({ P: [p({})], vergeben: { "211": 1 }, heuteKW: 9 }).termin.verzug).toBe(0);
    // ein Paket verspätet, das Projektende hält: gelb
    const z = prognose({ P: [p({}), p({ k: "90", mk: 30 })], vergeben: {}, heuteKW: 7 });
    expect(z.termin.verzug).toBe(0);
    expect(z.termin.ampel).toBe("gelb");
  });
  it("Referenzszenario: Summen stimmen mit den Paketen überein", () => {
    const r = prognose({ P: REFERENZSZENARIO.P, vergeben: {}, heuteKW: 6 });
    expect(r.summe.budget).toBe(REFERENZSZENARIO.P.reduce((a, x) => a + x.b, 0));
    expect(r.pakete).toHaveLength(REFERENZSZENARIO.P.length);
    expect(r.summe.prognose).toBeGreaterThan(r.summe.offenAngebot);
  });
});

describe("Baufortschritt", () => {
  it("steigt kostengewichtet von 0 auf 100 %", () => {
    const P = [p({ mk: 10, a: "W" }), p({ k: "258", mk: 20, a: "L" })];
    expect(planFortschritt(P, 9)).toBe(0);
    expect(planFortschritt(P, 15)).toBe(50);
    expect(planFortschritt(P, 23)).toBe(100);
    expect(kwFuerFortschritt(P, 50)).toBe(15);
    expect(kwFuerFortschritt(P, 0)).toBe(10);
  });
});

describe("Baukredit", () => {
  it("Standardplan verteilt genau die Limite auf fünf Tranchen", () => {
    const t = standardTranchen(3_000_000);
    expect(t).toHaveLength(5);
    expect(t.reduce((a, x) => a + x.betrag, 0)).toBe(3_000_000);
    expect(t[0]!.nachweise.map(n => n.art)).toContain("baubewilligung");
  });
  it("Status: geplant, fällig (Nachweise fehlen), bereit, beantragt, ausbezahlt", () => {
    const k = standardKredit(4_000_000, "Bank");
    k.fortschritt.push({ prozent: 30, datum: "2027-04-01", von: "Bauleitung" });
    k.tranchen[0]!.nachweise.forEach(n => (n.erfuellt = true));
    k.tranchen[0]!.ausbezahlt_am = "2027-03-01";
    k.tranchen[1]!.nachweise.forEach(n => (n.erfuellt = true));
    const s = kreditStand(k, 4_100_000);
    expect(s.tranchen.map(t => t.status)).toEqual(["ausbezahlt", "bereit", "geplant", "geplant", "geplant"]);
    expect(s.naechste!.nr).toBe(2);
    expect(s.ausbezahlt).toBe(k.tranchen[0]!.betrag);
    expect(s.verfuegbar).toBe(k.limite - k.tranchen[0]!.betrag);
    k.tranchen[1]!.nachweise[0]!.erfuellt = false;
    expect(kreditStand(k, 4_100_000).tranchen[1]!.status).toBe("faellig");
    expect(antragHindernis(k.tranchen[1]!, 30)).toBe("Es fehlen noch Nachweise");
    expect(antragHindernis(k.tranchen[2]!, 30)).toBe("Baufortschritt für diese Tranche noch nicht erreicht");
  });
  it("Deckung: Prognose über Eigenmitteln plus Kredit ergibt eine Finanzierungslücke", () => {
    const k = standardKredit(4_000_000);
    expect(kreditStand(k, k.eigenmittel + k.limite + 1).ampel).toBe("rot");
    expect(kreditStand(k, (k.eigenmittel + k.limite) * 0.9).ampel).toBe("gruen");
  });
  it("Monatsbericht fasst Prognose und Kredit zusammen", () => {
    const pr = prognose({ P: REFERENZSZENARIO.P, vergeben: {}, heuteKW: 6 });
    const k = standardKredit(pr.summe.budget);
    const b = berichtKennzahlen("2027-02", pr, kreditStand(k, pr.summe.prognose), k);
    expect(b.monat).toBe("2027-02");
    expect(b.prognose).toBe(pr.summe.prognose);
    expect(b.kreditLimite).toBe(k.limite);
  });
});
