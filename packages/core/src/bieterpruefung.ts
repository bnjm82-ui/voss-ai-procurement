/**
 * Bieterprüfung: Bonität (Eignung) und Performance aus früheren Aufträgen (Qualität).
 *
 * Bonität ist ein Eignungskriterium: Eine rote Ampel schliesst den Bieter nicht automatisch aus,
 * er wird aber nie empfohlen und rückt in der Rangliste ans Ende. Gelb heisst: Sicherheiten prüfen.
 * Die Performance (Scorecard) ersetzt die pauschale Bewertung als Qualitätsnote im Angebotsvergleich.
 */
import { rnd, seedFuer, type Preisspiegel } from "./compare.js";
import type { Bieter } from "./types.js";

export type Ampel = "gruen" | "gelb" | "rot";
export type HrStatus = "aktiv" | "liquidation" | "geloescht" | "unbekannt";
export type Zahlungsverhalten = "gut" | "verzoegert" | "schlecht" | "unbekannt";
/** Herkunft einer Bonitätsauskunft */
export type BonitaetsQuelle = "demo" | "creditreform" | "crif" | "moneyhouse" | "zefix" | "manuell";

export interface Bonitaet {
  /** Bieternummer (Bieterliste) */
  bieter: string;
  /** Unternehmens-Identifikationsnummer, z. B. CHE-123.456.789 */
  uid: string | null;
  quelle: BonitaetsQuelle;
  /** Datum der Auskunft (JJJJ-MM-TT) */
  stand: string;
  /** Bonitätsindex 0 (sehr schlecht) bis 100 (sehr gut) */
  score: number;
  ampel: Ampel;
  hr_status: HrStatus;
  /** Betreibungen der letzten 24 Monate */
  betreibungen: number;
  zahlungsverhalten: Zahlungsverhalten;
  gruendungsjahr: number | null;
  /** Empfohlene Kreditlimite (höchster Auftragswert ohne Sicherheiten) in CHF */
  limite_chf: number | null;
  hinweise: string[];
}

/** Ampel aus Score, Handelsregister und Betreibungen */
export function bonitaetsAmpel(x: Pick<Bonitaet, "score" | "hr_status" | "betreibungen" | "zahlungsverhalten">): Ampel {
  if (x.hr_status === "liquidation" || x.hr_status === "geloescht" || x.score < 40 || x.zahlungsverhalten === "schlecht") return "rot";
  if (x.score < 65 || x.betreibungen > 0 || x.zahlungsverhalten === "verzoegert" || x.hr_status === "unbekannt") return "gelb";
  return "gruen";
}

/** Auskunft älter als 6 Monate: vor der Vergabe erneuern */
export const bonitaetVeraltet = (b: Pick<Bonitaet, "stand">, heute: Date = new Date()): boolean =>
  (heute.getTime() - new Date(b.stand).getTime()) / 864e5 > 183;

/** Ampel für einen konkreten Auftrag: Übersteigt der Auftragswert die Kreditlimite, mindestens Gelb. */
export function ampelFuerAuftrag(b: Bonitaet, auftragswert: number): { ampel: Ampel; ueberLimite: boolean } {
  const ueberLimite = b.limite_chf != null && auftragswert > b.limite_chf;
  return { ampel: b.ampel === "gruen" && ueberLimite ? "gelb" : b.ampel, ueberLimite };
}

/* ---------- Performance (Bewertung abgeschlossener Aufträge) ---------- */

export interface Auftragsbewertung {
  id?: string;
  /** Bieternummer */
  bieter: string;
  projekt: string;
  bkp: string;
  /** Abnahme (JJJJ-MM-TT) */
  abgeschlossen: string;
  auftragswert_chf: number;
  /** Noten 1 (schlecht) bis 5 (sehr gut) */
  termintreue: number;
  qualitaet: number;
  kostentreue: number;
  /** Nachträge in % der Auftragssumme */
  nachtraege_prozent: number;
  /** Mängel bei der Abnahme (Anzahl) */
  maengel: number;
  kommentar?: string;
  bewertet_von?: string;
}

export interface Scorecard {
  bieter: string;
  anzahl: number;
  termintreue: number;
  qualitaet: number;
  kostentreue: number;
  /** Ø Nachträge in % (nach Auftragswert gewichtet) */
  nachtraege_prozent: number;
  /** Ø Mängel je Abnahme */
  maengel: number;
  nachtragsnote: number;
  maengelnote: number;
  /** Gesamtnote 1..5 */
  gesamt: number;
  /** Vergleich der neueren mit der älteren Hälfte (ab 4 Bewertungen) */
  trend: "besser" | "gleich" | "schlechter" | null;
  letzte: string | null;
}

/** Gewichte der Scorecard (Summe 100) */
export const PERFORMANCE_GEWICHTE = { termintreue: 25, qualitaet: 30, kostentreue: 15, nachtraege: 15, maengel: 15 } as const;

