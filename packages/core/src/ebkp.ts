/**
 * Kostenschätzung nach eBKP-H (SN 506 511, Elementgruppen gemäss eBKP-H 2020) aus den Bauteilen eines BIM-Modells.
 *
 * Ablauf: Jedes Bauteil erhält eine oder mehrere Positionen (z. B. Aussenwand → C02 Wandkonstruktion und
 * E02 Äussere Wandbekleidung). Die Menge kommt aus dem Modell (Fläche, Volumen, Länge oder Stück),
 * multipliziert mit einem Kostenkennwert in CHF je Einheit. Technik (D) wird über die Geschossfläche geschätzt.
 * Zuschläge für Vorbereitung (B), Planung (V), Nebenkosten (W), Reserve (Y) und MWST (Z) kommen in Prozent dazu.
 *
 * Die mitgelieferten Kennwerte sind fiktive Richtwerte für die Demo. Für echte Projekte ersetzt das Büro sie durch
 * eigene Kennwerte (z. B. aus abgerechneten Objekten oder einer Kennwert-Datenbank).
 */

export type EbkpHaupt = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H" | "I" | "J" | "V" | "W" | "Y" | "Z";
export type Einheit = "m²" | "m³" | "m" | "Stk" | "m² GF";

/** Hauptgruppen eBKP-H */
export const EBKP_HAUPT: Record<EbkpHaupt, string> = {
  A: "Grundstück", B: "Vorbereitung", C: "Konstruktion Gebäude", D: "Technik Gebäude", E: "Äussere Wandbekleidung Gebäude",
  F: "Bedachung Gebäude", G: "Ausbau Gebäude", H: "Nutzungsspezifische Anlage Gebäude", I: "Umgebung Gebäude", J: "Ausstattung Gebäude",
  V: "Planungskosten", W: "Nebenkosten zu Erstellung", Y: "Reserve, Teuerung", Z: "Mehrwertsteuer"
};

/** Elementgruppen eBKP-H, soweit sie aus einem Gebäudemodell geschätzt werden */
export const EBKP_GRUPPE: Record<string, string> = {
  B02: "Baustelleneinrichtung", B08: "Gerüst",
  C01: "Fundament, Bodenplatte", C02: "Wandkonstruktion", C03: "Stützenkonstruktion", C04: "Deckenkonstruktion, Dachkonstruktion", C05: "Ergänzende Leistung zu Konstruktion",
  D01: "Elektroanlage", D02: "Gebäudeautomation", D05: "Wärmetechnische Anlage", D07: "Lufttechnische Anlage", D08: "Wassertechnische Anlage", D09: "Abwassertechnische Anlage", D12: "Beförderungsanlage",
  E01: "Äussere Wandbekleidung unter Terrain", E02: "Äussere Wandbekleidung über Terrain", E03: "Element in Aussenwand",
  F01: "Dachhaut", F02: "Element zu Dach",
  G01: "Trennwand, Innentür, Innentor", G02: "Bodenbelag", G03: "Wandbekleidung", G04: "Deckenbekleidung", G05: "Einbauten, Schutzeinrichtung zu Ausbau",
  J01: "Mobiliar",
  V01: "Planer", W01: "Bewilligung, Gebühr", Y01: "Reserve", Z01: "Mehrwertsteuer"
};

/** Bauteil, wie es aus dem IFC-Modell kommt (siehe apps/web/src/ifc/analyse.ts) */
export interface EbkpBauteil {
  typ: string;
  predefined: string;
  name: string;
  objektTyp: string;
  /** eBKP-H-Code aus dem Modell (Klassifikation oder Merkmal), z. B. „C02.01“ */
  ebkp?: string | null;
  /** Aussenbauteil (Pset …Common.IsExternal oder Name) */
  extern?: boolean;
  flaeche: number;
  volumen: number;
  laenge: number;
}

/** Positionsart: wie Bauteile einer eBKP-Elementgruppe gemessen und bewertet werden */
export interface Positionsart {
  id: string;
  code: string;
  text: string;
  einheit: Exclude<Einheit, "m² GF">;
  /** CHF je Einheit (Richtwert Demo) */
  kennwert: number;
  /** Ersatz, wenn das Modell die Menge in der Haupteinheit nicht liefert (z. B. nur Fläche statt Volumen) */
  ersatz?: { einheit: Exclude<Einheit, "m² GF">; kennwert: number };
}

