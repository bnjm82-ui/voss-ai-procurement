/**
 * Planfreigaben und Planänderungen: Wer hat welchen Planstand freigegeben, und was kostet eine Änderung.
 *
 * Jeder Plan hat Revisionen (Index A, B, C …). Eine neue Revision wird zuerst durch die Planung geprüft
 * (Gesamtleitung oder Fachplaner), danach durch die Bauherrschaft freigegeben, sobald sie Kosten oder Termine
 * verändert. Wer auf Seite Bauherrschaft entscheidet, folgt der Freigabestufe der Kostenfolge
 * (gleiche Wertgrenzen wie bei Vergaben: A, B, C). Vier-Augen-Prinzip: Wer die Revision erfasst hat,
 * gibt sie nicht selbst frei, und dieselbe Person unterschreibt nicht für Planung und Bauherrschaft.
 */
import type { Schwellen } from "./types.js";
import type { Stufe } from "./rules.js";

export type Disziplin = "architektur" | "tragwerk" | "hlks" | "elektro" | "fassade" | "umgebung";
export const DISZIPLIN: Record<Disziplin, { text: string; kurz: string }> = {
  architektur: { text: "Architektur", kurz: "ARC" },
  tragwerk: { text: "Tragwerk", kurz: "TWP" },
  hlks: { text: "Gebäudetechnik HLKS", kurz: "HLKS" },
  elektro: { text: "Elektro", kurz: "ELE" },
  fassade: { text: "Fassade", kurz: "FAS" },
  umgebung: { text: "Umgebung", kurz: "UMG" }
};

/** Grund der Änderung: entscheidet, wer die Mehrkosten trägt */
export type Aenderungsgrund = "bauherr" | "planung" | "behoerde" | "unvorhergesehen" | "optimierung";
export const GRUND: Record<Aenderungsgrund, { text: string; traeger: string }> = {
  bauherr: { text: "Bestellungsänderung Bauherrschaft", traeger: "Bauherrschaft" },
  planung: { text: "Planungsfehler oder Koordination", traeger: "Planung (Regress prüfen)" },
  behoerde: { text: "Auflage Behörde", traeger: "Bauherrschaft" },
  unvorhergesehen: { text: "Unvorhergesehene Verhältnisse (Bestand, Baugrund)", traeger: "Bauherrschaft" },
  optimierung: { text: "Optimierung, Einsparung", traeger: "Bauherrschaft" }
};

export type RevisionsStatus = "in_pruefung" | "freigegeben" | "zurueckgewiesen" | "ersetzt";
export type FreigabeRolle = "planung" | "bauherr";
export type FreigabeEntscheid = "freigegeben" | "zurueckgewiesen";

export interface Kostenfolge {
  /** BKP-Paket, das die Änderung trifft */
  bkp: string;
  /** optional: eBKP-H-Elementgruppe */
  ebkp?: string;
  /** Mehr- (positiv) oder Minderkosten (negativ) in CHF netto */
  betrag: number;
  text?: string;
}

export interface Aenderung {
  grund: Aenderungsgrund;
  kosten: Kostenfolge[];
  /** Terminfolge in Arbeitstagen (0 = keine) */
  termin_tage: number;
}

export interface PlanFreigabe {
  rolle: FreigabeRolle;
  entscheid: FreigabeEntscheid;
  name: string;
  /** Rolle in der App (z. B. Einkaufsleitung), für das Protokoll */
  funktion?: string;
  datum: string;
  kommentar: string;
  benutzer_id?: string;
}

export interface PlanRevision {
  id: string;
  index: string;
  datum: string;
  /** Verfasser (Büro, Person) */
  verfasser: string;
  beschreibung: string;
  aenderung: Aenderung | null;
  freigaben: PlanFreigabe[];
  erfasst_von?: string;
  erfasst_von_id?: string;
}

export interface Plan {
  id: string;
  nr: string;
  titel: string;
  disziplin: Disziplin;
  geschoss: string;
  massstab: string;
  revisionen: PlanRevision[];
}

/** Summe der Kostenfolge (Mehr- minus Minderkosten) */
export const kostenfolge = (r: Pick<PlanRevision, "aenderung">): number => (r.aenderung?.kosten ?? []).reduce((s, k) => s + k.betrag, 0);

/** Freigabestufe der Bauherrschaft aus dem Betrag der Kostenfolge (Mehr- und Minderkosten zählen gleich) */
export function planStufe(r: Pick<PlanRevision, "aenderung">, s: Schwellen): Stufe {
  const k = Math.abs(kostenfolge(r)), t = r.aenderung?.termin_tage ?? 0;
  const l: Stufe = k <= s.A ? 0 : k <= s.B ? 1 : 2;
  // Terminverschiebung über 10 Arbeitstage: mindestens Stufe B
  return t > 10 && l < 1 ? 1 : l;
}

