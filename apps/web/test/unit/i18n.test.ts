import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { WOERTERBUCH, _setzeFuerTest, tr, trText } from "../../src/i18n/index.js";

const platzhalter = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");
const tags = (s: string) => (s.match(/<\/?\w+/g) ?? []).sort().join(",");

// Alle tr("…")-Texte aus dem Quellcode einsammeln
function quelltexte(): Set<string> {
  const out = new Set<string>();
  const lauf = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) { if (f !== "i18n") lauf(p); continue; }
      if (!/\.(ts|js)$/.test(f)) continue;
      const src = readFileSync(p, "utf8");
      for (const m of src.matchAll(/\btrx?\(\s*"((?:[^"\\]|\\.)*)"/g)) out.add(JSON.parse(`"${m[1]}"`));
    }
  };
  lauf(join(__dirname, "../../src"));
  return out;
}

describe("Übersetzungen", () => {
  for (const [sp, w] of Object.entries(WOERTERBUCH)) {
    it(`${sp}: Platzhalter und HTML stimmen mit dem deutschen Text überein`, () => {
      for (const [de, x] of Object.entries(w)) {
        expect(platzhalter(x), de).toBe(platzhalter(de));
        expect(tags(x), de).toBe(tags(de));
      }
    });
    it(`${sp}: jeder Text im Code ist übersetzt`, () => {
      const fehlt = [...quelltexte()].filter((k) => /[a-zäöü]{2}/i.test(k) && !(k in w));
      expect(fehlt).toEqual([]);
    });
  }

  it("setzt Platzhalter ein und übersetzt Servertexte", () => {
    _setzeFuerTest("fr");
    expect(tr("KW {kw}", { kw: 14 })).toBe("sem. 14");
    expect(trText("Stufe B: Entscheid nur durch Einkaufsleitung oder höher")).toBe("Niveau B : décision uniquement par Direction des achats ou supérieur");
    _setzeFuerTest("de");
    expect(tr("KW {kw}", { kw: 14 })).toBe("KW 14");
  });
});