/** Kennwerte je Positionsart. Fiktive Richtwerte, Stand Demo; vom Büro zu ersetzen. */
export const POSITIONSARTEN: Positionsart[] = [
  { id: "C01-platte", code: "C01", text: "Bodenplatte, Fundamente", einheit: "m³", kennwert: 620, ersatz: { einheit: "m²", kennwert: 240 } },
  { id: "C02-wand", code: "C02", text: "Tragende Wände", einheit: "m³", kennwert: 880, ersatz: { einheit: "m²", kennwert: 265 } },
  { id: "C03-stuetze", code: "C03", text: "Stützen", einheit: "m³", kennwert: 1450, ersatz: { einheit: "Stk", kennwert: 3800 } },
  { id: "C04-decke", code: "C04", text: "Decken, Dachkonstruktion", einheit: "m³", kennwert: 760, ersatz: { einheit: "m²", kennwert: 215 } },
  { id: "C04-traeger", code: "C04", text: "Träger, Unterzüge", einheit: "m³", kennwert: 1300, ersatz: { einheit: "m", kennwert: 420 } },
  { id: "E02-fassade", code: "E02", text: "Aussenwärmedämmung, Fassadenbekleidung", einheit: "m²", kennwert: 260 },
  { id: "E03-fenster", code: "E03", text: "Fenster, Fenstertüren", einheit: "Stk", kennwert: 2900 },
  { id: "E03-tuer", code: "E03", text: "Aussentüren", einheit: "Stk", kennwert: 5200 },
  { id: "E03-sonnenschutz", code: "E03", text: "Sonnenschutz", einheit: "Stk", kennwert: 1100 },
  { id: "F01-dachhaut", code: "F01", text: "Dachhaut mit Wärmedämmung", einheit: "m²", kennwert: 240 },
  { id: "G01-leichtbau", code: "G01", text: "Leichtbauwände", einheit: "m²", kennwert: 165 },
  { id: "G01-tuer", code: "G01", text: "Innentüren", einheit: "Stk", kennwert: 1900 },
  { id: "G02-boden", code: "G02", text: "Bodenbeläge", einheit: "m²", kennwert: 135 },
  { id: "G03-wand", code: "G03", text: "Wandbekleidungen innen", einheit: "m²", kennwert: 70 },
  { id: "G04-decke", code: "G04", text: "Deckenbekleidungen", einheit: "m²", kennwert: 95 },
  { id: "G05-treppe", code: "G05", text: "Treppen", einheit: "Stk", kennwert: 14000 },
  { id: "G05-gelaender", code: "G05", text: "Geländer", einheit: "Stk", kennwert: 2400 },
  { id: "D08-apparate", code: "D08", text: "Sanitärapparate", einheit: "Stk", kennwert: 1800 },
  { id: "D12-lift", code: "D12", text: "Aufzüge", einheit: "Stk", kennwert: 95000 },
  { id: "J01-mobiliar", code: "J01", text: "Mobiliar", einheit: "Stk", kennwert: 1400 }
];

/** Technik über die Geschossfläche (CHF je m² GF, Richtwerte Demo) */
export const TECHNIK_GF: { code: string; text: string; kennwert: number }[] = [
  { code: "D01", text: "Elektroanlage", kennwert: 125 },
  { code: "D02", text: "Gebäudeautomation", kennwert: 25 },
  { code: "D05", text: "Wärmetechnische Anlage", kennwert: 95 },
  { code: "D07", text: "Lufttechnische Anlage", kennwert: 85 },
  { code: "D08", text: "Wassertechnische Anlage (Leitungen)", kennwert: 70 },
  { code: "D09", text: "Abwassertechnische Anlage", kennwert: 35 }
];

/** Zuschläge in Prozent; Basis siehe ZUSCHLAG_BASIS */
export interface Zuschlaege { B: number; V: number; W: number; Y: number; Z: number; }
export const ZUSCHLAEGE_STANDARD: Zuschlaege = { B: 6, V: 14, W: 2, Y: 8, Z: 8.1 };
export const ZUSCHLAG_TEXT: Record<keyof Zuschlaege, string> = {
  B: "Vorbereitung (Baustelleneinrichtung, Gerüst)", V: "Planungskosten", W: "Nebenkosten (Bewilligungen, Gebühren)", Y: "Reserve, Teuerung", Z: "Mehrwertsteuer"
};

/** Genauigkeit nach Phase (SIA 102 / SIA 112) */
export type Phase = "grob" | "schaetzung" | "voranschlag";
export const PHASEN: Record<Phase, { text: string; genauigkeit: number }> = {
  grob: { text: "Grobkostenschätzung (Vorstudie)", genauigkeit: 25 },
  schaetzung: { text: "Kostenschätzung (Vorprojekt)", genauigkeit: 15 },
  voranschlag: { text: "Kostenvoranschlag (Bauprojekt)", genauigkeit: 10 }
};

