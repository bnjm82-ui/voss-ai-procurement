import { describe, expect, it } from "vitest";
import {
  aenderungsbilanz, benoetigteRollen, demoPlaene, kostenfolge, naechsteFreigabe, naechsterIndex, planStand, planStufe,
  pruefeFreigabe, revisionsStatus, type PlanRevision
} from "../src/index.js";

const S = { A: 25000, B: 150000 };
const rev = (x: Partial<PlanRevision> = {}): PlanRevision => ({ id: "r", index: "A", datum: "2026-12-01", verfasser: "Büro", beschreibung: "", aenderung: null, freigaben: [], erfasst_von: "Anna", ...x });

describe("Planfreigaben", () => {
  it("ohne Kosten- und Terminfolge genügt die Prüfung durch die Planung", () => {
    const r = rev();
    expect(benoetigteRollen(r)).toEqual(["planung"]);
    expect(revisionsStatus(r)).toBe("in_pruefung");
    expect(naechsteFreigabe(r)).toBe("planung");
    r.freigaben.push({ rolle: "planung", entscheid: "freigegeben", name: "Ben", datum: "2026-12-02", kommentar: "" });
    expect(revisionsStatus(r)).toBe("freigegeben");
  });
  it("mit Kostenfolge entscheidet zusätzlich die Bauherrschaft, nach Freigabestufe", () => {
    const r = rev({ aenderung: { grund: "bauherr", termin_tage: 0, kosten: [{ bkp: "271", betrag: 20000 }, { bkp: "281", betrag: 15000 }] } });
    expect(kostenfolge(r)).toBe(35000);
    expect(planStufe(r, S)).toBe(1);
    expect(benoetigteRollen(r)).toEqual(["planung", "bauherr"]);
    expect(pruefeFreigabe(r, "bauherr", "Ben")).toBe("reihenfolge");
    r.freigaben.push({ rolle: "planung", entscheid: "freigegeben", name: "Ben", datum: "2026-12-02", kommentar: "" });
    expect(revisionsStatus(r)).toBe("in_pruefung");
    expect(pruefeFreigabe(r, "bauherr", "Ben")).toBe("vier_augen");
    expect(pruefeFreigabe(r, "bauherr", "Anna")).toBe("vier_augen");
    expect(pruefeFreigabe(r, "bauherr", "Clara")).toBeNull();
    r.freigaben.push({ rolle: "bauherr", entscheid: "freigegeben", name: "Clara", datum: "2026-12-03", kommentar: "" });
    expect(revisionsStatus(r)).toBe("freigegeben");
    expect(pruefeFreigabe(r, "bauherr", "Dora")).toBe("abgeschlossen");
  });
  it("Minderkosten zählen für die Stufe wie Mehrkosten; lange Terminfolge hebt auf Stufe B", () => {
    expect(planStufe(rev({ aenderung: { grund: "optimierung", termin_tage: 0, kosten: [{ bkp: "221", betrag: -200000 }] } }), S)).toBe(2);
    expect(planStufe(rev({ aenderung: { grund: "planung", termin_tage: 15, kosten: [{ bkp: "221", betrag: 1000 }] } }), S)).toBe(1);
  });
  it("Zurückweisung beendet die Revision; der gültige Stand bleibt der letzte freigegebene", () => {
    const [, , , p4] = demoPlaene();
    const st = planStand(p4!);
    expect(st.gueltig!.index).toBe("A");
    expect(st.status(p4!.revisionen[1]!)).toBe("zurueckgewiesen");
  });
  it("ältere freigegebene Revisionen gelten als ersetzt", () => {
    const [p1] = demoPlaene();
    const st = planStand(p1!);
    expect(st.gueltig!.index).toBe("B");
    expect(st.offen!.index).toBe("C");
    expect(st.status(p1!.revisionen[0]!)).toBe("ersetzt");
    expect(naechsterIndex(p1!)).toBe("D");
    expect(naechsterIndex({ revisionen: [rev({ index: "Z" })] })).toBe("AA");
  });
  it("Bilanz trennt freigegebene, offene und zurückgewiesene Kostenfolgen", () => {
    const b = aenderungsbilanz(demoPlaene());
    expect(b.freigegeben).toBe(7800 + 4200 + 18500);
    expect(b.offen).toBe(9600 + 3400 + 2100 + 86000 + 14000 + 6500);
    expect(b.zurueckgewiesen).toBe(-11200);
    expect(b.jeBkp["211"]).toBe(18500);
    expect(b.jeGrund.unvorhergesehen).toBe(18500);
    expect(b.anzahl).toEqual({ plaene: 4, revisionen: 9, offen: 2 });
  });
});
