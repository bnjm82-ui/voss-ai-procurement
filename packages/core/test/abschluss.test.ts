import { describe, expect, it } from "vitest";
import {
  REFERENZSZENARIO as S, co2Bilanz, standardNachhaltigkeit, demoNachhaltigkeit, betriebKgM2a, nachweisStand, NACHWEISE,
  schlussabrechnung, garantien, wartungsplan, wartungIcs, unterlagenListe, uebergabeStand, demoUebergabe, leereUebergabe,
  startDatum, plusDatum, zip, crc32, alsCsv
} from "../src/index.js";

describe("CO₂-Bilanz", () => {
  const d = standardNachhaltigkeit(S.projekt.gf);
  const B = co2Bilanz(S.P, d, S.projekt.gf);
  it("rechnet Menge × Faktor und amortisiert über die Bauteilgruppe", () => {
    const vinyl = B.zeilen.find(z => z.k === "281")!;
    expect(vinyl.t).toBeCloseTo(1640 * 14 / 1000, 5);
    expect(vinyl.kg_m2a).toBeCloseTo(1640 * 14 / 2150 / 20, 5);
    expect(vinyl.alternative!.ersparnis_t).toBeCloseTo(1640 * 6 / 1000, 5);
  });
  it("schätzt Pakete ohne Zuordnung über die Kosten", () => {
    const be = B.zeilen.find(z => z.k === "13")!;
    expect(be.quelle).toBe("kosten");
    expect(be.t).toBeCloseTo(66500 * 0.05 / 1000, 5);
  });
  it("weist Ausstattung (BKP 9) ausserhalb der Systemgrenze aus", () => {
    const innen = B.zeilen.filter(z => z.inSystemgrenze).reduce((a, z) => a + z.t, 0);
    expect(B.total_t).toBeCloseTo(innen, 6);
    expect(B.ausstattung_t).toBeGreaterThan(0);
    expect(B.zeilen.find(z => z.k === "90")!.inSystemgrenze).toBe(false);
  });
  it("Alternative senkt die Bilanz um das ausgewiesene Potenzial", () => {
    const alle = { ...d, varianten: Object.fromEntries(S.P.map(p => [p.k, "alternative" as const])) };
    const A = co2Bilanz(S.P, alle, S.projekt.gf);
    expect(A.total_t).toBeCloseTo(B.total_t - B.potenzial_t, 6);
    expect(A.potenzial_t).toBe(0);
    expect(A.zeilen.find(z => z.k === "281")!.material!.id).toBe("linoleum");
  });
  it("Betrieb: Wärmepumpe deutlich unter Gas, PV senkt Stromanteil", () => {
    const wp = betriebKgM2a({ energietraeger: "waermepumpe", waerme_kwh_m2a: 40, strom_kwh_m2a: 25, pv_kwh_a: 0 }, 2150);
    const gas = betriebKgM2a({ energietraeger: "gas", waerme_kwh_m2a: 40, strom_kwh_m2a: 25, pv_kwh_a: 0 }, 2150);
    const pv = betriebKgM2a({ energietraeger: "waermepumpe", waerme_kwh_m2a: 40, strom_kwh_m2a: 25, pv_kwh_a: 20000 }, 2150);
    expect(wp).toBeLessThan(gas);
    expect(pv).toBeLessThan(wp);
  });
  it("Nachweise: Fortschritt nur der aktiven Labels", () => {
    const st = nachweisStand(demoNachhaltigkeit(2150));
    expect(st.map(s => s.id)).toEqual(NACHWEISE.filter(n => n.standard).map(n => n.id));
    expect(st[0]!.erledigt).toBe(3);
  });
});

