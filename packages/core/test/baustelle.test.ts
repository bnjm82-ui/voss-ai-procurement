import { describe, expect, it } from "vitest";
import {
  baufortschritt, baustellenLage, demoBaustelle, fristen, garantie, istProzent, konventionalstrafe, kw, maengelUebersicht,
  plusMonate, pruefeTagebuch, sollProzent, type Baustelle, type Werkvertrag
} from "../src/index.js";

const v = (x: Partial<Werkvertrag> = {}): Werkvertrag => ({ bkp: "221", bezeichnung: "Fenster", unternehmer: "Fenster AG", werkpreis: 100000, beginn: "2027-05-03", ende: "2027-06-02", strafeProTag: 500, strafeMaxProzent: 10, ...x });
const leer = (x: Partial<Baustelle> = {}): Baustelle => ({ stichtag: "2027-05-18", vertraege: [v()], tagebuch: [], maengel: [], termine: [], ...x });
const eintrag = (datum: string, prozent: number) => ({ id: datum, datum, wetter: "sonnig" as const, tmin: 10, tmax: 20, personal: [], arbeiten: "x", besonderes: "", behinderung: "", fortschritt: [{ bkp: "221", prozent }], fotos: [], verfasser: "", erstellt_am: "", nachtraege: [] });

describe("Datum", () => {
  it("rechnet Kalenderwochen und Monate", () => {
    expect(kw("2027-06-16")).toBe(24);
    expect(kw("2027-01-04")).toBe(1);
    expect(plusMonate("2027-01-31", 1)).toBe("2027-02-28");
  });
});

describe("Baufortschritt", () => {
  it("Soll linear, Ist aus der letzten Meldung, abgenommen = 100 %", () => {
    expect(sollProzent(v(), "2027-05-18")).toBe(50);
    expect(istProzent(v(), [eintrag("2027-05-10", 20), eintrag("2027-05-17", 30), eintrag("2027-05-20", 60)], "2027-05-18").prozent).toBe(30);
    expect(istProzent(v({ abnahmeAm: "2027-06-01" }), [], "2027-06-05").prozent).toBe(100);
  });
  it("Prognose aus dem bisherigen Tempo, Verzug und Ampel", () => {
    const f = baufortschritt(leer({ tagebuch: [eintrag("2027-05-18", 25)] }));
    const p = f.pakete[0]!;
    expect(p.soll).toBe(50);
    expect(p.ist).toBe(25);
    expect(p.prognoseEnde).toBe("2027-07-02");
    expect(p.verzugTage).toBe(30);
    expect(p.ampel).toBe("rot");
    expect(f.wertErbracht).toBe(25000);
  });
  it("gewichtet mit dem Werkpreis", () => {
    const b = leer({ vertraege: [v(), v({ bkp: "232", werkpreis: 300000, beginn: "2027-04-01", ende: "2027-04-30" })], stichtag: "2027-05-18" });
    expect(baufortschritt(b).soll).toBe(87.5);
  });
});

describe("Konventionalstrafe", () => {
  it("Satz je Tag mit Obergrenze", () => {
    expect(konventionalstrafe(v(), 10).betrag).toBe(5000);
    const k = konventionalstrafe(v(), 40);
    expect(k.betrag).toBe(10000);
    expect(k.gedeckelt).toBe(true);
  });
  it("warnt vor dem Vertragstermin bei Verzugsprognose und danach mit aufgelaufener Strafe", () => {
    const vorher = fristen(leer({ tagebuch: [eintrag("2027-05-18", 25)] })).find(f => f.art === "konventionalstrafe")!;
    expect(vorher.titel).toBe("Vertragstermin gefährdet");
    expect(vorher.betrag).toBe(10000);
    const nachher = fristen(leer({ stichtag: "2027-06-07", tagebuch: [eintrag("2027-06-04", 90)] })).find(f => f.art === "konventionalstrafe")!;
    expect(nachher.stufe).toBe("ueberfaellig");
    expect(nachher.betrag).toBe(2500);
  });
  it("erinnert an den Vorbehalt bei verspäteter Vollendung", () => {
    const f = fristen(leer({ stichtag: "2027-06-10", vertraege: [v({ vollendungAm: "2027-06-06" })] }));
    expect(f.find(x => x.id === "vorbehalt-221")?.betrag).toBe(2000);
    expect(f.find(x => x.id === "abnahme-221")?.datum).toBe("2027-07-06");
  });
});

describe("Garantie und Mängel", () => {
  const m = (x = {}) => ({ id: "m1", nr: 1, bkp: "221", titel: "Glas", beschreibung: "", ort: "", quelle: "garantie" as const, schwere: "erheblich" as const, entdeckt_am: "2027-07-01", frist: "2027-07-15", status: "offen" as const, fotos: [], verlauf: [], ...x });
  it("Garantiefrist 2 Jahre, Verjährung 5 Jahre ab Abnahme", () => {
    const g = garantie(v({ abnahmeAm: "2027-06-10", buergschaftBetrag: 10000 }), [m()], "2027-07-20")!;
    expect(g.ruegefristBis).toBe("2029-06-10");
    expect(g.verjaehrungBis).toBe("2032-06-10");
    expect(g.buergschaftBis).toBe("2029-06-10");
    expect(g.offeneMaengel).toBe(1);
  });
  it("Rüge innert 60 Tagen, Behebungsfrist, Übersicht", () => {
    const b = leer({ stichtag: "2027-07-20", vertraege: [v({ abnahmeAm: "2027-06-10" })], maengel: [m(), m({ id: "m2", nr: 2, status: "erledigt" }), m({ id: "m3", nr: 3, geruegt_am: "2027-07-02", frist: "2027-08-30" })] });
    const F = fristen(b);
    expect(F.find(f => f.id === "ruege-m1")?.datum).toBe("2027-08-30");
    expect(F.find(f => f.id === "ruege-m3")).toBeUndefined();
    expect(F.find(f => f.id === "mangel-m1")?.stufe).toBe("ueberfaellig");
    const u = maengelUebersicht(b);
    expect([u.total, u.offen, u.ueberfaellig, u.erledigt]).toEqual([3, 2, 1, 1]);
  });
});

describe("Eingaben", () => {
  it("prüft Tagebucheinträge", () => {
    expect(pruefeTagebuch({ datum: "2027-02-30", tmin: 5, tmax: 1, fortschritt: [{ bkp: "1", prozent: 120 }], personal: [], arbeiten: " " }, "2027-06-01"))
      .toEqual(["Datum ungültig", "Tiefsttemperatur über Höchsttemperatur", "Ausgeführte Arbeiten fehlen", "Leistungsstand muss zwischen 0 und 100 % liegen"]);
  });
});

describe("Demo-Bauphase", () => {
  it("ist stimmig: laufende Gewerke, Warnungen, Mängel, Strafen", () => {
    const b = demoBaustelle(), l = baustellenLage(b);
    expect(b.stichtag).toBe("2027-06-16");
    expect(l.fortschritt.ist).toBeGreaterThan(50);
    expect(l.fortschritt.ist).toBeLessThan(l.fortschritt.soll);
    expect(l.warnungen.some(f => f.bkp === "221" && f.art === "konventionalstrafe")).toBe(true);
    expect(l.maengel.ueberfaellig).toBeGreaterThan(0);
    expect(l.garantien.map(g => g.bkp).sort()).toEqual(["112", "224"]);
    expect(l.fortschritt.behinderungsTage).toBe(2);
    expect(demoBaustelle()).toEqual(b);
  });
});
