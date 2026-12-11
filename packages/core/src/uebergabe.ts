/**
 * Schlussabrechnung und Übergabe an den Eigentümer: Schlussabrechnung je BKP-Paket, Garantien und Fristen
 * (SIA 118, sofern Vertragsbestandteil), Wartungsplan, Übergabeunterlagen und Bereitschaft zur Übergabe.
 * Fristen sind Standardwerte und gelten nur, wenn der Werkvertrag nichts anderes regelt.
 */
import { rnd, seedFuer } from "./compare.js";
import type { Paket } from "./types.js";

export type AbrechnungStatus = "offen" | "eingereicht" | "geprueft" | "freigegeben";
export const ABRECHNUNG_STATUS: AbrechnungStatus[] = ["offen", "eingereicht", "geprueft", "freigegeben"];

export interface AbrechnungEintrag {
  /** Nachträge (genehmigte Mehrkosten) CHF netto */
  nachtraege: number;
  /** Abzüge (Skonto, Rabatte, Minderungen) CHF netto */
  abzuege: number;
  /** bereits bezahlte Akontozahlungen CHF netto */
  akonto: number;
  /** Sicherheit für Mängelrechte in % der Schlussabrechnung (Solidarbürgschaft, SIA 118 Art. 181) */
  garantie_pct: number;
  status: AbrechnungStatus;
  /** Datum der Abnahme (YYYY-MM-DD), leer = noch nicht abgenommen */
  abnahme: string;
  /** vom Server gesetzt, wenn die Schlussabrechnung freigegeben wurde */
  freigabe?: { von: string; am: string };
}

export type UnterlagenStatus = "fehlt" | "vorhanden" | "entfaellt";
export interface UnterlagenEintrag { status: UnterlagenStatus; dokument?: string; notiz?: string; }

export interface UebergabeDaten {
  abrechnung: Record<string, AbrechnungEintrag>;
  unterlagen: Record<string, UnterlagenEintrag>;
  eigentuemer: { name: string; kontakt: string };
  /** vom Server gesetzt bei der Übergabe */
  uebergeben?: { am: string; von: string; empfaenger: string; bemerkung: string };
}

export const leererEintrag = (): AbrechnungEintrag => ({ nachtraege: 0, abzuege: 0, akonto: 0, garantie_pct: 10, status: "offen", abnahme: "" });
export const leereUebergabe = (): UebergabeDaten => ({ abrechnung: {}, unterlagen: {}, eigentuemer: { name: "", kontakt: "" } });

/* ---------- Schlussabrechnung ---------- */

export interface AbrechnungZeile extends AbrechnungEintrag {
  k: string; n: string; art: Paket["a"];
  budget: number; werkvertrag: number; schluss: number; rest: number;
  /** Abweichung Schlussabrechnung zum Budget in % */
  abw_pct: number;
}

export function schlussabrechnung(P: Paket[], d: UebergabeDaten) {
  const zeilen: AbrechnungZeile[] = P.map(p => {
    const e = { ...leererEintrag(), ...d.abrechnung[p.k] };
    const werkvertrag = p.o || p.b, schluss = werkvertrag + e.nachtraege - e.abzuege;
    return { ...e, k: p.k, n: p.n, art: p.a, budget: p.b, werkvertrag, schluss, rest: schluss - e.akonto, abw_pct: p.b ? (schluss / p.b - 1) * 100 : 0 };
  });
  const s = (f: (z: AbrechnungZeile) => number) => zeilen.reduce((a, z) => a + f(z), 0);
  const total = { budget: s(z => z.budget), werkvertrag: s(z => z.werkvertrag), nachtraege: s(z => z.nachtraege), abzuege: s(z => z.abzuege), schluss: s(z => z.schluss), akonto: s(z => z.akonto), rest: s(z => z.rest) };
  const status = Object.fromEntries(ABRECHNUNG_STATUS.map(st => [st, zeilen.filter(z => z.status === st).length])) as Record<AbrechnungStatus, number>;
  return { zeilen, total, status, abw_pct: total.budget ? (total.schluss / total.budget - 1) * 100 : 0 };
}

/* ---------- Datum ---------- */

export const isoDatum = (d: Date) => d.toISOString().slice(0, 10);
export function plusDatum(iso: string, { tage = 0, monate = 0, jahre = 0 }: { tage?: number; monate?: number; jahre?: number }): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCFullYear(d.getUTCFullYear() + jahre, d.getUTCMonth() + monate, d.getUTCDate() + tage);
  return isoDatum(d);
}
export const tageZwischen = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);

