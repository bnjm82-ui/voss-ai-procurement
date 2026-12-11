/**
 * Baustelle: Bautagebuch und Baufortschritt, Mängelmanagement, Vertragsfristen.
 * Rechtsgrundlagen (Schweiz), als Hilfe für die Fristenkontrolle, keine Rechtsberatung:
 *  - SIA 118 Art. 98: Konventionalstrafe bei Terminüberschreitung (Satz und Obergrenze laut Werkvertrag)
 *  - SIA 118 Art. 157–158: Abnahme nach Vollendungsanzeige, gemeinsame Prüfung innert eines Monats
 *  - SIA 118 Art. 169: zuerst Recht auf Nachbesserung innert angemessener Frist
 *  - SIA 118 Art. 172–174: Garantiefrist (Rügefrist) zwei Jahre ab Abnahme, Mängel jederzeit rügbar
 *  - SIA 118 Art. 180: Verjährung der Mängelrechte fünf Jahre ab Abnahme (verdeckte Mängel)
 *  - SIA 118 Art. 181–182: Sicherheit für die Mängelhaftung (meist Solidarbürgschaft), Laufzeit laut Vertrag
 *  - OR Art. 367 Abs. 1bis / 370 Abs. 3 (seit 1.1.2026): Rüge von Mängeln an Bauwerken innert 60 Tagen seit Entdeckung
 * Alle Datumswerte sind Kalendertage im Format JJJJ-MM-TT (ohne Uhrzeit, ohne Zeitzone).
 */
import { garantiefristen } from "./abwicklung.js";

export type Wetter = "sonnig" | "bewoelkt" | "regen" | "schnee" | "frost" | "sturm";
export const WETTER: Wetter[] = ["sonnig", "bewoelkt", "regen", "schnee", "frost", "sturm"];

export interface Werkvertrag {
  bkp: string;
  bezeichnung: string;
  unternehmer: string;
  werkpreis: number;
  /** Arbeitsbeginn laut Terminprogramm */
  beginn: string;
  /** Vereinbarter Fertigstellungstermin (Vertragstermin) */
  ende: string;
  /** Konventionalstrafe laut Werkvertrag (SIA 118 Art. 98): Betrag je Kalendertag, Obergrenze in % des Werkpreises */
  strafeProTag?: number;
  strafeMaxProzent?: number;
  /** Vollendungsanzeige des Unternehmers (SIA 118 Art. 158) */
  vollendungAm?: string;
  /** Abnahme erfolgt (Abnahmeprotokoll) */
  abnahmeAm?: string;
  abnahmeNotiz?: string;
  /** Sicherheit für die Mängelhaftung (Solidarbürgschaft o. ä.) */
  buergschaftBetrag?: number;
  buergschaftBis?: string;
}

export interface Personal { firma: string; bkp?: string; anzahl: number }
export interface FotoRef { id: string; titel: string; bkp?: string }
export interface Vermerk { text: string; verfasser: string; zeit: string }

export interface Tagebucheintrag {
  id: string;
  datum: string;
  wetter: Wetter;
  tmin: number;
  tmax: number;
  personal: Personal[];
  arbeiten: string;
  /** Besondere Vorkommnisse, Anordnungen der Bauleitung, Lieferungen */
  besonderes: string;
  /** Behinderung oder Unterbruch (Grundlage für eine Fristerstreckung nach SIA 118 Art. 96); leer = keine */
  behinderung: string;
  /** Gemeldeter Leistungsstand je BKP in Prozent */
  fortschritt: { bkp: string; prozent: number }[];
  fotos: FotoRef[];
  verfasser: string;
  erstellt_am: string;
  nachtraege: Vermerk[];
}

export type MangelQuelle = "abnahme" | "begehung" | "garantie";
/** gering: Schönheitsfehler; erheblich: Nachbesserung nötig; wesentlich: Abnahme kann zurückgestellt werden (SIA 118 Art. 161) */
export type MangelSchwere = "gering" | "erheblich" | "wesentlich";
export type MangelStatus = "offen" | "behoben" | "erledigt" | "bestritten";
export const MANGEL_STATUS: MangelStatus[] = ["offen", "behoben", "erledigt", "bestritten"];

