import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { IfcAPI } from "web-ifc";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { schaetzeKosten } from "@voss/core";
import { analysiere, dekodiere, jeBkp, regelBkp } from "../../src/ifc/analyse";

describe("IFC-Analyse: Bauteile den BKP-Paketen zuordnen", () => {
  const api = new IfcAPI();
  let modell = -1;
  beforeAll(async () => {
    await api.Init(undefined, true);
    modell = api.OpenModel(new Uint8Array(readFileSync(fileURLToPath(new URL("../../public/ifc/beispiel.ifc", import.meta.url)))));
  }, 60_000);
  afterAll(() => { api.CloseModel(modell); });

  it("liest das Beispielmodell mit Klassifikation, Merkmal und Regel", () => {
    const L = analysiere(api, modell);
    const G = Object.fromEntries(jeBkp(L).map(g => [g.bkp, g]));
    expect(Object.keys(G)).toEqual(["90", "211", "221", "224", "251", "271", "273", "281", "283"]);
    expect(G["211"]).toMatchObject({ anzahl: 10, herkunft: ["klassifikation"] }); // 2 Decken + 8 Aussenwände
    expect(G["271"]).toMatchObject({ anzahl: 6, herkunft: ["merkmal"] });
    expect(G["221"]).toMatchObject({ anzahl: 12, herkunft: ["regel"] });
    expect(G["224"]!.herkunft).toEqual(["klassifikation"]);
    expect(G["273"]!.anzahl).toBe(5);
    expect(G["281"]!.flaeche).toBeCloseTo(2 * (18 - 0.6 - 0.24) * (10 - 0.6), 1);
    expect(G["271"]!.flaeche).toBeGreaterThan(0);
    const wand = L.find(b => b.name === "Aussenwand Süd")!;
    expect(wand).toMatchObject({ typ: "IFCWALL", objektTyp: "Beton 30 cm", bkp: "211" });
    expect(wand.globalId).toHaveLength(22);
    expect(L.find(b => b.name === "Boden Raum West")!.predefined).toBe("FLOORING");
    expect(L.some(b => b.name.includes("Süd") && b.typ === "IFCWINDOW")).toBe(true); // Umlaute dekodiert
  });

  it("eigene Zuordnung je Bauteiltyp geht vor der Regel, aber nicht vor Klassifikation und Merkmal", () => {
    const L = analysiere(api, modell, { IFCWINDOW: "222", IFCWALL: "999" });
    expect(L.filter(b => b.typ === "IFCWINDOW").every(b => b.bkp === "222" && b.herkunft === "eigene")).toBe(true);
    expect(L.filter(b => b.typ === "IFCWALL").every(b => b.bkp === "211" || b.bkp === "271")).toBe(true);
  });

  it("liest eBKP-H-Merkmal, IsExternal und Volumen; schätzt die Kosten nach eBKP-H", () => {
    const L = analysiere(api, modell);
    expect(L.filter(b => b.bkp === "271").every(b => b.ebkp === "G01")).toBe(true);
    const aw = L.filter(b => b.name.startsWith("Aussenwand"));
    expect(aw.every(b => b.extern === true && b.volumen > 0)).toBe(true);
    expect(L.find(b => b.name === "Innentür")!.extern).toBeUndefined();
    const s = schaetzeKosten(L);
    const p = Object.fromEntries(s.positionen.map(x => [x.id, x]));
    expect(p["C02-wand"]!.bauteile).toBe(8);
    expect(p["E02-fassade"]!.menge).toBeCloseTo(aw.reduce((a, b) => a + b.flaeche, 0), 1);
    expect(p["E03-fenster"]!.menge).toBe(12);
    expect(p["F01-dachhaut"]!.menge).toBeGreaterThan(180);
    expect(s.gf).toBeCloseTo(2 * 18 * 10, 1);
    expect(s.positionen.some(x => x.code === "G01" && x.quelle === "klassifikation")).toBe(true);
    expect(s.total).toBeGreaterThan(s.bauwerk);
  });

  it("Geometrie: jedes Bauteil liefert Dreiecke", () => {
    let n = 0, dreiecke = 0;
    api.StreamAllMeshes(modell, m => { n++; for (let i = 0; i < m.geometries.size(); i++) { const g = api.GetGeometry(modell, m.geometries.get(i).geometryExpressID); dreiecke += g.GetIndexDataSize() / 3; g.delete(); } });
    expect(n).toBe(analysiere(api, modell).length);
    expect(dreiecke).toBeGreaterThan(n * 10);
  });
});

describe("Regeln und Texte", () => {
  it("ordnet typische Bauteile zu", () => {
    expect(regelBkp("IfcWall", "", "Gipsständerwand")).toBe("271");
    expect(regelBkp("IFCWALL", "NOTDEFINED", "Beton")).toBe("211");
    expect(regelBkp("IFCCOVERING", "CEILING", "")).toBe("283");
    expect(regelBkp("IFCSLAB", "ROOF", "")).toBe("224");
    expect(regelBkp("IFCBUILDINGELEMENTPROXY", "", "")).toBeNull();
  });
  it("dekodiert IFC-Texte", () => {
    expect(dekodiere("Gipserarbeiten R\\X2\\00E4\\X0\\ume")).toBe("Gipserarbeiten Räume");
    expect(dekodiere("Gel\\S\\dnde")).toBe("Gel\u00e4nde");
  });
});
