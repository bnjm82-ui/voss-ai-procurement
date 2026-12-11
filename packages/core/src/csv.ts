import type { Bieter, Kraljic, LvZeile, Nachhaltigkeit, Paket, Vertragsart } from "./types.js";

export type CsvZeile = Record<string, string>;

/**
 * Liest CSV mit ";" oder "," als Trenner (Excel-Export). Erste Zeile = Spaltennamen (kleingeschrieben).
 * Unterstützt Anführungszeichen, verdoppelte Anführungszeichen ("") und ein führendes BOM.
 */
export function parseCsv(text: string): CsvZeile[] {
  const lines = text.replace(/^﻿/, "").replace(/\r/g, "").split("\n").filter(l => l.trim());
  if (!lines.length) return [];
  const first = lines[0]!;
  const sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ";" : ",";
  const split = (l: string): string[] => {
    const out: string[] = [];
    let cur = "", q = false;
    for (let i = 0; i < l.length; i++) {
      const ch = l[i]!;
      if (ch === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
      else if (ch === sep && !q) { out.push(cur.trim()); cur = ""; }
      else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };
  const head = split(first).map(h => h.toLowerCase());
  return lines.slice(1).map(l => { const v = split(l), o: CsvZeile = {}; head.forEach((h, i) => (o[h] = v[i] || "")); return o; });
}

/** Wert der ersten Spalte, deren Name einen der Schlüssel enthält. */
export const pick = (o: CsvZeile, ...keys: string[]): string => {
  for (const k of keys) for (const h in o) if (h.includes(k) && o[h]) return o[h]!;
  return "";
};

/** Schweizer Zahl: 1'234,50 oder 1234.5 */
export const zahl = (s: string): number => parseFloat(s.replace(/['’\s]/g, "").replace(",", "."));

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** BKP-Nummern: nur Ziffern und Punkte, z. B. 281 oder 281.1 */
const bkpListe = (s: string): string[] => s.split(/[ ,/|;]+/).map(x => x.trim()).filter(x => /^\d{1,3}(\.\d{1,3})*$/.test(x));
const ja = (s: string) => /^(ja|yes|y|1|x|true|wahr)$/i.test(s.trim());
const nein = (s: string) => /^(nein|no|n|0|false|falsch)$/i.test(s.trim());

/** Wandelt CSV-Zeilen in eine bereinigte Bieterliste. Ungültige Werte werden korrigiert statt übernommen;
 * BKP-Angaben, die keine BKP-Nummer sind (z. B. Freitext), werden verworfen. */
/** UID im Format CHE-123.456.789, sonst null */
export function uid(s: string): string | null {
  const d = s.replace(/\D/g, "");
  return d.length === 9 ? `CHE-${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}` : null;
}

export function bieterAusCsv(rows: CsvZeile[]): Bieter[] {
  return rows
    .map((r, i): Bieter => {
      const rating = zahl(pick(r, "bewert", "rating"));
      const nachh = pick(r, "nachh", "esg").trim().toUpperCase();
      const praeq = pick(r, "präq", "praeq", "qualif");
      const iso = pick(r, "iso", "zert");
      const auftr = parseInt(pick(r, "auftr", "projekte"), 10);
      const u = uid(pick(r, "uid", "unternehmens-id"));
      return {
        id: "I" + String(i + 1).padStart(3, "0"),
        name: pick(r, "firma", "name", "bieter", "unternehmen").slice(0, 120) || "Bieter " + (i + 1),
        ort: pick(r, "ort", "stadt", "city").slice(0, 80),
        kt: pick(r, "kanton", "region").slice(0, 20),
        land: pick(r, "land", "country").slice(0, 40) || "CH",
        bkp: bkpListe(pick(r, "bkp", "gewerk", "arbeitsgattung")),
        praeq: !nein(praeq),
        rating: Number.isFinite(rating) ? clamp(rating, 1, 5) : 4,
        iso: ja(iso) || /iso/i.test(iso),
        nachh: (["A", "B", "C"].includes(nachh) ? nachh : "B") as Nachhaltigkeit,
        reakt: 2,
        auftr: Number.isFinite(auftr) && auftr >= 0 ? auftr : 0,
        neu: ja(pick(r, "neu")),
        ...(u ? { uid: u } : {})
      };
    });
}

/** Wandelt CSV-Zeilen in Leistungsverzeichnisse je BKP-Hauptnummer. */
export function lvAusCsv(rows: CsvZeile[]): Record<string, LvZeile[]> {
  const L: Record<string, LvZeile[]> = {};
  for (const r of rows) {
    const k = (pick(r, "bkp") || "").trim().split(".")[0]!;
    if (!/^\d{1,3}$/.test(k)) continue;
    const menge = zahl(pick(r, "menge", "qty") || "1");
    const gewicht = zahl(pick(r, "gewicht", "anteil", "betrag", "preis") || "1");
    (L[k] ??= []).push([
      (pick(r, "text", "beschrieb", "bezeichnung", "position") || "Position").slice(0, 200),
      Number.isFinite(menge) && menge > 0 ? menge : 1,
      (pick(r, "einheit", "unit") || "psch").slice(0, 12),
      Number.isFinite(gewicht) && gewicht > 0 ? gewicht : 1
    ]);
  }
  return L;
}

export interface ImportFehler { zeile: number; text: string; }

/**
 * Wandelt CSV-Zeilen in BKP-Pakete. Pflicht: BKP, Bezeichnung, Budget. Fehlende Angaben erhalten vorsichtige Standardwerte
 * (Angebot = Budget, Art W, Kraljic Hebel); unbrauchbare Zeilen werden mit Grund gemeldet statt übernommen.
 */
export function paketeAusCsv(rows: CsvZeile[]): { pakete: Paket[]; fehler: ImportFehler[] } {
  const pakete: Paket[] = [], fehler: ImportFehler[] = [], gesehen = new Set<string>();
  const ARTEN: Record<string, Vertragsart> = { l: "L", lieferung: "L", w: "W", werk: "W", werkleistung: "W", lw: "LW", "lieferung mit montage": "LW", montage: "LW" };
  const KR: Record<string, Kraljic> = { routine: "Routine", hebel: "Hebel", engpass: "Engpass", strategisch: "Strategisch" };
  rows.forEach((r, i) => {
    const zeile = i + 2;
    const k = pick(r, "bkp").trim();
    const n = pick(r, "bezeichnung", "gewerk", "text", "arbeitsgattung").trim();
    const b = zahl(pick(r, "budget", "kv", "kostenvoranschlag"));
    if (!/^\d{1,3}(\.\d{1,3})?$/.test(k)) return fehler.push({ zeile, text: `BKP-Nummer fehlt oder ungültig („${k.slice(0, 20)}“)` });
    if (gesehen.has(k)) return fehler.push({ zeile, text: `BKP ${k} kommt mehrfach vor` });
    if (!n) return fehler.push({ zeile, text: `BKP ${k}: Bezeichnung fehlt` });
    if (!Number.isFinite(b) || b <= 0) return fehler.push({ zeile, text: `BKP ${k}: Budget fehlt oder ist keine positive Zahl` });
    const o = zahl(pick(r, "angebot", "offerte"));
    const lz = parseInt(pick(r, "lieferzeit", "lz"), 10), mk = parseInt(pick(r, "montage", "kw"), 10);
    gesehen.add(k);
    pakete.push({
      k, n: n.slice(0, 160), q: pick(r, "menge").slice(0, 60),
      a: ARTEN[pick(r, "art", "vertrag").trim().toLowerCase()] ?? "W",
      b, o: Number.isFinite(o) && o > 0 ? o : b,
      kr: KR[pick(r, "kraljic", "muster").trim().toLowerCase()] ?? "Hebel",
      nw: /^(ja|yes|1|x)$/i.test(pick(r, "neu").trim()),
      lz: Number.isFinite(lz) && lz >= 0 && lz < 104 ? lz : 4,
      mk: Number.isFinite(mk) && mk >= 1 && mk <= 53 ? mk : 20,
      src: pick(r, "quelle").slice(0, 120), sp: pick(r, "spar").slice(0, 20)
    });
  });
  return { pakete, fehler };
}
