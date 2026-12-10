import { describe, expect, it } from "vitest";
import { bewertung, preisspiegelAusAngeboten, textAehnlichkeit, type EingelesenesAngebot, type LvZeile, type Paket } from "../src/index.js";

const p: Paket = { k: "281", n: "Bodenbeläge", q: "1640 m²", a: "LW", b: 100000, o: 95000, kr: "Hebel", nw: false, lz: 3, mk: 31, src: "", sp: "" };
const lv: LvZeile[] = [["Vinyl-Designbelag verklebt", 1000, "m²", 80], ["Sockelleisten Eiche", 500, "m", 15], ["Untergrund spachteln", 1000, "m²", 5]];
const ang = (bieter: string, eps: (number | null)[], lf?: number): EingelesenesAngebot => ({
  bieter, total_netto: null, lieferfrist_wo: lf ?? null,
  positionen: eps.map((e, i) => ({ lv_nr: null, text: lv[i]![0], menge: lv[i]![1], einheit: lv[i]![2], einheitspreis: e, gesamt: null }))
});

describe("Preisspiegel aus echten Angeboten", () => {
  it("ordnet über Positionsnummer und Text zu", () => {
    const a: EingelesenesAngebot = { bieter: "A AG", total_netto: null, positionen: [
      { lv_nr: "281.020", text: "Leisten", menge: 500, einheit: "m", einheitspreis: 30, gesamt: null },
      { lv_nr: null, text: "Designbelag Vinyl, vollflächig verklebt", menge: 1000, einheit: "m²", einheitspreis: 75, gesamt: null },
      { lv_nr: null, text: "Spachteln Untergrund", menge: 1000, einheit: "m²", einheitspreis: null, gesamt: 5000 }
    ] };
    const m = preisspiegelAusAngeboten(p, lv, [a]);
    expect(m.bid[0]!.ep).toEqual([75, 30, 5]);
    expect(m.bid[0]!.total).toBe(75 * 1000 + 30 * 500 + 5 * 1000);
    expect(m.quelle).toBe("angebote");
  });
  it("markiert fehlende Positionen und schlägt sie bei der Bewertung zum KV-Preis zu", () => {
    const m = preisspiegelAusAngeboten(p, lv, [ang("A", [70, 25, 4]), ang("B", [60, 25, null])]);
    expect(m.bid[1]!.fehlend).toEqual([2]);
    const r = bewertung(m);
    const kvSpachteln = m.pos[2]!.kv * m.pos[2]!.q;
    expect(r.find(x => x.i === 1)!.cmp).toBeCloseTo(m.bid[1]!.total + kvSpachteln);
  });
  it("erkennt Spekulationspreise erst ab drei Angeboten", () => {
    const zwei = preisspiegelAusAngeboten(p, lv, [ang("A", [70, 25, 4]), ang("B", [70, 5, 4])]);
    expect(zwei.bid[1]!.flags).toEqual([]);
    const drei = preisspiegelAusAngeboten(p, lv, [ang("A", [70, 25, 4]), ang("B", [70, 5, 4]), ang("C", [72, 26, 4])]);
    expect(drei.bid[1]!.flags[0]!.t).toContain("unter Median");
  });
  it("bewertet Termintreue über die Lieferfrist", () => {
    const m = preisspiegelAusAngeboten(p, lv, [ang("A", [70, 25, 4], 3), ang("B", [70, 25, 4], 9)]);
    expect(m.bid.map(b => b.termin)).toEqual([5, 1]);
  });
  it("übernimmt Bewertung aus der Bieterliste bei passendem Namen", () => {
    const m = preisspiegelAusAngeboten(p, lv, [ang("Muster Boden AG", [70, 25, 4])], [{ id: "B1", name: "Muster Boden AG", ort: "Bern", kt: "BE", land: "CH", bkp: ["281"], praeq: true, rating: 4.6, iso: true, nachh: "A", reakt: 2, auftr: 3, neu: false }]);
    expect(m.bid[0]!.quali).toBe(5);
    expect(m.bid[0]!.nachh).toBe(5);
  });
  it("Textähnlichkeit ignoriert Gross-/Kleinschreibung und Umlaute", () => {
    expect(textAehnlichkeit("Bodenbeläge Vinyl", "VINYL bodenbelage")).toBe(1);
  });
});