/** eBKP-H-Code normieren: „C2.1“, „C02.01“, „eBKP-H C02“ → „C02“ (Elementgruppe); null, wenn kein eBKP-H-Code */
export function normEbkp(s: string | null | undefined): string | null {
  const m = /^(?:e?BKP[-\s]?H?\s*)?([A-JVWYZ])\s?0?(\d{1,2})(?:[.\s]\d{1,3})*$/i.exec(String(s ?? "").trim());
  if (!m) return null;
  return m[1]!.toUpperCase() + m[2]!.padStart(2, "0");
}

const wandTyp = (t: string) => t === "IFCWALL" || t === "IFCWALLSTANDARDCASE" || t === "IFCWALLELEMENTEDCASE";
const leicht = (x: string, p: string) => /gips|leichtbau|trockenbau|ständer|staender|partition/.test(x) || p === "PARTITIONING";
const istAussen = (b: EbkpBauteil) => b.extern ?? /aussen|außen|exterior|external|fassade/i.test(`${b.name} ${b.objektTyp}`);

/** Positionsarten eines Bauteils nach Typ (ohne Klassifikation). Leere Liste: nicht schätzbar aus dem Modell. */
export function positionsartenFuer(b: EbkpBauteil): string[] {
  const t = b.typ.toUpperCase(), p = (b.predefined ?? "").toUpperCase(), x = `${b.name} ${b.objektTyp}`.toLowerCase();
  if (wandTyp(t)) {
    if (leicht(x, p)) return ["G01-leichtbau"];
    return istAussen(b) ? ["C02-wand", "E02-fassade", "G03-wand"] : ["C02-wand", "G03-wand"];
  }
  if (t === "IFCSLAB") return p === "ROOF" ? ["C04-decke", "F01-dachhaut"] : p === "BASESLAB" ? ["C01-platte"] : ["C04-decke"];
  if (t === "IFCFOOTING" || t === "IFCPILE") return ["C01-platte"];
  if (t === "IFCCOLUMN") return ["C03-stuetze"];
  if (t === "IFCBEAM" || t === "IFCMEMBER") return ["C04-traeger"];
  if (t === "IFCROOF") return ["F01-dachhaut"];
  if (t === "IFCWINDOW" || t === "IFCCURTAINWALL") return ["E03-fenster"];
  if (t === "IFCDOOR") return istAussen(b) ? ["E03-tuer"] : ["G01-tuer"];
  if (t === "IFCSHADINGDEVICE") return ["E03-sonnenschutz"];
  if (t === "IFCCOVERING") return p === "CEILING" ? ["G04-decke"] : p === "CLADDING" ? [istAussen(b) ? "E02-fassade" : "G03-wand"] : p === "ROOFING" ? ["F01-dachhaut"] : ["G02-boden"];
  if (t === "IFCSTAIR" || t === "IFCSTAIRFLIGHT") return ["G05-treppe"];
  if (t === "IFCRAILING") return ["G05-gelaender"];
  if (t === "IFCSANITARYTERMINAL" || t === "IFCWASTETERMINAL") return ["D08-apparate"];
  if (t === "IFCTRANSPORTELEMENT") return ["D12-lift"];
  if (["IFCFURNITURE", "IFCFURNISHINGELEMENT", "IFCSYSTEMFURNITUREELEMENT"].includes(t)) return ["J01-mobiliar"];
  return [];
}

/** Geschossfläche aus dem Modell: Summe der Geschossdecken und Bodenplatten (ohne Dach) */
export function geschossflaecheAusModell(L: EbkpBauteil[]): number {
  return L.filter(b => b.typ.toUpperCase() === "IFCSLAB" && (b.predefined ?? "").toUpperCase() !== "ROOF").reduce((s, b) => s + b.flaeche, 0);
}

export interface SchaetzPosition {
  id: string;
  code: string;
  text: string;
  einheit: Einheit;
  menge: number;
  kennwert: number;
  betrag: number;
  /** Anzahl Bauteile aus dem Modell (Technik über GF: 0) */
  bauteile: number;
  /** Bauteile ohne Menge in der benötigten Einheit (nicht bewertet) */
  ohneMenge: number;
  /** Herkunft der Zuordnung */
  quelle: "modell" | "klassifikation" | "flaeche";
}