describe("Schlussabrechnung und Übergabe", () => {
  const D = demoUebergabe(S.P, startDatum(S.projekt.start));
  it("liest den Projektstart aus der Kalenderwoche", () => {
    expect(startDatum("KW 9 / 2027")).toBe("2027-03-01");
    expect(startDatum("KW 1 / 2026")).toBe("2025-12-29");
    expect(startDatum("Frühling")).toBeNull();
  });
  it("Schlussabrechnung = Werkvertrag + Nachträge − Abzüge, Rest = Schluss − Akonto", () => {
    const A = schlussabrechnung(S.P, D);
    for (const z of A.zeilen) { expect(z.schluss).toBeCloseTo(z.werkvertrag + z.nachtraege - z.abzuege, 6); expect(z.rest).toBeCloseTo(z.schluss - z.akonto, 6); }
    expect(A.total.schluss).toBeCloseTo(A.zeilen.reduce((a, z) => a + z.schluss, 0), 6);
    expect(Object.values(A.status).reduce((a, b) => a + b, 0)).toBe(S.P.length);
  });
  it("Garantien: Rügefrist 2 Jahre, Verjährung 5 Jahre, Sicherheit nur bei Werkleistungen", () => {
    const G = garantien(S.P, D, "2028-01-15");
    const w = G.find(g => g.k === "112")!;
    expect(w.ruegefrist_bis).toBe(plusDatum(w.abnahme!, { jahre: 2 }));
    expect(w.verjaehrung_bis).toBe(plusDatum(w.abnahme!, { jahre: 5 }));
    expect(w.sicherheit).toBeGreaterThan(0);
    const l = G.find(g => g.k === "233")!;
    expect(l.verjaehrung_bis).toBeNull();
    expect(l.sicherheit).toBe(0);
    expect(garantien(S.P, D, "2040-01-01").filter(g => g.abnahme).every(g => g.status === "abgelaufen")).toBe(true);
    expect(garantien(S.P, leereUebergabe(), "2028-01-01").every(g => g.status === "offen")).toBe(true);
  });
  it("Wartungsplan und Kalenderdatei", () => {
    const W = wartungsplan(S.P, D, "2028-01-15", 2);
    const filter = W.find(w => w.text.startsWith("Lüftung: Filterwechsel"))!;
    expect(filter.naechste.length).toBeGreaterThanOrEqual(3);
    expect(filter.naechste.every(t => t >= "2028-01-15")).toBe(true);
    const ics = wartungIcs(W, "Test");
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics.match(/BEGIN:VEVENT/g)!.length).toBe(W.length);
    expect(ics).toContain("RRULE:FREQ=MONTHLY;INTERVAL=6");
  });
  it("Unterlagen und Bereitschaft", () => {
    const L = unterlagenListe(S.P);
    expect(L.some(u => u.key === "232:sina")).toBe(true);
    expect(L.some(u => u.key === "233:garantieschein")).toBe(false);
    expect(new Set(L.map(u => u.key)).size).toBe(L.length);
    expect(uebergabeStand(S.P, D).bereit).toBe(false);
    const fertig = leereUebergabe();
    for (const p of S.P) fertig.abrechnung[p.k] = { nachtraege: 0, abzuege: 0, akonto: 0, garantie_pct: 10, status: "freigegeben", abnahme: "2027-12-01" };
    for (const u of L) fertig.unterlagen[u.key] = { status: "vorhanden" };
    expect(uebergabeStand(S.P, fertig).bereit).toBe(true);
  });
});

describe("Export", () => {
  it("CSV mit Semikolon, Anführungszeichen und BOM", () => {
    expect(alsCsv(["a", "b"], [["x;y", 'z"']])).toBe('﻿a;b\r\n"x;y";"z"""\r\n');
  });
  it("ZIP: gültige Struktur und CRC32", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    const z = zip([{ name: "a.txt", daten: "hallo" }, { name: "ordner/ü.csv", daten: new Uint8Array([1, 2, 3]) }]);
    const v = new DataView(z.buffer);
    expect(v.getUint32(0, true)).toBe(0x04034b50);
    const e = z.length - 22;
    expect(v.getUint32(e, true)).toBe(0x06054b50);
    expect(v.getUint16(e + 10, true)).toBe(2);
    expect(new TextDecoder().decode(z.slice(30 + 5, 30 + 5 + 5))).toBe("hallo");
  });
});
