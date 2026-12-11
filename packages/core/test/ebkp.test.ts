import { describe, expect, it } from "vitest";
import { normEbkp, positionsartenFuer, schaetzeKosten, schaetzungCsv, vergleicheSchaetzungen, type EbkpBauteil } from "../src/index.js";

const bt = (typ: string, x: Partial<EbkpBauteil> = {}): EbkpBauteil => ({ typ, predefined: "", name: "", objektTyp: "", flaeche: 0, volumen: 0, laenge: 0, ...x });

describe("eBKP-H", () => {
  it("normiert Codes", () => {
    expect(normEbkp("C2.1")).toBe("C02");
    expect(normEbkp("C02.01")).toBe("C02");
    expect(normEbkp("eBKP-H G02")).toBe("G02");
    expect(normEbkp("211")).toBeNull();
    expect(normEbkp("K01")).toBeNull();
  });
  it("ordnet Bauteile nach Typ zu; Aussenwand trägt Konstruktion und Bekleidung", () => {
    expect(positionsartenFuer(bt("IFCWALL", { name: "Aussenwand Süd" }))).toEqual(["C02-wand", "E02-fassade", "G03-wand"]);
    expect(positionsartenFuer(bt("IFCWALL", { name: "Wand", extern: false }))).toEqual(["C02-wand", "G03-wand"]);
    expect(positionsartenFuer(bt("IFCWALL", { objektTyp: "Gipsständer 10 cm" }))).toEqual(["G01-leichtbau"]);
    expect(positionsartenFuer(bt("IFCSLAB", { predefined: "ROOF" }))).toEqual(["C04-decke", "F01-dachhaut"]);
    expect(positionsartenFuer(bt("IFCDOOR"))).toEqual(["G01-tuer"]);
    expect(positionsartenFuer(bt("IFCPROXY"))).toEqual([]);
  });
  it("schätzt Kosten mit Mengen, Technik über GF und Zuschlägen", () => {
    const L = [
      bt("IFCWALL", { name: "Aussenwand", flaeche: 100, volumen: 30 }),
      bt("IFCSLAB", { predefined: "FLOOR", flaeche: 200, volumen: 50 }),
      bt("IFCWINDOW"), bt("IFCWINDOW"),
      bt("IFCCOVERING", { predefined: "FLOORING", flaeche: 0 }),
      bt("IFCBUILDINGELEMENTPROXY")
    ];
    const s = schaetzeKosten(L, { kennwerte: { "E03-fenster": 3000 }, zuschlaege: { B: 0, V: 0, W: 0, Y: 0, Z: 10 } });
    const p = Object.fromEntries(s.positionen.map(x => [x.id, x]));
    expect(p["C02-wand"]).toMatchObject({ menge: 30, kennwert: 880, betrag: 26400 });
    expect(p["E02-fassade"]!.menge).toBe(100);
    expect(p["E03-fenster"]).toMatchObject({ menge: 2, betrag: 6000 });
    expect(p["G02-boden"]).toMatchObject({ menge: 0, ohneMenge: 1, betrag: 0 });
    expect(s.gf).toBe(200);
    expect(p["D01-gf"]).toMatchObject({ menge: 200, betrag: 25000 });
    expect(s.nichtZugeordnet).toEqual([{ typ: "IFCBUILDINGELEMENTPROXY", anzahl: 1 }]);
    expect(s.bauwerk).toBe(s.positionen.reduce((a, x) => a + x.betrag, 0));
    expect(s.total).toBe(s.bauwerk + Math.round(s.bauwerk * 0.1));
    expect(s.von).toBe(Math.round(s.total * 0.85));
    expect(s.haupt.C).toBe(26400 + 50 * 760);
  });
  it("nutzt die Ersatzeinheit, wenn das Modell kein Volumen liefert", () => {
    const s = schaetzeKosten([bt("IFCWALL", { extern: false, flaeche: 50 })], { gf: 0, kennwerte: { "C02-wand~m²": 300 } });
    const p = s.positionen.find(x => x.code === "C02")!;
    expect(p).toMatchObject({ id: "C02-wand~m²", einheit: "m²", menge: 50, kennwert: 300, betrag: 15000, ohneMenge: 0 });
  });
  it("Klassifikation aus dem Modell hat Vorrang", () => {
    const s = schaetzeKosten([bt("IFCBUILDINGELEMENTPROXY", { ebkp: "G02.01", flaeche: 10 })], { gf: 0 });
    expect(s.positionen).toHaveLength(1);
    expect(s.positionen[0]).toMatchObject({ code: "G02", quelle: "klassifikation", menge: 10 });
  });
  it("vergleicht Stände und schreibt CSV", () => {
    const a = schaetzeKosten([bt("IFCWINDOW")], { gf: 0 }), b = schaetzeKosten([bt("IFCWINDOW"), bt("IFCWINDOW")], { gf: 0 });
    const v = vergleicheSchaetzungen(a, b);
    expect(v.gruppen).toEqual([{ code: "E03", alt: 2900, neu: 5800, delta: 2900 }]);
    expect(schaetzungCsv(b)).toContain("E03;Element in Aussenwand;Fenster, Fenstertüren;2;Stk;2900;5800");
  });
});