export const nachtragsnote = (p: number): number => (p <= 3 ? 5 : p <= 6 ? 4 : p <= 10 ? 3 : p <= 15 ? 2 : 1);
export const maengelnote = (n: number): number => (n <= 0.5 ? 5 : n <= 2 ? 4 : n <= 5 ? 3 : n <= 10 ? 2 : 1);

const r2 = (v: number) => Math.round(v * 100) / 100;
const note = (b: Auftragsbewertung) => {
  const G = PERFORMANCE_GEWICHTE;
  return (b.termintreue * G.termintreue + b.qualitaet * G.qualitaet + b.kostentreue * G.kostentreue + nachtragsnote(b.nachtraege_prozent) * G.nachtraege + maengelnote(b.maengel) * G.maengel) / 100;
};

/** Verdichtet die Bewertungen eines Bieters zur Scorecard; null ohne Bewertungen. */
export function scorecard(bieter: string, liste: Auftragsbewertung[]): Scorecard | null {
  const L = liste.filter(b => b.bieter === bieter).sort((a, b) => a.abgeschlossen.localeCompare(b.abgeschlossen));
  if (!L.length) return null;
  const n = L.length, avg = (f: (b: Auftragsbewertung) => number) => L.reduce((s, b) => s + f(b), 0) / n;
  const wert = L.reduce((s, b) => s + Math.max(0, b.auftragswert_chf), 0);
  const nachtraege = wert > 0 ? L.reduce((s, b) => s + b.nachtraege_prozent * Math.max(0, b.auftragswert_chf), 0) / wert : avg(b => b.nachtraege_prozent);
  const maengel = avg(b => b.maengel);
  const G = PERFORMANCE_GEWICHTE;
  const termintreue = avg(b => b.termintreue), qualitaet = avg(b => b.qualitaet), kostentreue = avg(b => b.kostentreue);
  const nn = nachtragsnote(nachtraege), mn = maengelnote(maengel);
  const gesamt = (termintreue * G.termintreue + qualitaet * G.qualitaet + kostentreue * G.kostentreue + nn * G.nachtraege + mn * G.maengel) / 100;
  let trend: Scorecard["trend"] = null;
  if (n >= 4) {
    const h = Math.floor(n / 2), alt = L.slice(0, h).reduce((s, b) => s + note(b), 0) / h, neu = L.slice(n - h).reduce((s, b) => s + note(b), 0) / h;
    trend = neu - alt > 0.25 ? "besser" : alt - neu > 0.25 ? "schlechter" : "gleich";
  }
  return { bieter, anzahl: n, termintreue: r2(termintreue), qualitaet: r2(qualitaet), kostentreue: r2(kostentreue), nachtraege_prozent: Math.round(nachtraege * 10) / 10, maengel: Math.round(maengel * 10) / 10, nachtragsnote: nn, maengelnote: mn, gesamt: r2(gesamt), trend, letzte: L[n - 1]!.abgeschlossen };
}

/** Scorecards aller Bieter mit mindestens einer Bewertung */
export function scorecards(liste: Auftragsbewertung[]): Record<string, Scorecard> {
  const out: Record<string, Scorecard> = {};
  for (const id of new Set(liste.map(b => b.bieter))) out[id] = scorecard(id, liste)!;
  return out;
}

/* ---------- Anwendung im Angebotsvergleich ---------- */

export interface BieterPruefung {
  /** neueste Bonitätsauskunft je Bieternummer */
  bonitaet: Record<string, Bonitaet>;
  /** Scorecard je Bieternummer */
  performance: Record<string, Scorecard>;
}

export const LEERE_PRUEFUNG: BieterPruefung = { bonitaet: {}, performance: {} };

/**
 * Ergänzt einen Preisspiegel um Bonität und Performance:
 * Die Qualitätsnote kommt aus der Scorecard (falls vorhanden), die Bonität wird für die Rangliste mitgegeben.
 * Ohne Prüfdaten bleibt der Preisspiegel unverändert.
 */
export function mitBieterpruefung(m: Preisspiegel, x: BieterPruefung): Preisspiegel {
  if (!m.bid.length) return m;
  return {
    ...m,
    bid: m.bid.map(a => {
      const id = a.b.id, sc = id ? x.performance[id] : undefined, bo = id ? x.bonitaet[id] : undefined;
      if (!sc && !bo) return a;
      const n = { ...a };
      if (sc) { n.perf = sc; n.quali = sc.gesamt; }
      if (bo) { n.boni = bo; n.boniAmpel = ampelFuerAuftrag(bo, a.total).ampel; }
      return n;
    })
  };
}

/* ---------- Demo-Daten (deterministisch, fiktiv) ---------- */

const ISO = (d: Date) => d.toISOString().slice(0, 10);