/** Braucht die Revision eine Freigabe der Bauherrschaft? (sobald Kosten oder Termine betroffen sind) */
export const brauchtBauherr = (r: Pick<PlanRevision, "aenderung">): boolean =>
  !!r.aenderung && (r.aenderung.kosten.some(k => k.betrag !== 0) || r.aenderung.termin_tage > 0);

export const benoetigteRollen = (r: Pick<PlanRevision, "aenderung">): FreigabeRolle[] => (brauchtBauherr(r) ? ["planung", "bauherr"] : ["planung"]);

/** Status einer Revision aus ihren Freigaben (ohne „ersetzt“, das ergibt sich aus dem Plan) */
export function revisionsStatus(r: PlanRevision): Exclude<RevisionsStatus, "ersetzt"> {
  if (r.freigaben.some(f => f.entscheid === "zurueckgewiesen")) return "zurueckgewiesen";
  return benoetigteRollen(r).every(rolle => r.freigaben.some(f => f.rolle === rolle && f.entscheid === "freigegeben")) ? "freigegeben" : "in_pruefung";
}

/** Welche Freigabe als Nächstes fehlt (null, wenn abgeschlossen) */
export function naechsteFreigabe(r: PlanRevision): FreigabeRolle | null {
  if (revisionsStatus(r) !== "in_pruefung") return null;
  return benoetigteRollen(r).find(rolle => !r.freigaben.some(f => f.rolle === rolle)) ?? null;
}

const indexWert = (i: string) => { let n = 0; for (const c of i.toUpperCase()) n = n * 26 + (c.charCodeAt(0) - 64); return n; };
/** Revisionen absteigend (neueste zuerst) */
export const sortiereRevisionen = (L: PlanRevision[]) => [...L].sort((a, b) => indexWert(b.index) - indexWert(a.index) || b.datum.localeCompare(a.datum));

