import { describe, expect, it } from "vitest";
import { ARTIKEL, normiere, suche } from "../../src/kundenalltag/artikel";

describe("Hilfe-Suche", () => {
  it("findet mit und ohne Umlaute", () => {
    expect(suche("Prüfprotokoll")[0]!.id).toBe("pruefprotokoll");
    expect(suche("pruefprotokoll")[0]!.id).toBe("pruefprotokoll");
  });
  it("gewichtet Titel vor Text und verlangt alle Wörter", () => {
    expect(suche("passwort vergessen")[0]!.id).toBe("passwort");
    expect(suche("csv importieren")[0]!.id).toBe("import");
    expect(suche("xyzzy passwort")).toEqual([]);
  });
  it("leere Suche liefert alles", () => { expect(suche("  ")).toHaveLength(ARTIKEL.length); });
  it("normiert HTML weg", () => { expect(normiere("<b>Größe</b> &amp; Maß").split(/\s+/).filter(Boolean)).toEqual(["groesse", "mass"]); });
  it("Artikel-IDs sind eindeutig und die SLA ist als Entwurf gekennzeichnet", () => {
    expect(new Set(ARTIKEL.map(a => a.id)).size).toBe(ARTIKEL.length);
    expect(ARTIKEL.find(a => a.id === "sla")!.html).toContain("Entwurf, nicht verbindlich");
  });
});