/** Fiktive Bonitätsauskunft für die Vorführung. Gleicher Bieter, gleiches Ergebnis. */
export function demoBonitaet(b: Bieter, stichtag: Date = new Date("2026-11-20")): Bonitaet {
  const r = rnd(seedFuer("boni" + b.id + b.name));
  const x = r();
  // etwa 80 % grün, 15 % gelb, 5 % rot; neue Lieferanten eher gelb
  let score = Math.round(x < 0.05 ? 22 + r() * 16 : x < (b.neu ? 0.45 : 0.2) ? 48 + r() * 16 : 68 + r() * 30);
  const hr_status: HrStatus = x < 0.02 ? "liquidation" : "aktiv";
  const betreibungen = score < 40 ? 2 + Math.floor(r() * 4) : score < 65 ? Math.floor(r() * 2) : 0;
  const zahlungsverhalten: Zahlungsverhalten = score < 40 ? "schlecht" : score < 60 ? "verzoegert" : "gut";
  if (hr_status !== "aktiv") score = Math.min(score, 30);
  const gruendungsjahr = b.neu ? 2019 + Math.floor(r() * 6) : 1950 + Math.floor(r() * 65);
  const limite_chf = Math.round((score < 40 ? 20_000 : score < 65 ? 80_000 + r() * 120_000 : 250_000 + r() * 1_250_000) / 10_000) * 10_000;
  const uid = `CHE-${String(100 + Math.floor(r() * 900))}.${String(Math.floor(r() * 1000)).padStart(3, "0")}.${String(Math.floor(r() * 1000)).padStart(3, "0")}`;
  const hinweise: string[] = [];
  if (hr_status === "liquidation") hinweise.push("Handelsregister: in Liquidation");
  if (betreibungen) hinweise.push(`${betreibungen} Betreibung(en) in den letzten 24 Monaten`);
  if (zahlungsverhalten === "verzoegert") hinweise.push("Zahlungen an Lieferanten teilweise verzögert");
  if (zahlungsverhalten === "schlecht") hinweise.push("Zahlungsverhalten schlecht");
  if (stichtag.getFullYear() - gruendungsjahr < 3) hinweise.push("Junges Unternehmen (unter 3 Jahre)");
  const stand = ISO(new Date(stichtag.getTime() - Math.floor(r() * 60) * 864e5));
  const o = { bieter: b.id, uid, quelle: "demo" as const, stand, score, hr_status, betreibungen, zahlungsverhalten, gruendungsjahr, limite_chf, hinweise };
  return { ...o, ampel: bonitaetsAmpel(o) };
}

const PROJEKTE_DEMO = ["Wohnüberbauung Seefeld", "Schulhaus Breite", "Bürohaus Lagerstrasse", "Alterszentrum Sonnhalde", "Gewerbebau Industriestrasse", "Sanierung MFH Bergstrasse", "Hotel Bahnhofplatz", "Laborgebäude Campus Nord"];

/** Fiktive Auftragsbewertungen (so viele wie Aufträge, höchstens 8), passend zur Bewertung des Bieters. */
export function demoAuftragsbewertungen(b: Bieter, stichtag: Date = new Date("2026-11-20")): Auftragsbewertung[] {
  const r = rnd(seedFuer("perf" + b.id + b.name)), n = Math.min(8, Math.max(0, Math.round(b.auftr)));
  const clamp = (v: number) => Math.min(5, Math.max(1, Math.round(v)));
  // leichte Entwicklung über die Zeit, damit ein Trend sichtbar wird
  const drift = (r() - 0.5) * 1.2;
  return Array.from({ length: n }, (_, i) => {
    const t = n > 1 ? i / (n - 1) - 0.5 : 0, basis = b.rating + drift * t;
    const tage = Math.round((n - i) * (120 + r() * 120));
    return {
      bieter: b.id, projekt: PROJEKTE_DEMO[Math.floor(r() * PROJEKTE_DEMO.length)]!, bkp: b.bkp[0] ?? "",
      abgeschlossen: ISO(new Date(stichtag.getTime() - tage * 864e5)),
      auftragswert_chf: Math.round((40_000 + r() * 460_000) / 1000) * 1000,
      termintreue: clamp(basis + (r() - 0.5) * 1.6), qualitaet: clamp(basis + (r() - 0.5) * 1.2), kostentreue: clamp(basis + (r() - 0.5) * 1.6),
      nachtraege_prozent: Math.round(Math.max(0, (5.2 - basis) * 3.2 + (r() - 0.3) * 6) * 10) / 10,
      maengel: Math.max(0, Math.round((5.2 - basis) * 2.5 + (r() - 0.5) * 4))
    };
  });
}

/** Prüfdaten der Vorführung für eine ganze Bieterliste */
export function demoPruefung(liste: Bieter[]): BieterPruefung {
  const bonitaet: Record<string, Bonitaet> = {};
  for (const b of liste) if (b.id) bonitaet[b.id] = demoBonitaet(b);
  return { bonitaet, performance: scorecards(liste.flatMap(b => (b.id ? demoAuftragsbewertungen(b) : []))) };
}