/** Nächster Revisionsindex: A → B … Z → AA */
export function naechsterIndex(p: Pick<Plan, "revisionen">): string {
  const max = p.revisionen.reduce((m, r) => Math.max(m, indexWert(r.index)), 0) + 1;
  let n = max, s = "";
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

export interface PlanStand {
  plan: Plan;
  /** gültiger, freigegebener Planstand (neueste freigegebene Revision) */
  gueltig: PlanRevision | null;
  /** Revision in Prüfung (neueste offene) */
  offen: PlanRevision | null;
  status: (r: PlanRevision) => RevisionsStatus;
}

export function planStand(p: Plan): PlanStand {
  const R = sortiereRevisionen(p.revisionen);
  const gueltig = R.find(r => revisionsStatus(r) === "freigegeben") ?? null;
  const offen = R.find(r => revisionsStatus(r) === "in_pruefung") ?? null;
  return {
    plan: p, gueltig, offen,
    status: r => { const s = revisionsStatus(r); return s === "freigegeben" && gueltig && r.id !== gueltig.id ? "ersetzt" : s; }
  };
}

export type FreigabeFehler = "abgeschlossen" | "reihenfolge" | "nicht_noetig" | "vier_augen" | "doppelt";

/**
 * Prüft, ob eine Person die Freigabe in dieser Rolle abgeben darf (fachlich; die Berechtigung der App-Rolle prüft der Aufrufer).
 * person: Benutzer-ID im Serverbetrieb, Name in der Offline-Demo.
 */
export function pruefeFreigabe(r: PlanRevision, rolle: FreigabeRolle, person: string): FreigabeFehler | null {
  if (revisionsStatus(r) !== "in_pruefung") return "abgeschlossen";
  if (!benoetigteRollen(r).includes(rolle)) return "nicht_noetig";
  if (r.freigaben.some(f => f.rolle === rolle)) return "doppelt";
  if (rolle === "bauherr" && !r.freigaben.some(f => f.rolle === "planung")) return "reihenfolge";
  const wer = (x: { benutzer_id?: string; name: string }) => x.benutzer_id ?? x.name;
  if ((r.erfasst_von_id ?? r.erfasst_von) === person) return "vier_augen";
  if (r.freigaben.some(f => wer(f) === person)) return "vier_augen";
  return null;
}

export const FREIGABE_FEHLER: Record<FreigabeFehler, string> = {
  abgeschlossen: "Diese Revision ist bereits entschieden",
  reihenfolge: "Zuerst prüft die Planung, danach entscheidet die Bauherrschaft",
  nicht_noetig: "Für diese Revision braucht es keine Freigabe der Bauherrschaft",
  vier_augen: "Vier-Augen-Prinzip: Wer die Revision erfasst oder schon unterschrieben hat, gibt sie nicht noch einmal frei",
  doppelt: "Diese Freigabe liegt bereits vor"
};

export interface Aenderungsbilanz {
  /** freigegebene Kostenfolgen */
  freigegeben: number;
  /** in Prüfung */
  offen: number;
  /** zurückgewiesen (nicht wirksam) */
  zurueckgewiesen: number;
  termin_tage: number;
  /** freigegebene Kostenfolge je BKP */
  jeBkp: Record<string, number>;
  /** in Prüfung je BKP */
  offenJeBkp: Record<string, number>;
  /** freigegebene Kostenfolge je Grund */
  jeGrund: Partial<Record<Aenderungsgrund, number>>;
  anzahl: { plaene: number; revisionen: number; offen: number };
}

/** Bilanz aller Planänderungen eines Projekts */
export function aenderungsbilanz(plaene: Plan[]): Aenderungsbilanz {
  const b: Aenderungsbilanz = { freigegeben: 0, offen: 0, zurueckgewiesen: 0, termin_tage: 0, jeBkp: {}, offenJeBkp: {}, jeGrund: {}, anzahl: { plaene: plaene.length, revisionen: 0, offen: 0 } };
  for (const p of plaene) for (const r of p.revisionen) {
    b.anzahl.revisionen++;
    const s = revisionsStatus(r), k = kostenfolge(r);
    if (s === "in_pruefung") b.anzahl.offen++;
    if (!r.aenderung) continue;
    if (s === "freigegeben") {
      b.freigegeben += k; b.termin_tage += r.aenderung.termin_tage;
      b.jeGrund[r.aenderung.grund] = (b.jeGrund[r.aenderung.grund] ?? 0) + k;
      for (const x of r.aenderung.kosten) b.jeBkp[x.bkp] = (b.jeBkp[x.bkp] ?? 0) + x.betrag;
    } else if (s === "in_pruefung") {
      b.offen += k;
      for (const x of r.aenderung.kosten) b.offenJeBkp[x.bkp] = (b.offenJeBkp[x.bkp] ?? 0) + x.betrag;
    } else b.zurueckgewiesen += k;
  }
  return b;
}

/**
 * Wirkung auf ein BKP-Paket: noch nicht vergeben → Budget anpassen; schon vergeben → Nachtrag beim Unternehmer.
 */
export function wirkungAufPaket(bkp: string, betrag: number, vergeben: boolean): { art: "budget" | "nachtrag"; text: string } {
  return vergeben
    ? { art: "nachtrag", text: betrag >= 0 ? "Nachtrag beim Unternehmer (Paket vergeben)" : "Minderung beim Unternehmer (Paket vergeben)" }
    : { art: "budget", text: betrag >= 0 ? "Budget erhöhen (noch nicht vergeben)" : "Budget senken (noch nicht vergeben)" };
}

/** Fiktive Demo-Pläne zum Referenzprojekt (Umnutzung Büro → 28 Business-Apartments) */
export function demoPlaene(): Plan[] {
  const f = (rolle: FreigabeRolle, name: string, funktion: string, datum: string, kommentar = "", entscheid: FreigabeEntscheid = "freigegeben"): PlanFreigabe => ({ rolle, entscheid, name, funktion, datum, kommentar });
  const PL = "Nadia Brunner", ARC = "Atelier Brunner Architekten (fiktiv)", HLKS = "Planteam HLKS Zürich (fiktiv)", TWP = "Ingenieurbüro Keller (fiktiv)";
  return [
    { id: "p1", nr: "ARC-201", titel: "Grundriss 2. OG, Apartments 2.01–2.07", disziplin: "architektur", geschoss: "2. OG", massstab: "1:50", revisionen: [
      { id: "p1a", index: "A", datum: "2026-09-14", verfasser: ARC, beschreibung: "Ausführungsplan, Erstausgabe", aenderung: null, erfasst_von: "Atelier Brunner",
        freigaben: [f("planung", PL, "Gesamtleitung Planung", "2026-09-16")] },
      { id: "p1b", index: "B", datum: "2026-10-20", verfasser: ARC, beschreibung: "Bäder 2.03 und 2.05 mit bodenebener Dusche statt Wanne (Wunsch Betreiber)", erfasst_von: "Atelier Brunner",
        aenderung: { grund: "bauherr", termin_tage: 0, kosten: [{ bkp: "251", ebkp: "D08", betrag: 7800, text: "Duschrinnen, Gefälle" }, { bkp: "225", ebkp: "G02", betrag: 4200, text: "Abdichtung, Gefälle" }] },
        freigaben: [f("planung", PL, "Gesamtleitung Planung", "2026-10-21"), f("bauherr", "Elias Lang", "Einkaufsleitung", "2026-10-23", "Mehrkosten durch Mieterträge gedeckt")] },
      { id: "p1c", index: "C", datum: "2026-12-04", verfasser: ARC, beschreibung: "Trennwand 2.06/2.07 verschoben, Apartment 2.07 grösser (Vermietungswunsch)", erfasst_von: "Atelier Brunner",
        aenderung: { grund: "bauherr", termin_tage: 3, kosten: [{ bkp: "271", ebkp: "G01", betrag: 9600, text: "Leichtbauwand neu" }, { bkp: "281", ebkp: "G02", betrag: 3400 }, { bkp: "232", ebkp: "D01", betrag: 2100, text: "Elektro umlegen" }] },
        freigaben: [f("planung", PL, "Gesamtleitung Planung", "2026-12-05")] }
    ] },
    { id: "p2", nr: "TWP-110", titel: "Durchbruch Decke über EG für Steigzone", disziplin: "tragwerk", geschoss: "EG", massstab: "1:20", revisionen: [
      { id: "p2a", index: "A", datum: "2026-08-28", verfasser: TWP, beschreibung: "Statik Durchbruch 1.2 × 0.8 m mit Auswechslung", aenderung: null, erfasst_von: "Ingenieurbüro Keller",
        freigaben: [f("planung", PL, "Gesamtleitung Planung", "2026-08-30")] },
      { id: "p2b", index: "B", datum: "2026-11-12", verfasser: TWP, beschreibung: "Bestand: Bewehrung dichter als angenommen, zusätzliche Stahlträger", erfasst_von: "Ingenieurbüro Keller",
        aenderung: { grund: "unvorhergesehen", termin_tage: 5, kosten: [{ bkp: "211", ebkp: "C04", betrag: 18500, text: "Stahlträger, Kernbohrungen" }] },
        freigaben: [f("planung", PL, "Gesamtleitung Planung", "2026-11-13"), f("bauherr", "Eva Kaufmann", "Einkauf", "2026-11-14", "Stufe A, dringend für Baufortschritt")] }
    ] },
    { id: "p3", nr: "HLKS-301", titel: "Lüftung Apartments, Strangschema", disziplin: "hlks", geschoss: "1.–4. OG", massstab: "1:100", revisionen: [
      { id: "p3a", index: "A", datum: "2026-09-30", verfasser: HLKS, beschreibung: "Zentrale Lüftung je Geschoss", aenderung: null, erfasst_von: "Planteam HLKS",
        freigaben: [f("planung", PL, "Gesamtleitung Planung", "2026-10-02")] },
      { id: "p3b", index: "B", datum: "2026-12-08", verfasser: HLKS, beschreibung: "Einzelraumlüfter mit Wärmerückgewinnung statt zentraler Anlage (Platz in Steigzone fehlt)", erfasst_von: "Planteam HLKS",
        aenderung: { grund: "planung", termin_tage: 12, kosten: [{ bkp: "244", ebkp: "D07", betrag: 86000, text: "Einzelraumlüfter, 28 Apartments" }, { bkp: "211", ebkp: "C02", betrag: 14000, text: "Kernbohrungen Fassade" }, { bkp: "232", ebkp: "D01", betrag: 6500 }] },
        freigaben: [] }
    ] },
    { id: "p4", nr: "FAS-401", titel: "Fassadenschnitt Fensteranschluss", disziplin: "fassade", geschoss: "alle", massstab: "1:5", revisionen: [
      { id: "p4a", index: "A", datum: "2026-10-05", verfasser: ARC, beschreibung: "Detail Fensteranschluss Holz-Metall", aenderung: null, erfasst_von: "Atelier Brunner",
        freigaben: [f("planung", PL, "Gesamtleitung Planung", "2026-10-07")] },
      { id: "p4b", index: "B", datum: "2026-11-25", verfasser: ARC, beschreibung: "Fensterbank Aluminium statt Naturstein (Einsparung)", erfasst_von: "Atelier Brunner",
        aenderung: { grund: "optimierung", termin_tage: 0, kosten: [{ bkp: "221", ebkp: "E03", betrag: -11200, text: "Fensterbänke Alu" }] },
        freigaben: [f("planung", PL, "Gesamtleitung Planung", "2026-11-26"), f("bauherr", "Elias Lang", "Einkaufsleitung", "2026-11-28", "Naturstein gehört zum Vermietungskonzept", "zurueckgewiesen")] }
    ] }
  ];
}