export interface Mangel {
  id: string;
  nr: number;
  bkp: string;
  titel: string;
  beschreibung: string;
  /** Ort, z. B. "2. OG, Whg 2.04, Bad" */
  ort: string;
  quelle: MangelQuelle;
  schwere: MangelSchwere;
  entdeckt_am: string;
  /** Frist zur Nachbesserung */
  frist: string;
  /** Mängelrüge an den Unternehmer verschickt */
  geruegt_am?: string;
  status: MangelStatus;
  /** Unternehmer meldet behoben */
  behoben_am?: string;
  /** Bauleitung hat die Behebung geprüft und abgenommen */
  erledigt_am?: string;
  fotos: FotoRef[];
  verlauf: Vermerk[];
}

export type TerminArt = "termin" | "frist" | "abnahme" | "sitzung";
export interface Termin { id: string; titel: string; datum: string; art: TerminArt; bkp?: string; erledigt: boolean; notiz: string }

export interface Baustelle {
  /** Stichtag der Auswertung (Demo: fest im Referenzszenario, sonst heute) */
  stichtag: string;
  vertraege: Werkvertrag[];
  tagebuch: Tagebucheintrag[];
  maengel: Mangel[];
  termine: Termin[];
}

/* ---------- Datum ---------- */
const TAG = 86400000;
export const ms = (d: string) => Date.parse(d + "T00:00:00Z");
export const isoDatum = (t: number) => new Date(t).toISOString().slice(0, 10);
export const plusKalendertage = (d: string, n: number) => isoDatum(ms(d) + n * TAG);
export const tageZwischen = (von: string, bis: string) => Math.round((ms(bis) - ms(von)) / TAG);
export function plusJahre(d: string, n: number): string {
  const x = new Date(ms(d)); x.setUTCFullYear(x.getUTCFullYear() + n); return isoDatum(x.getTime());
}
export function plusMonate(d: string, n: number): string {
  const x = new Date(ms(d)), tag = x.getUTCDate();
  x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + n);
  const letzter = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  x.setUTCDate(Math.min(tag, letzter));
  return isoDatum(x.getTime());
}
/** Kalenderwoche nach ISO 8601 */
export function kw(d: string): number {
  const x = new Date(ms(d)), wt = (x.getUTCDay() + 6) % 7;
  x.setUTCDate(x.getUTCDate() - wt + 3);
  const j = new Date(Date.UTC(x.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((x.getTime() - j.getTime()) / TAG - 3 + ((j.getUTCDay() + 6) % 7)) / 7);
}
export const gueltigesDatum = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(ms(d)) && isoDatum(ms(d)) === d;

/* ---------- Baufortschritt ---------- */
export interface FortschrittPaket {
  bkp: string; bezeichnung: string; unternehmer: string; werkpreis: number;
  beginn: string; ende: string;
  /** Plan (linear zwischen Beginn und Vertragstermin) und gemeldeter Stand, je in Prozent */
  soll: number; ist: number; abweichung: number;
  /** Datum der letzten Meldung */
  gemeldet?: string;
  /** Erwarteter Fertigstellungstermin aus dem bisherigen Tempo */
  prognoseEnde: string;
  /** Erwarteter Verzug in Kalendertagen gegenüber dem Vertragstermin (0 = im Plan) */
  verzugTage: number;
  status: "geplant" | "laufend" | "fertig" | "abgenommen";
  ampel: "gruen" | "gelb" | "rot";
}
export interface Baufortschritt {
  stichtag: string;
  /** Gewichtet mit dem Werkpreis */
  soll: number; ist: number; abweichung: number;
  /** Wert der erbrachten Leistung (Werkpreis × Leistungsstand) */
  wertErbracht: number; werkpreisTotal: number;
  pakete: FortschrittPaket[];
  /** Verlauf Soll/Ist je Woche (Freitag) seit Baubeginn, für Diagramme und Berichte */
  verlauf: { datum: string; kw: number; soll: number; ist: number }[];
  /** Tage mit gemeldeter Behinderung (Grundlage für Fristerstreckungen) */
  behinderungsTage: number;
  letzterEintrag?: string;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const klemme = (v: number) => Math.max(0, Math.min(100, v));

export function sollProzent(v: Pick<Werkvertrag, "beginn" | "ende">, datum: string): number {
  const dauer = Math.max(1, tageZwischen(v.beginn, v.ende));
  return klemme((tageZwischen(v.beginn, datum) / dauer) * 100);
}

/** Letzter gemeldeter Leistungsstand bis zum Datum (Tagebuch); abgenommene Werke zählen 100 % */
export function istProzent(v: Werkvertrag, tagebuch: Tagebucheintrag[], datum: string): { prozent: number; gemeldet?: string } {
  if (v.abnahmeAm && v.abnahmeAm <= datum) return { prozent: 100, gemeldet: v.abnahmeAm };
  let best: { prozent: number; gemeldet?: string } = { prozent: 0 };
  for (const e of tagebuch) {
    if (e.datum > datum) continue;
    const f = e.fortschritt.find(x => x.bkp === v.bkp);
    if (f && (!best.gemeldet || e.datum >= best.gemeldet)) best = { prozent: klemme(f.prozent), gemeldet: e.datum };
  }
  return best;
}

export function fortschrittPaket(v: Werkvertrag, tagebuch: Tagebucheintrag[], stichtag: string): FortschrittPaket {
  const soll = sollProzent(v, stichtag), { prozent: ist, gemeldet } = istProzent(v, tagebuch, stichtag);
  let prognoseEnde = v.ende;
  if (ist >= 100) prognoseEnde = v.vollendungAm ?? (gemeldet && gemeldet < v.ende ? gemeldet : v.abnahmeAm && v.abnahmeAm < v.ende ? v.abnahmeAm : gemeldet ?? v.ende);
  else if (stichtag > v.beginn && ist > 0) {
    // Tempo bisher: verstrichene Tage je Prozent; Rest im selben Tempo
    const bis = gemeldet ?? stichtag, tage = Math.max(1, tageZwischen(v.beginn, bis));
    prognoseEnde = plusKalendertage(bis, Math.ceil((tage / ist) * (100 - ist)));
    if (prognoseEnde < v.ende && ist >= soll) prognoseEnde = v.ende;
  } else if (stichtag > v.beginn) prognoseEnde = plusKalendertage(v.ende, tageZwischen(v.beginn, stichtag));
  if (ist < 100 && prognoseEnde < stichtag) prognoseEnde = stichtag;
  // Prognosen sind unscharf: bis 3 Tage gelten als im Plan, solange der Vertragstermin nicht vorbei ist
  let verzugTage = Math.max(0, tageZwischen(v.ende, prognoseEnde));
  if (verzugTage <= 3 && ist < 100 && stichtag <= v.ende) { verzugTage = 0; prognoseEnde = v.ende; }
  const status = v.abnahmeAm && v.abnahmeAm <= stichtag ? "abgenommen" : ist >= 100 || v.vollendungAm ? "fertig" : stichtag < v.beginn && ist === 0 ? "geplant" : "laufend";
  const abweichung = r1(ist - soll);
  const ampel = status === "abgenommen" || status === "fertig" ? "gruen" : verzugTage > 10 || abweichung <= -15 ? "rot" : verzugTage > 0 || abweichung <= -5 ? "gelb" : "gruen";
  return { bkp: v.bkp, bezeichnung: v.bezeichnung, unternehmer: v.unternehmer, werkpreis: v.werkpreis, beginn: v.beginn, ende: v.ende, soll: r1(soll), ist: r1(ist), abweichung, gemeldet, prognoseEnde, verzugTage, status, ampel };
}

export function baufortschritt(b: Pick<Baustelle, "vertraege" | "tagebuch" | "stichtag">): Baufortschritt {
  const pakete = b.vertraege.map(v => fortschrittPaket(v, b.tagebuch, b.stichtag)).sort((x, y) => x.beginn.localeCompare(y.beginn) || x.bkp.localeCompare(y.bkp));
  const total = b.vertraege.reduce((a, v) => a + v.werkpreis, 0) || 1;
  const gew = (f: (v: Werkvertrag) => number) => b.vertraege.reduce((a, v) => a + v.werkpreis * f(v), 0) / total;
  const soll = gew(v => sollProzent(v, b.stichtag)), ist = gew(v => istProzent(v, b.tagebuch, b.stichtag).prozent);
  const verlauf: Baufortschritt["verlauf"] = [];
  if (b.vertraege.length) {
    const start = b.vertraege.map(v => v.beginn).sort()[0]!, ende = b.vertraege.map(v => v.ende).sort().at(-1)!;
    // Freitag der Startwoche bis Freitag nach dem letzten Vertragstermin; Ist nur bis zum Stichtag
    let d = plusKalendertage(start, (5 - new Date(ms(start)).getUTCDay() + 7) % 7);
    for (let i = 0; d <= plusKalendertage(ende, 6) && i < 520; i++, d = plusKalendertage(d, 7)) {
      const bis = d > b.stichtag ? b.stichtag : d;
      verlauf.push({ datum: d, kw: kw(d), soll: r1(gew(v => sollProzent(v, d))), ist: d > plusKalendertage(b.stichtag, 6) ? NaN : r1(gew(v => istProzent(v, b.tagebuch, bis).prozent)) });
    }
  }
  const behinderungsTage = new Set(b.tagebuch.filter(e => e.behinderung.trim() && e.datum <= b.stichtag).map(e => e.datum)).size;
  const letzterEintrag = b.tagebuch.map(e => e.datum).filter(d => d <= b.stichtag).sort().at(-1);
  return {
    stichtag: b.stichtag, soll: r1(soll), ist: r1(ist), abweichung: r1(ist - soll),
    wertErbracht: Math.round(gew(v => istProzent(v, b.tagebuch, b.stichtag).prozent) * total / 100), werkpreisTotal: b.vertraege.reduce((a, v) => a + v.werkpreis, 0),
    pakete, verlauf: verlauf.map(x => (Number.isNaN(x.ist) ? { ...x, ist: null as unknown as number } : x)), behinderungsTage, letzterEintrag
  };
}

/* ---------- Konventionalstrafe und Garantie ---------- */
/** Konventionalstrafe für einen Verzug in Kalendertagen, begrenzt auf die Obergrenze des Vertrags */
export function konventionalstrafe(v: Werkvertrag, tage: number): { betrag: number; max: number; gedeckelt: boolean } {
  if (!v.strafeProTag || tage <= 0) return { betrag: 0, max: v.strafeMaxProzent ? (v.werkpreis * v.strafeMaxProzent) / 100 : Infinity, gedeckelt: false };
  const max = v.strafeMaxProzent ? (v.werkpreis * v.strafeMaxProzent) / 100 : Infinity, roh = v.strafeProTag * tage;
  return { betrag: Math.round(Math.min(roh, max)), max, gedeckelt: roh > max };
}

export interface Garantie {
  bkp: string; unternehmer: string; abnahmeAm: string;
  /** Ende der zweijährigen Garantie-/Rügefrist (SIA 118 Art. 172) */
  ruegefristBis: string;
  /** Ende der Verjährung der Mängelrechte, fünf Jahre (SIA 118 Art. 180) */
  verjaehrungBis: string;
  buergschaftBetrag?: number; buergschaftBis?: string;
  phase: "garantie" | "verjaehrung" | "abgelaufen";
  offeneMaengel: number;
}
export function garantie(v: Werkvertrag, maengel: Mangel[], stichtag: string): Garantie | null {
  if (!v.abnahmeAm) return null;
  // Dieselben Fristen wie in der Projektabwicklung (Garantienachweise)
  const gf = garantiefristen(v.abnahmeAm, new Date(ms(stichtag))), ruegefristBis = gf.ruegefristEnde, verjaehrungBis = gf.verjaehrung;
  return {
    bkp: v.bkp, unternehmer: v.unternehmer, abnahmeAm: v.abnahmeAm, ruegefristBis, verjaehrungBis,
    buergschaftBetrag: v.buergschaftBetrag, buergschaftBis: v.buergschaftBis ?? (v.buergschaftBetrag ? ruegefristBis : undefined),
    phase: stichtag <= ruegefristBis ? "garantie" : stichtag <= verjaehrungBis ? "verjaehrung" : "abgelaufen",
    offeneMaengel: maengel.filter(m => m.bkp === v.bkp && offen(m)).length
  };
}

/* ---------- Mängel ---------- */
export const offen = (m: Mangel) => m.status === "offen" || m.status === "bestritten";
/** Rügefrist nach OR Art. 367 Abs. 1bis (seit 2026): 60 Tage ab Entdeckung, für Mängel nach der Abnahme */
export const ruegeBis = (m: Mangel) => plusKalendertage(m.entdeckt_am, 60);
/** Muss der Mangel noch schriftlich gerügt werden? (nach der Abnahme entdeckt, noch nicht gerügt) */
export const rugePflicht = (m: Mangel, v?: Werkvertrag) => !m.geruegt_am && offen(m) && (m.quelle === "garantie" || (!!v?.abnahmeAm && m.entdeckt_am > v.abnahmeAm));

export interface MaengelUebersicht {
  total: number; offen: number; ueberfaellig: number; behoben: number; erledigt: number; bestritten: number; wesentlich: number;
  jeUnternehmer: { unternehmer: string; bkp: string; offen: number; ueberfaellig: number; total: number }[];
}
export function maengelUebersicht(b: Pick<Baustelle, "maengel" | "vertraege" | "stichtag">): MaengelUebersicht {
  const M = b.maengel, ue = (m: Mangel) => offen(m) && m.frist < b.stichtag;
  const je = new Map<string, MaengelUebersicht["jeUnternehmer"][number]>();
  for (const m of M) {
    const v = b.vertraege.find(x => x.bkp === m.bkp), k = m.bkp;
    const z = je.get(k) ?? { unternehmer: v?.unternehmer ?? "–", bkp: m.bkp, offen: 0, ueberfaellig: 0, total: 0 };
    z.total++; if (offen(m)) z.offen++; if (ue(m)) z.ueberfaellig++;
    je.set(k, z);
  }
  return {
    total: M.length, offen: M.filter(offen).length, ueberfaellig: M.filter(ue).length,
    behoben: M.filter(m => m.status === "behoben").length, erledigt: M.filter(m => m.status === "erledigt").length,
    bestritten: M.filter(m => m.status === "bestritten").length, wesentlich: M.filter(m => offen(m) && m.schwere === "wesentlich").length,
    jeUnternehmer: [...je.values()].sort((a, c) => c.ueberfaellig - a.ueberfaellig || c.offen - a.offen || a.bkp.localeCompare(c.bkp))
  };
}

/* ---------- Fristen und Warnungen ---------- */
export type FristArt = "fertigstellung" | "konventionalstrafe" | "abnahme" | "mangel" | "ruege" | "garantie" | "buergschaft" | "verjaehrung" | "termin";
export type FristStufe = "ueberfaellig" | "dringend" | "bald" | "spaeter";
export interface Frist {
  /** Stabiler Schlüssel (für Erinnerungen ohne Doppelmeldung) */
  id: string;
  art: FristArt;
  datum: string;
  /** Kalendertage bis zur Frist (negativ = überfällig) */
  tage: number;
  stufe: FristStufe;
  bkp?: string;
  unternehmer?: string;
  /** Kurztext auf Deutsch mit Platzhaltern (wird in der Oberfläche übersetzt) */
  titel: string;
  hinweis: string;
  werte: Record<string, string | number>;
  /** Grundlage, z. B. "SIA 118 Art. 98" */
  grundlage?: string;
  /** Betroffener Betrag (Konventionalstrafe, Bürgschaft) */
  betrag?: number;
  /** Verweis auf Mangel oder Termin */
  ref?: string;
}

export const stufeFuer = (tage: number, vorlauf = 30): FristStufe => (tage < 0 ? "ueberfaellig" : tage <= 7 ? "dringend" : tage <= vorlauf ? "bald" : "spaeter");

/** Alle Fristen der Baustelle, sortiert nach Dringlichkeit. Erledigtes erscheint nicht. */
export function fristen(b: Baustelle): Frist[] {
  const S = b.stichtag, out: Frist[] = [];
  const neu = (f: Omit<Frist, "tage" | "stufe">, vorlauf = 30) => { const tage = tageZwischen(S, f.datum); out.push({ ...f, tage, stufe: stufeFuer(tage, vorlauf) }); };
  for (const v of b.vertraege) {
    const p = fortschrittPaket(v, b.tagebuch, S), w = { bkp: v.bkp, n: v.bezeichnung, u: v.unternehmer };
    if (!v.abnahmeAm && !v.vollendungAm && p.ist < 100) {
      if (S > v.ende) {
        const tage = tageZwischen(v.ende, S), k = konventionalstrafe(v, tage);
        neu({ id: `ende-${v.bkp}`, art: "konventionalstrafe", datum: v.ende, bkp: v.bkp, unternehmer: v.unternehmer, titel: "Vertragstermin überschritten", grundlage: "SIA 118 Art. 98",
          hinweis: v.strafeProTag ? "Verzug {t} Tage. Konventionalstrafe aufgelaufen {b} (CHF {s} je Tag). Vorbehalt bei der Abnahme anbringen, sonst verfällt der Anspruch." : "Verzug {t} Tage. Im Werkvertrag ist keine Konventionalstrafe vereinbart: Verzugsschaden belegen.",
          werte: { ...w, t: tage, b: k.betrag, s: v.strafeProTag ?? 0 }, betrag: k.betrag });
      } else if (p.verzugTage > 0) {
        const k = konventionalstrafe(v, p.verzugTage);
        neu({ id: `ende-${v.bkp}`, art: "konventionalstrafe", datum: v.ende, bkp: v.bkp, unternehmer: v.unternehmer, titel: "Vertragstermin gefährdet", grundlage: "SIA 118 Art. 98",
          hinweis: v.strafeProTag ? "Stand {i} % statt {s0} %. Prognose {t} Tage Verzug, Konventionalstrafe rund {b}. Unternehmer schriftlich abmahnen und Massnahmen verlangen." : "Stand {i} % statt {s0} %. Prognose {t} Tage Verzug. Unternehmer schriftlich abmahnen und Massnahmen verlangen.",
          werte: { ...w, i: Math.round(p.ist), s0: Math.round(p.soll), t: p.verzugTage, b: k.betrag }, betrag: k.betrag }, 45);
      } else neu({ id: `ende-${v.bkp}`, art: "fertigstellung", datum: v.ende, bkp: v.bkp, unternehmer: v.unternehmer, titel: "Fertigstellung laut Werkvertrag",
        hinweis: v.strafeProTag ? "Stand {i} %, im Plan. Bei Überschreitung Konventionalstrafe CHF {s} je Tag." : "Stand {i} %, im Plan.", werte: { ...w, i: Math.round(p.ist), s: v.strafeProTag ?? 0 }, grundlage: v.strafeProTag ? "SIA 118 Art. 98" : undefined }, 14);
    }
    if (!v.abnahmeAm && (v.vollendungAm || p.ist >= 100)) {
      const ab = v.vollendungAm ?? p.gemeldet ?? S;
      neu({ id: `abnahme-${v.bkp}`, art: "abnahme", datum: plusMonate(ab, 1), bkp: v.bkp, unternehmer: v.unternehmer, titel: "Gemeinsame Prüfung und Abnahme", grundlage: "SIA 118 Art. 158",
        hinweis: "Vollendung angezeigt am {v}. Prüfung innert eines Monats ansetzen; ohne Prüfung gilt das Werk als abgenommen (Art. 164). Mängel und Vorbehalte (z. B. Konventionalstrafe) ins Protokoll.",
        werte: { ...w, v: ab } });
    }
    if (!v.abnahmeAm && v.vollendungAm && v.vollendungAm > v.ende && v.strafeProTag) {
      const tage = tageZwischen(v.ende, v.vollendungAm), k = konventionalstrafe(v, tage);
      neu({ id: `vorbehalt-${v.bkp}`, art: "konventionalstrafe", datum: plusMonate(v.vollendungAm, 1), bkp: v.bkp, unternehmer: v.unternehmer, titel: "Konventionalstrafe bei der Abnahme vorbehalten", grundlage: "OR Art. 160 Abs. 2, SIA 118 Art. 98",
        hinweis: "Vollendet {t} Tage nach dem Vertragstermin. Konventionalstrafe {b} im Abnahmeprotokoll ausdrücklich vorbehalten, sonst entfällt sie.", werte: { ...w, t: tage, b: k.betrag }, betrag: k.betrag });
    }
    const g = garantie(v, b.maengel, S);
    if (g) {
      if (g.phase === "garantie") neu({ id: `garantie-${v.bkp}`, art: "garantie", datum: g.ruegefristBis, bkp: v.bkp, unternehmer: v.unternehmer, titel: "Ende der Garantiefrist (2 Jahre)", grundlage: "SIA 118 Art. 172",
        hinweis: "Abnahme am {a}. Vor Ablauf Garantieabnahme durchführen und alle Mängel rügen; danach nur noch verdeckte Mängel innert 60 Tagen ab Entdeckung.", werte: { ...w, a: g.abnahmeAm } }, 90);
      if (g.buergschaftBis && S <= g.buergschaftBis) neu({ id: `buergschaft-${v.bkp}`, art: "buergschaft", datum: g.buergschaftBis, bkp: v.bkp, unternehmer: v.unternehmer, titel: "Solidarbürgschaft läuft ab", grundlage: "SIA 118 Art. 181",
        hinweis: g.offeneMaengel ? "Noch {m} offene Mängel. Bürgschaft vor Ablauf in Anspruch nehmen oder Verlängerung verlangen." : "Keine offenen Mängel. Rückgabe der Bürgschaft nach Ablauf.", werte: { ...w, m: g.offeneMaengel, b: g.buergschaftBetrag ?? 0 }, betrag: g.buergschaftBetrag }, 60);
      if (g.phase !== "abgelaufen") neu({ id: `verjaehrung-${v.bkp}`, art: "verjaehrung", datum: g.verjaehrungBis, bkp: v.bkp, unternehmer: v.unternehmer, titel: "Verjährung der Mängelrechte (5 Jahre)", grundlage: "SIA 118 Art. 180", hinweis: "Abnahme am {a}.", werte: { ...w, a: g.abnahmeAm } }, 180);
    }
  }
  for (const m of b.maengel) {
    if (!offen(m)) continue;
    const v = b.vertraege.find(x => x.bkp === m.bkp), w = { bkp: m.bkp, nr: m.nr, t: m.titel, u: v?.unternehmer ?? "" };
    if (rugePflicht(m, v)) neu({ id: `ruege-${m.id}`, art: "ruege", datum: ruegeBis(m), bkp: m.bkp, unternehmer: v?.unternehmer, ref: m.id, titel: "Mängelrüge verschicken", grundlage: "OR Art. 367 Abs. 1bis",
      hinweis: "Mangel {nr} entdeckt am {e}. Schriftlich rügen, Frist 60 Tage ab Entdeckung.", werte: { ...w, e: m.entdeckt_am } }, 21);
    if (m.status === "offen") neu({ id: `mangel-${m.id}`, art: "mangel", datum: m.frist, bkp: m.bkp, unternehmer: v?.unternehmer, ref: m.id, titel: "Mängelbehebung", grundlage: "SIA 118 Art. 169",
      hinweis: m.schwere === "wesentlich" ? "Mangel {nr} (wesentlich): {t}. Nach unbenutztem Fristablauf Ersatzvornahme, Minderung oder Rücktritt prüfen." : "Mangel {nr}: {t}. Nach unbenutztem Fristablauf Nachfrist setzen oder Ersatzvornahme androhen.", werte: w }, 14);
  }
  for (const t of b.termine) {
    if (t.erledigt) continue;
    neu({ id: `termin-${t.id}`, art: "termin", datum: t.datum, bkp: t.bkp, ref: t.id, titel: t.titel, hinweis: t.notiz, werte: { bkp: t.bkp ?? "" } }, 14);
  }
  const rang: Record<FristStufe, number> = { ueberfaellig: 0, dringend: 1, bald: 2, spaeter: 3 };
  return out.sort((a, c) => rang[a.stufe] - rang[c.stufe] || a.datum.localeCompare(c.datum) || a.id.localeCompare(c.id));
}

/** Kurzlage für Übersicht, Handy und Berichte */
export function baustellenLage(b: Baustelle) {
  const f = baufortschritt(b), F = fristen(b), M = maengelUebersicht(b);
  const strafen = F.filter(x => x.art === "konventionalstrafe").reduce((a, x) => a + (x.betrag ?? 0), 0);
  return {
    fortschritt: f, maengel: M, fristen: F,
    warnungen: F.filter(x => x.stufe === "ueberfaellig" || x.stufe === "dringend"),
    konventionalstrafen: strafen,
    garantien: b.vertraege.map(v => garantie(v, b.maengel, b.stichtag)).filter((g): g is Garantie => !!g)
  };
}

/* ---------- Eingaben prüfen (Server und Offline-Demo) ---------- */
export function pruefeTagebuch(e: Pick<Tagebucheintrag, "datum" | "tmin" | "tmax" | "fortschritt" | "personal" | "arbeiten">, stichtag?: string): string[] {
  const f: string[] = [];
  if (!gueltigesDatum(e.datum)) f.push("Datum ungültig");
  else if (stichtag && e.datum > stichtag) f.push("Datum liegt in der Zukunft");
  if (e.tmin > e.tmax) f.push("Tiefsttemperatur über Höchsttemperatur");
  if (!e.arbeiten.trim()) f.push("Ausgeführte Arbeiten fehlen");
  for (const x of e.fortschritt) if (!(x.prozent >= 0 && x.prozent <= 100)) f.push("Leistungsstand muss zwischen 0 und 100 % liegen");
  for (const p of e.personal) if (!(p.anzahl >= 0 && Number.isInteger(p.anzahl))) f.push("Personalbestand ungültig");
  return [...new Set(f)];
}
