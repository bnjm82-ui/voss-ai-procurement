/**
 * Parität mit Cockpit 2.0: Die Fachlogik muss exakt dieselben Ergebnisse liefern wie js/engine.js im Artefakt.
 * Die Referenzwerte (fixtures/cockpit2-golden.json) wurden mit dem unveränderten Original erzeugt.
 */
import { describe, expect, it } from "vitest";
import golden from "./fixtures/cockpit2-golden.json" with { type: "json" };
import { REFERENZSZENARIO as S, bestellKW, bewertung, bieterFuer, chf, chfk, freigabestufe, n2, pct, portfolio, regelwerk, simulierePreisspiegel } from "../src/index.js";

const rw = regelwerk(S.schwellen);
const G = golden as any;

describe("Parität mit Cockpit 2.0", () => {
  it("enthält 30 Pakete und 114 Bieter", () => {
    expect(S.P).toHaveLength(30);
    expect(S.BIETER).toHaveLength(114);
  });
  for (const p of S.P) {
    it(`BKP ${p.k}: Freigabestufe, Bestellfenster, Preisspiegel, Bewertung`, () => {
      expect(freigabestufe(p, rw)).toEqual(G.level[p.k]);
      expect(bestellKW(p)).toBe(G.bestellKW[p.k]);
      const m = simulierePreisspiegel(p, S.LV[p.k] ?? [], bieterFuer(p.k, S.BIETER, S.BIETER));
      const g = G.vergleich[p.k];
      expect(m.kv).toBe(g.kv);
      expect(m.pos).toEqual(g.pos);
      expect(m.bid.map(b => ({ id: b.b.id, total: b.total, ep: b.ep, flags: b.flags, missing: b.missing, termin: b.termin, quali: b.quali, nachh: b.nachh }))).toEqual(g.bid);
      expect(bewertung(m)).toEqual(G.bewertung[p.k]);
    });
  }
  it("Portfolio-Kennzahlen", () => {
    expect(portfolio(S.P, rw)).toEqual(G.portfolio);
  });
  it("Formatierung", () => {
    expect([0, 1234.5, 1234567].map(chf)).toEqual(G.fmt.chf);
    expect([999, 25000, 1500000].map(chfk)).toEqual(G.fmt.chfk);
    expect([1234.5, 0.1].map(n2)).toEqual(G.fmt.n2);
    expect([3.21, -1.5, 0].map(v => pct(v))).toEqual(G.fmt.pct);
  });
});