/** Montag der Kalenderwoche aus „KW 9 / 2027“ (ISO 8601); null, wenn nicht lesbar */
export function startDatum(s: string): string | null {
  const m = /KW\s*(\d{1,2})\D+(\d{4})/i.exec(s ?? "");
  if (!m) return null;
  const kw = Number(m[1]), jahr = Number(m[2]);
  const j4 = new Date(Date.UTC(jahr, 0, 4)), tag = (j4.getUTCDay() + 6) % 7;
  return plusDatum(isoDatum(j4), { tage: -tag + (kw - 1) * 7 });
}

/* ---------- Garantien und Fristen ---------- */

export type FristStatus = "offen" | "laeuft" | "bald" | "abgelaufen";
export interface Garantie {
  k: string; n: string; art: Paket["a"];
  abnahme: string | null;
  /** Ende der Garantiefrist (Rügefrist, SIA 118 Art. 172: 2 Jahre ab Abnahme); bei Lieferungen Gewährleistung 2 Jahre */
  ruegefrist_bis: string | null;
  /** Verjährung der Mängelrechte (SIA 118 Art. 180: 5 Jahre ab Abnahme); bei Lieferungen nicht anwendbar */
  verjaehrung_bis: string | null;
  /** Sicherheit (Solidarbürgschaft) CHF, bis Ende der Rügefrist */
  sicherheit: number;
  tage: number | null;
  status: FristStatus;
}

export function garantien(P: Paket[], d: UebergabeDaten, heute: string, baldTage = 90): Garantie[] {
  const A = schlussabrechnung(P, d).zeilen;
  return A.map(z => {
    const abn = z.abnahme || null, werk = z.art !== "L";
    const ruege = abn ? plusDatum(abn, { jahre: 2 }) : null;
    const verj = abn && werk ? plusDatum(abn, { jahre: 5 }) : null;
    const tage = ruege ? tageZwischen(heute, ruege) : null;
    const status: FristStatus = tage == null ? "offen" : tage < 0 ? "abgelaufen" : tage <= baldTage ? "bald" : "laeuft";
    return { k: z.k, n: z.n, art: z.art, abnahme: abn, ruegefrist_bis: ruege, verjaehrung_bis: verj, sicherheit: werk ? Math.round(z.schluss * z.garantie_pct / 100) : 0, tage, status };
  });
}

/* ---------- Wartung ---------- */

export interface Wartungsaufgabe { text: string; monate: number; wer: string; }
/** Wartungsaufgaben je BKP (Richtwerte der Hersteller und Normen; im Wartungsvertrag festlegen) */
export const WARTUNG: Record<string, Wartungsaufgabe[]> = {
  "221": [{ text: "Fenster: Beschläge schmieren, Dichtungen prüfen", monate: 12, wer: "Hauswartung" }],
  "222": [{ text: "Spenglerarbeiten: Anschlüsse und Abläufe kontrollieren", monate: 12, wer: "Spengler" }],
  "224": [{ text: "Flachdach: Sichtkontrolle, Dachabläufe reinigen", monate: 6, wer: "Dachdecker" }],
  "228": [{ text: "Lamellenstoren: Funktionskontrolle und Service", monate: 24, wer: "Storenbauer" }],
  "232": [{ text: "Elektroinstallation: periodische Kontrolle mit Sicherheitsnachweis (NIV, Wohnbauten)", monate: 240, wer: "Elektro-Kontrolle" },
    { text: "Fehlerstrom-Schutzschalter testen", monate: 6, wer: "Hauswartung" }],
  "236": [{ text: "Zutrittssystem: Software-Updates und Funktionstest", monate: 12, wer: "Lieferant Zutritt" }],
  "242": [{ text: "Heizung: Service Wärmeerzeugung, Einregulierung prüfen", monate: 12, wer: "Heizungsinstallateur" }],
  "244": [{ text: "Lüftung: Filterwechsel", monate: 6, wer: "Lüftungsservice" },
    { text: "Lüftung: Hygienekontrolle nach SWKI VA104", monate: 24, wer: "Lüftungsservice" }],
  "251": [{ text: "Sanitärapparate: Entkalken, Dichtungen prüfen", monate: 12, wer: "Hauswartung" }],
  "254": [{ text: "Trinkwasser: Spülung und Legionellen-Kontrolle", monate: 12, wer: "Sanitärinstallateur" }],
  "258": [{ text: "Küchen: Geräte und Abluft-Filter kontrollieren", monate: 12, wer: "Hauswartung" }],
  "261": [{ text: "Aufzug: Wartung gemäss Wartungsvertrag", monate: 6, wer: "Aufzugsfirma" },
    { text: "Aufzug: periodische Inspektion durch unabhängige Stelle", monate: 24, wer: "Inspektionsstelle" }],
  "272": [{ text: "Metallbau: Geländer und Befestigungen kontrollieren", monate: 24, wer: "Hauswartung" }],
  "275": [{ text: "Schliessanlage: Schlüsselverwaltung abgleichen", monate: 12, wer: "Verwaltung" }],
  "281": [{ text: "Bodenbeläge: Grundreinigung und Pflege", monate: 12, wer: "Reinigung" }],
  "285": [{ text: "Malerarbeiten: Zustand Nasszonen kontrollieren", monate: 36, wer: "Hauswartung" }]
};

