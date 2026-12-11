import { describe, expect, it } from "vitest";
import {
  REFERENZSZENARIO as S, ampelFuerAuftrag, bewertung, bieterFuer, bonitaetsAmpel, bonitaetVeraltet, demoAuftragsbewertungen, demoBonitaet,
  demoPruefung, maengelnote, mitBieterpruefung, nachtragsnote, scorecard, simulierePreisspiegel, LEERE_PRUEFUNG,
  type Auftragsbewertung, type Bonitaet
} from "../src/index.js";

const boni = (x: Partial<Bonitaet> = {}): Bonitaet => ({ bieter: "B1", uid: null, quelle: "manuell", stand: "2026-11-01", score: 80, ampel: "gruen", hr_status: "aktiv", betreibungen: 0, zahlungsverhalten: "gut", gruendungsjahr: 2000, limite_chf: 500_000, hinweise: [], ...x });
const bew = (x: Partial<Auftragsbewertung>): Auftragsbewertung => ({ bieter: "B1", projekt: "P", bkp: "281", abgeschlossen: "2026-01-01", auftragswert_chf: 100_000, termintreue: 5, qualitaet: 5, kostentreue: 5, nachtraege_prozent: 0, maengel: 0, ...x });

describe("Bonität", () => {
  it("Ampel aus Score, Handelsregister, Betreibungen und Zahlungsverhalten", () => {
    expect(bonitaetsAmpel(boni())).toBe("gruen");
    expect(bonitaetsAmpel(boni({ score: 60 }))).toBe("gelb");
    expect(bonitaetsAmpel(boni({ betreibungen: 1 }))).toBe("gelb");
    expect(bonitaetsAmpel(boni({ score: 30 }))).toBe("rot");
    expect(bonitaetsAmpel(boni({ hr_status: "liquidation" }))).toBe("rot");
    expect(bonitaetsAmpel(boni({ zahlungsverhalten: "schlecht" }))).toBe("rot");
  });
  it("Auftrag über der Kreditlimite wird gelb", () => {
    expect(ampelFuerAuftrag(boni(), 400_000)).toEqual({ ampel: "gruen", ueberLimite: false });
    expect(ampelFuerAuftrag(boni(), 600_000)).toEqual({ ampel: "gelb", ueberLimite: true });
  });
  it("Auskunft älter als ein halbes Jahr ist veraltet", () => {
    expect(bonitaetVeraltet(boni({ stand: "2026-01-01" }), new Date("2026-12-01"))).toBe(true);
    expect(bonitaetVeraltet(boni({ stand: "2026-10-01" }), new Date("2026-12-01"))).toBe(false);
  });
  it("Demo-Auskunft ist reproduzierbar und meistens grün", () => {
    const b = S.BIETER[0]!;
    expect(demoBonitaet(b)).toEqual(demoBonitaet(b));
    const A = S.BIETER.map(x => demoBonitaet(x).ampel);
    expect(A.filter(a => a === "gruen").length).toBeGreaterThan(S.BIETER.length * 0.7);
    expect(A).toContain("rot");
  });
});

describe("Performance", () => {
  it("Noten für Nachträge und Mängel", () => {
    expect([0, 4, 8, 12, 20].map(nachtragsnote)).toEqual([5, 4, 3, 2, 1]);
    expect([0, 2, 4, 8, 12].map(maengelnote)).toEqual([5, 4, 3, 2, 1]);
  });
  it("Scorecard verdichtet Bewertungen, Nachträge nach Auftragswert gewichtet", () => {
    const sc = scorecard("B1", [bew({ termintreue: 4, nachtraege_prozent: 2, auftragswert_chf: 300_000 }), bew({ termintreue: 2, nachtraege_prozent: 10, auftragswert_chf: 100_000, maengel: 3 }), bew({ bieter: "B2", termintreue: 1 })])!;
    expect(sc.anzahl).toBe(2);
    expect(sc.termintreue).toBe(3);
    expect(sc.nachtraege_prozent).toBe(4);
    expect(sc.maengel).toBe(1.5);
    expect(sc.gesamt).toBeCloseTo((3 * 25 + 5 * 30 + 5 * 15 + 4 * 15 + 4 * 15) / 100);
    expect(scorecard("X", [])).toBeNull();
  });
  it("Trend ab vier Bewertungen", () => {
    const L = [1, 2, 4, 5].map((n, i) => bew({ abgeschlossen: `2026-0${i + 1}-01`, termintreue: n, qualitaet: n, kostentreue: n }));
    expect(scorecard("B1", L)!.trend).toBe("besser");
    expect(scorecard("B1", L.slice(0, 3))!.trend).toBeNull();
  });
  it("Demo-Bewertungen folgen der Anzahl Aufträge", () => {
    const b = S.BIETER.find(x => x.auftr >= 3)!;
    expect(demoAuftragsbewertungen(b)).toHaveLength(Math.min(8, b.auftr));
  });
});

describe("Einfluss auf den Angebotsvergleich", () => {
  const p = S.P.find(x => x.k === "281")!;
  const m = simulierePreisspiegel(p, S.LV[p.k] ?? [], bieterFuer(p.k, S.BIETER, S.BIETER));
  it("ohne Prüfdaten bleibt alles gleich", () => {
    expect(bewertung(mitBieterpruefung(m, LEERE_PRUEFUNG))).toEqual(bewertung(m));
  });
  it("Qualitätsnote kommt aus der Scorecard", () => {
    const P = demoPruefung(S.BIETER), m2 = mitBieterpruefung(m, P);
    m2.bid.forEach(b => { if (b.perf) expect(b.quali).toBe(b.perf.gesamt); });
    expect(m2.bid.some(b => b.perf)).toBe(true);
  });
  it("rote Bonität: nie Rang 1, als gesperrt markiert", () => {
    const sieger = m.bid[bewertung(m)[0]!.i]!;
    const m2 = mitBieterpruefung(m, { performance: {}, bonitaet: { [sieger.b.id]: boni({ bieter: sieger.b.id, score: 20, ampel: "rot" }) } });
    const R = bewertung(m2);
    expect(m2.bid[R[0]!.i]!.name).not.toBe(sieger.name);
    expect(R.at(-1)!.gesperrt).toBe(true);
    expect(m2.bid[R.at(-1)!.i]!.name).toBe(sieger.name);
  });
});