export interface Schaetzung {
  phase: Phase;
  genauigkeit: number;
  gf: number;
  positionen: SchaetzPosition[];
  /** Summen je Elementgruppe (C01, C02 …) und Hauptgruppe (C, D …), ohne Zuschläge */
  gruppen: Record<string, number>;
  haupt: Partial<Record<EbkpHaupt, number>>;
  /** Bauwerkskosten C–J */
  bauwerk: number;
  zuschlaege: { code: keyof Zuschlaege; prozent: number; basis: number; betrag: number }[];
  /** Erstellungskosten inkl. Reserve, ohne MWST */
  netto: number;
  mwst: number;
  total: number;
  von: number;
  bis: number;
  /** CHF je m² GF (Bauwerkskosten) */
  kennwertGf: number;
  nichtZugeordnet: { typ: string; anzahl: number }[];
}

export interface SchaetzParameter {
  phase?: Phase;
  /** Geschossfläche; ohne Angabe aus dem Modell */
  gf?: number;
  /** Eigene Kennwerte je Positionsart oder Technik-Code */
  kennwerte?: Record<string, number>;
  zuschlaege?: Partial<Zuschlaege>;
}

const MENGE: Record<Positionsart["einheit"], (b: EbkpBauteil) => number> = { "m²": b => b.flaeche, "m³": b => b.volumen, m: b => b.laenge, Stk: () => 1 };
const r2 = (x: number) => Math.round(x * 100) / 100;

/** Schätzt die Kosten nach eBKP-H aus den Bauteilen eines Modells */
export function schaetzeKosten(L: EbkpBauteil[], par: SchaetzParameter = {}): Schaetzung {
  const phase = par.phase ?? "schaetzung", kw = par.kennwerte ?? {};
  const z: Zuschlaege = { ...ZUSCHLAEGE_STANDARD, ...par.zuschlaege };
  const arten = new Map(POSITIONSARTEN.map(a => [a.id, a]));
  const pos = new Map<string, SchaetzPosition>();
  const fehlt = new Map<string, number>();
  const neu = (a: Positionsart, quelle: SchaetzPosition["quelle"]): SchaetzPosition =>
    ({ id: a.id, code: a.code, text: a.text, einheit: a.einheit, menge: 0, kennwert: kw[a.id] ?? a.kennwert, betrag: 0, bauteile: 0, ohneMenge: 0, quelle });

  for (const b of L) {
    let ids = positionsartenFuer(b), quelle: SchaetzPosition["quelle"] = "modell";
    const code = normEbkp(b.ebkp);
    if (code) {
      // Klassifikation aus dem Modell hat Vorrang: passende Positionsart dieser Elementgruppe, sonst die erste der Gruppe
      const passend = ids.filter(i => arten.get(i)!.code === code);
      const erste = POSITIONSARTEN.find(a => a.code === code)?.id;
      ids = passend.length ? passend : erste ? [erste] : [];
      quelle = "klassifikation";
      if (!ids.length) { fehlt.set(`${b.typ} (eBKP-H ${code})`, (fehlt.get(`${b.typ} (eBKP-H ${code})`) ?? 0) + 1); continue; }
    }
    if (!ids.length) { fehlt.set(b.typ, (fehlt.get(b.typ) ?? 0) + 1); continue; }
    for (const id of ids) {
      let a = arten.get(id)!, m = MENGE[a.einheit](b);
      // Menge fehlt in der Haupteinheit: Ersatzeinheit mit eigenem Kennwert (eigene Position)
      if (!(m > 0) && a.ersatz && MENGE[a.ersatz.einheit](b) > 0) {
        a = { id: `${a.id}~${a.ersatz.einheit}`, code: a.code, text: a.text, einheit: a.ersatz.einheit, kennwert: a.ersatz.kennwert };
        m = MENGE[a.einheit](b);
      }
      const k = `${a.id}|${quelle}`;
      const p = pos.get(k) ?? neu(a, quelle);
      p.bauteile++;
      if (m > 0) p.menge += m; else p.ohneMenge++;
      pos.set(k, p);
    }
  }
  const gf = par.gf ?? geschossflaecheAusModell(L);
  const positionen = [...pos.values()];
  if (gf > 0) for (const t of TECHNIK_GF)
    positionen.push({ id: `${t.code}-gf`, code: t.code, text: t.text, einheit: "m² GF", menge: gf, kennwert: kw[`${t.code}-gf`] ?? t.kennwert, betrag: 0, bauteile: 0, ohneMenge: 0, quelle: "flaeche" });
  return summiere(positionen, { phase, gf, zuschlaege: z }, [...fehlt].map(([typ, anzahl]) => ({ typ, anzahl })).sort((a, b) => b.anzahl - a.anzahl));
}