export interface WartungsEintrag { k: string; n: string; text: string; wer: string; monate: number; erste: string; naechste: string[]; }

/** Wartungsplan ab Abnahme (ohne Abnahme ab Übergabe bzw. heute), mit den Terminen der nächsten Jahre */
export function wartungsplan(P: Paket[], d: UebergabeDaten, heute: string, jahre = 5): WartungsEintrag[] {
  const ende = plusDatum(heute, { jahre });
  const out: WartungsEintrag[] = [];
  for (const p of P) for (const w of WARTUNG[p.k] ?? []) {
    const basis = d.abrechnung[p.k]?.abnahme || d.uebergeben?.am?.slice(0, 10) || heute;
    const erste = plusDatum(basis, { monate: w.monate });
    const naechste: string[] = [];
    for (let i = 1, t = erste; t <= ende && i < 100; i++, t = plusDatum(basis, { monate: w.monate * i })) if (t >= heute) naechste.push(t);
    out.push({ k: p.k, n: p.n, text: w.text, wer: w.wer, monate: w.monate, erste, naechste });
  }
  return out.sort((a, b) => (a.naechste[0] ?? "9999").localeCompare(b.naechste[0] ?? "9999"));
}

const icsText = (s: string) => s.replace(/[\\;,]/g, m => "\\" + m).replace(/\n/g, "\\n");
/** Kalenderdatei (iCalendar) mit wiederkehrenden Wartungsterminen für Eigentümer und Verwaltung */
export function wartungIcs(plan: WartungsEintrag[], projekt: string, stempel = new Date()): string {
  const ts = stempel.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const ev = plan.map((w, i) => [
    "BEGIN:VEVENT", `UID:voss-wartung-${i}-${w.k}@voss.ai`, `DTSTAMP:${ts}`, `DTSTART;VALUE=DATE:${w.erste.replace(/-/g, "")}`,
    `RRULE:FREQ=MONTHLY;INTERVAL=${w.monate};COUNT=${Math.max(1, Math.ceil(240 / w.monate))}`,
    `SUMMARY:${icsText(w.text)}`, `DESCRIPTION:${icsText(`${projekt} · BKP ${w.k} ${w.n} · ${w.wer}`)}`, "END:VEVENT"
  ].join("\r\n"));
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Voss AI//Wartungsplan//DE", "CALSCALE:GREGORIAN", ...ev, "END:VCALENDAR", ""].join("\r\n");
}

/* ---------- Übergabeunterlagen ---------- */

export interface Unterlage { key: string; k: string | null; text: string; }

const PROJEKT_UNTERLAGEN: [string, string][] = [
  ["abnahmeprotokolle", "Abnahmeprotokolle aller Arbeitsgattungen"],
  ["maengel", "Mängelliste aus der Abnahme erledigt"],
  ["revisionsplaene", "Revisionspläne Architektur (Ausführungsstand)"],
  ["brandschutz", "Brandschutz: Übereinstimmungserklärung QS-Verantwortliche"],
  ["bauabnahme", "Bauabnahme durch die Baubehörde"],
  ["energienachweis", "Energienachweis und Zertifikate (Minergie, GEAK)"],
  ["schliessplan", "Schliessplan und Schlüsselquittung"],
  ["versicherung", "Gebäudeversicherung: Schätzung nach Umbau"],
  ["schlussabrechnung", "Schlussabrechnung Bauherrschaft unterzeichnet"]
];

const PAKET_UNTERLAGEN: Record<string, [string, string][]> = {
  "221": [["leistung", "Leistungserklärung Fenster (U-Wert, Schallschutz)"]],
  "224": [["dichtheit", "Dichtigkeitsprüfung Flachdach"]],
  "232": [["sina", "Sicherheitsnachweis (SiNa) mit Mess- und Prüfprotokoll"]],
  "242": [["inbetrieb", "Inbetriebsetzungs- und Einregulierprotokoll"]],
  "244": [["inbetrieb", "Inbetriebsetzungsprotokoll Lüftung mit Messwerten"]],
  "254": [["spuelung", "Spül- und Druckprobenprotokoll Trinkwasser"]],
  "261": [["konformitaet", "Konformitätserklärung und Abnahme Aufzug"], ["wartungsvertrag", "Wartungsvertrag Aufzug"]],
  "275": [["schliessplan", "Schliessplan und Sicherungskarte"]]
};

