import { describe, expect, it } from "vitest";
import golden from "./fixtures/cockpit2-golden.json" with { type: "json" };
import { bieterAusCsv, lvAusCsv, parseCsv } from "../src/index.js";

describe("CSV-Import", () => {
  it("liest wie Cockpit 2.0", () => {
    expect(parseCsv("Firma;Ort;BKP;Bewertung\n\"A; B AG\";Zürich;281 282;4,5\n")).toEqual((golden as any).csv);
  });
  it("versteht BOM, Komma-Trenner und verdoppelte Anführungszeichen", () => {
    expect(parseCsv('﻿Firma,Ort\r\n"Muster ""Bau"" AG",Bern\r\n')).toEqual([{ firma: 'Muster "Bau" AG', ort: "Bern" }]);
  });
  it("bereinigt Bieterdaten aus fremden Dateien", () => {
    const [b] = bieterAusCsv(parseCsv("Firma;BKP;Bewertung;Nachhaltigkeit;ISO;Praequalifiziert;Neu\nX AG;281 <img src=x onerror=alert(1)> 28.1;9;<b>;ja;nein;ja\n"));
    expect(b!.bkp).toEqual(["281", "28.1"]);
    expect(b!.rating).toBe(5);
    expect(b!.nachh).toBe("B");
    expect(b!.iso).toBe(true);
    expect(b!.praeq).toBe(false);
    expect(b!.neu).toBe(true);
  });
  it("übernimmt Bewertung mit Dezimalkomma und begrenzt nach unten", () => {
    const L = bieterAusCsv(parseCsv("Firma;Bewertung\nA;4,5\nB;0\nC;abc"));
    expect(L.map(b => b.rating)).toEqual([4.5, 1, 4]);
  });
  it("gruppiert LV-Positionen je BKP-Hauptnummer und liest Schweizer Zahlen", () => {
    const L = lvAusCsv(parseCsv("BKP;Text;Menge;Einheit;Gewicht\n281.1;Vinyl;1'640;m²;70\n281;Sockel;1900;m;10\nabc;Müll;1;psch;1"));
    expect(L).toEqual({ "281": [["Vinyl", 1640, "m²", 70], ["Sockel", 1900, "m", 10]] });
  });
});

import { paketeAusCsv } from "../src/index.js";
describe("Import von BKP-Paketen", () => {
  it("übernimmt gültige Zeilen mit Standardwerten und meldet fehlerhafte", () => {
    const { pakete, fehler } = paketeAusCsv(parseCsv("BKP;Bezeichnung;Menge;Art;Budget;Kraljic;Lieferzeit;MontageKW\n281;Bodenbeläge;1'200 m²;LW;118'000;Engpass;6;30\n211;Baumeister;;W;286000;;;\nabc;Falsch;;;1000;;;\n281;Doppelt;;;5;;;\n222;Ohne Budget;;;;;;"));
    expect(pakete.map(p => [p.k, p.a, p.b, p.o, p.kr, p.lz, p.mk])).toEqual([["281", "LW", 118000, 118000, "Engpass", 6, 30], ["211", "W", 286000, 286000, "Hebel", 4, 20]]);
    expect(fehler.map(f => f.zeile)).toEqual([4, 5, 6]);
  });
});