/** Rechnet Beträge, Gruppen, Zuschläge und Total aus Positionen (auch für gespeicherte oder angepasste Stände) */
export function summiere(pos: SchaetzPosition[], par: { phase: Phase; gf: number; zuschlaege: Zuschlaege }, nichtZugeordnet: Schaetzung["nichtZugeordnet"] = []): Schaetzung {
  const positionen = pos.map(p => { const menge = r2(p.menge); return { ...p, menge, betrag: Math.round(menge * p.kennwert) }; });
  positionen.sort((a, b) => a.code.localeCompare(b.code) || a.text.localeCompare(b.text) || a.einheit.localeCompare(b.einheit));
  const z = par.zuschlaege, gf = par.gf, phase = par.phase;
  const gruppen: Record<string, number> = {}, haupt: Partial<Record<EbkpHaupt, number>> = {};
  for (const p of positionen) {
    gruppen[p.code] = (gruppen[p.code] ?? 0) + p.betrag;
    const h = p.code[0] as EbkpHaupt;
    haupt[h] = (haupt[h] ?? 0) + p.betrag;
  }
  const bauwerk = positionen.reduce((s, p) => s + p.betrag, 0);
  const zu: Schaetzung["zuschlaege"] = [];
  const add = (code: keyof Zuschlaege, basis: number) => { const betrag = Math.round(basis * z[code] / 100); zu.push({ code, prozent: z[code], basis, betrag }); haupt[code] = betrag; return betrag; };
  const B = add("B", bauwerk);
  const V = add("V", bauwerk + B);
  const W = add("W", bauwerk + B + V);
  const Y = add("Y", bauwerk + B + V + W);
  const netto = bauwerk + B + V + W + Y;
  const mwst = add("Z", netto);
  const total = netto + mwst, g = PHASEN[phase].genauigkeit;
  return {
    phase, genauigkeit: g, gf: r2(gf), positionen, gruppen, haupt, bauwerk, zuschlaege: zu, netto, mwst, total,
    von: Math.round(total * (1 - g / 100)), bis: Math.round(total * (1 + g / 100)),
    kennwertGf: gf > 0 ? Math.round(bauwerk / gf) : 0,
    nichtZugeordnet
  };
}

/** Vergleich zweier Stände: Differenz je Elementgruppe */
export function vergleicheSchaetzungen(alt: Pick<Schaetzung, "gruppen" | "total">, neu: Pick<Schaetzung, "gruppen" | "total">) {
  const codes = [...new Set([...Object.keys(alt.gruppen), ...Object.keys(neu.gruppen)])].sort();
  return {
    total: neu.total - alt.total,
    gruppen: codes.map(code => ({ code, alt: alt.gruppen[code] ?? 0, neu: neu.gruppen[code] ?? 0, delta: (neu.gruppen[code] ?? 0) - (alt.gruppen[code] ?? 0) })).filter(x => x.delta !== 0)
  };
}

/** CSV (Semikolon, Excel-tauglich) einer Schätzung. Texte deutsch, Übersetzung über t(). */
export function schaetzungCsv(s: Schaetzung, t: (de: string) => string = x => x): string {
  const q = (v: unknown) => { const x = String(v ?? ""); const y = /^[=+\-@\t\r]/.test(x) ? "'" + x : x; return /[;"\n]/.test(y) ? `"${y.replace(/"/g, '""')}"` : y; };
  const n = (x: number) => String(x);
  const Z = [[t("eBKP-H"), t("Bezeichnung"), t("Position"), t("Menge"), t("Einheit"), t("Kennwert CHF"), t("Betrag CHF")]];
  for (const p of s.positionen) Z.push([p.code, t(EBKP_GRUPPE[p.code] ?? p.code), t(p.text), n(p.menge), p.einheit, n(p.kennwert), n(p.betrag)]);
  Z.push(["C–J", t("Bauwerkskosten"), "", "", "", "", n(s.bauwerk)]);
  for (const x of s.zuschlaege) Z.push([x.code, t(EBKP_HAUPT[x.code as EbkpHaupt]), t(ZUSCHLAG_TEXT[x.code]), n(x.prozent), "%", "", n(x.betrag)]);
  Z.push(["", t("Total inkl. MWST"), "", "", "", "", n(s.total)]);
  return "﻿" + Z.map(r => r.map(q).join(";")).join("\r\n") + "\r\n";
}