/** Alle Unterlagen für das Übergabedossier: Projekt, je Werk- und Lieferpaket Garantie und Anleitungen, Spezialnachweise */
export function unterlagenListe(P: Paket[]): Unterlage[] {
  const L: Unterlage[] = PROJEKT_UNTERLAGEN.map(([id, text]) => ({ key: `projekt:${id}`, k: null, text }));
  for (const p of P) {
    if (p.a !== "L") L.push({ key: `${p.k}:garantieschein`, k: p.k, text: "Garantieschein (Solidarbürgschaft)" });
    L.push({ key: `${p.k}:revision`, k: p.k, text: p.a === "L" ? "Lieferschein, Garantiekarten, Bedienungsanleitungen" : "Revisionsunterlagen, Produktdatenblätter" });
    if (WARTUNG[p.k]) L.push({ key: `${p.k}:wartung`, k: p.k, text: "Wartungs- und Pflegeanleitung" });
    for (const [id, text] of PAKET_UNTERLAGEN[p.k] ?? []) L.push({ key: `${p.k}:${id}`, k: p.k, text });
  }
  return L;
}

export function uebergabeStand(P: Paket[], d: UebergabeDaten) {
  const L = unterlagenListe(P);
  const erledigt = L.filter(u => ["vorhanden", "entfaellt"].includes(d.unterlagen[u.key]?.status ?? "fehlt"));
  const fehlend = L.filter(u => !erledigt.includes(u));
  const A = schlussabrechnung(P, d);
  const freigegeben = A.status.freigegeben, ohneAbnahme = A.zeilen.filter(z => !z.abnahme).length;
  return {
    unterlagen: { erledigt: erledigt.length, gesamt: L.length }, fehlend,
    abrechnung: { freigegeben, gesamt: A.zeilen.length }, ohneAbnahme,
    bereit: fehlend.length === 0 && freigegeben === A.zeilen.length && ohneAbnahme === 0,
    anteil: (erledigt.length + freigegeben) / Math.max(1, L.length + A.zeilen.length)
  };
}

/* ---------- Demo ---------- */

/** Demo-Stand kurz vor der Übergabe: frühe Pakete abgerechnet und dokumentiert, späte noch in Prüfung */
export function demoUebergabe(P: Paket[], start: string | null): UebergabeDaten {
  const d = leereUebergabe();
  const s0 = start ?? "2027-03-01";
  d.eigentuemer = { name: "Muster Immobilien AG (fiktiv)", kontakt: "Portfolio-Management" };
  for (const p of P) {
    const r = rnd(seedFuer(p.k) + 4711), wv = p.o || p.b, werk = p.a !== "L";
    const fruh = p.mk <= 27;
    const x = r(), status: AbrechnungStatus = fruh ? (x < 0.65 ? "freigegeben" : "geprueft") : x < 0.3 ? "geprueft" : x < 0.7 ? "eingereicht" : "offen";
    const schluss0 = wv * (1 + (werk ? r() * 0.07 : r() * 0.015));
    d.abrechnung[p.k] = {
      nachtraege: Math.round((schluss0 - wv) / 100) * 100,
      abzuege: Math.round((wv * (r() < 0.5 ? 0.02 : 0)) / 10) * 10,
      akonto: Math.round((wv * (0.82 + r() * 0.1)) / 100) * 100,
      garantie_pct: werk ? 10 : 0,
      status,
      abnahme: p.mk <= 34 ? plusDatum(s0, { tage: (p.mk + 3) * 7 }) : "",
      ...(status === "freigegeben" ? { freigabe: { von: "Elias Lang (Einkaufsleitung)", am: plusDatum(s0, { tage: (p.mk + 8) * 7 }) + "T10:00:00Z" } } : {})
    };
  }
  for (const u of unterlagenListe(P)) {
    const p = u.k ? P.find(x => x.k === u.k) : null, r = rnd(seedFuer(u.key) + 99)();
    const status: UnterlagenStatus = p ? (p.mk <= 27 ? (r < 0.88 ? "vorhanden" : "fehlt") : r < 0.35 ? "vorhanden" : "fehlt") : r < 0.5 ? "vorhanden" : "fehlt";
    d.unterlagen[u.key] = { status };
  }
  return d;
}

/* ---------- Export ---------- */

/** CSV-Zelle: Trenner und Anführungszeichen maskieren, Formeln entschärfen (CSV-Injection in Excel) */
const csvFeld = (v: unknown) => {
  let s = v == null ? "" : typeof v === "number" ? String(Math.round(v * 100) / 100) : String(v);
  if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** CSV mit Semikolon (Excel Schweiz) und BOM, damit Umlaute korrekt erscheinen */
export const alsCsv = (kopf: string[], zeilen: unknown[][]) => "﻿" + [kopf, ...zeilen].map(z => z.map(csvFeld).join(";")).join("\r\n") + "\r\n";
