/**
 * Projektabwicklung nach der Vergabe: Nachtragsprüfung, Rechnungsprüfung, Versicherungs- und Garantienachweise.
 *
 * Grundlage SIA 118 (Ausgabe 2013), Vorgaben jeweils vertraglich anpassbar:
 * - Nachtragspreise auf Basis der Vertragspreise (Art. 86 ff.); Pauschal- und Globalpreise decken Mehrmengen nicht (Art. 41 f.).
 * - Rückbehalt auf Abschlagszahlungen (Art. 149 f.): Vorgabe 10 %, bei Werkpreis ab CHF 500'000 5 %, höchstens CHF 2 Mio.
 *   Fällig mit Abnahme, geprüfter Schlussabrechnung und geleisteter Sicherheit für die Mängelhaftung (Art. 151).
 * - Sicherheit für die Mängelhaftung (Art. 181 f., Solidarbürgschaft oder Garantieschein): Vorgabe wie Rückbehalt, Dauer bis Ende Rügefrist.
 * - Rügefrist 2 Jahre ab Abnahme (Art. 172 f.), Verjährung 5 Jahre ab Abnahme (Art. 180).
 * Alles hier ist Prüfhilfe für Fachleute, keine Rechtsberatung.
 */

export type AmpelA = "gruen" | "gelb" | "rot";
export type Befund = { art: "ok" | "info" | "warn" | "bad"; text: string; p?: Record<string, string | number> };

export interface VertragsPosition { nr: string; t: string; u: string; ep: number; }
export interface Vertrag {
  bkp: string;
  bezeichnung: string;
  unternehmer: { id: string; name: string; ort: string };
  /** Werkpreis netto CHF */
  summe: number;
  /** W = Werkvertrag, LW = Lieferung mit Montage, L = Lieferung */
  art: "W" | "LW" | "L";
  preisart: "Einheitspreis" | "Pauschal";
  positionen: VertragsPosition[];
  unterzeichnet: string | null;
  /** Abnahme (JJJJ-MM-TT) */
  abnahme: string | null;
  rueckbehaltSatz?: number;
  sicherheitSatz?: number;
}

/* ---------- SIA 118: Sätze und Fristen ---------- */

export const RUECKBEHALT_MAX = 2_000_000;
/** Vorgabe-Satz für Rückbehalt und Sicherheit: 10 %, ab Werkpreis CHF 500'000 5 % */
export const vorgabeSatz = (summe: number) => (summe >= 500_000 ? 0.05 : 0.1);
export const rueckbehaltSatz = (v: Pick<Vertrag, "summe" | "rueckbehaltSatz">) => v.rueckbehaltSatz ?? vorgabeSatz(v.summe);
export const sicherheitSatz = (v: Pick<Vertrag, "summe" | "sicherheitSatz">) => v.sicherheitSatz ?? vorgabeSatz(v.summe);
/** Verlangte Sicherheit für die Mängelhaftung in CHF */
export const sicherheitBetrag = (v: Pick<Vertrag, "summe" | "sicherheitSatz">, wert = v.summe) => Math.min(RUECKBEHALT_MAX, Math.round(wert * sicherheitSatz(v)));

export const RUEGEFRIST_JAHRE = 2;
export const VERJAEHRUNG_JAHRE = 5;
const plusJahre = (iso: string, j: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCFullYear(d.getUTCFullYear() + j); return d.toISOString().slice(0, 10); };
export const tageBis = (iso: string, heute: Date) => Math.ceil((new Date(iso + "T23:59:59Z").getTime() - heute.getTime()) / 864e5);
export const isoTag = (d: Date) => d.toISOString().slice(0, 10);
export const plusTage = (heute: Date, t: number) => isoTag(new Date(heute.getTime() + t * 864e5));

export interface Garantiefristen { abnahme: string; ruegefristEnde: string; verjaehrung: string; phase: "ruegefrist" | "verjaehrung" | "abgelaufen"; tageRuege: number; tageVerj: number; ampel: AmpelA; }
/** Fristen ab Abnahme; Gelb 90 Tage vor Ende der Rügefrist (Garantieabnahme planen) */
export function garantiefristen(abnahme: string, heute: Date): Garantiefristen {
  const ruegefristEnde = plusJahre(abnahme, RUEGEFRIST_JAHRE), verjaehrung = plusJahre(abnahme, VERJAEHRUNG_JAHRE);
  const tageRuege = tageBis(ruegefristEnde, heute), tageVerj = tageBis(verjaehrung, heute);
  const phase = tageRuege >= 0 ? "ruegefrist" : tageVerj >= 0 ? "verjaehrung" : "abgelaufen";
  const ampel: AmpelA = phase === "ruegefrist" ? (tageRuege <= 90 ? "gelb" : "gruen") : phase === "verjaehrung" ? (tageVerj <= 180 ? "gelb" : "gruen") : "rot";
  return { abnahme, ruegefristEnde, verjaehrung, phase, tageRuege, tageVerj, ampel };
}

/* ---------- Freigabestufen (wie Vergaben) ---------- */

/** 0 = A (Einkauf/Projektleitung), 1 = B (Einkaufsleitung), 2 = C (Geschäftsleitung) */
export const stufeFuerBetrag = (betrag: number, s: { A: number; B: number }): 0 | 1 | 2 => (betrag <= s.A ? 0 : betrag <= s.B ? 1 : 2);

/* ---------- Nachträge ---------- */

export type NachtragGrund = "Bestellungsänderung" | "Mehrmenge" | "Erschwernis" | "Planänderung" | "Regie";
export type EntscheidStatus = "offen" | "freigegeben" | "verhandeln" | "abgelehnt";
export interface NachtragPosition { nr: string; t: string; menge: number; u: string; ep: number; /** Bezug auf Vertragsposition (LV-Nr.) */ vertragNr?: string; preisanalyse?: boolean; }
export interface Nachtrag {
  id: string; bkp: string; nr: string; titel: string; grund: NachtragGrund;
  eingereicht: string; betrag: number; positionen: NachtragPosition[];
  /** Regie: unterschriebene Rapporte liegen vor */
  rapporte?: boolean;
  /** Ankündigung vor Ausführung (SIA 118 Art. 84 ff.: Mehrkosten rechtzeitig anzeigen) */
  angekuendigt: boolean;
  bauzeitTage?: number;
  status: EntscheidStatus;
  /** anerkannter Betrag nach Entscheid */
  anerkannt?: number;
}
export interface NachtragPruefung {
  befunde: Befund[];
  gerechnet: number;
  /** geprüfter, plausibler Betrag */
  empfohlen: number;
  /** Summe aller nicht abgelehnten Nachträge inkl. diesem in % der Vertragssumme */
  quoteKumuliert: number;
  stufe: 0 | 1 | 2;
  eskaliert: boolean;
  empfehlung: "freigeben" | "verhandeln" | "ablehnen";
  ampel: AmpelA;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

export function pruefeNachtrag(n: Nachtrag, v: Vertrag, alle: Nachtrag[], schwellen: { A: number; B: number }): NachtragPruefung {
  const B: Befund[] = [];
  const gerechnet = r2(n.positionen.reduce((a, p) => a + p.menge * p.ep, 0));
  if (Math.abs(gerechnet - n.betrag) > 1) B.push({ art: "bad", text: "Rechenfehler: Positionen ergeben {g}, gefordert {b}", p: { g: gerechnet, b: n.betrag } });
  let empfohlen = 0, ueberhoeht = 0, ohneAnalyse = 0;
  for (const p of n.positionen) {
    const vp = p.vertragNr ? v.positionen.find(x => x.nr === p.vertragNr) : undefined;
    if (vp) {
      const abw = p.ep / vp.ep - 1;
      if (abw > 0.02) { ueberhoeht++; B.push({ art: "warn", text: "Pos. {nr}: Einheitspreis {a} % über Vertragspreis, Vertragspreis angesetzt (SIA 118 Art. 86 ff.)", p: { nr: p.nr, a: Math.round(abw * 100) } }); }
      empfohlen += p.menge * Math.min(p.ep, vp.ep);
    } else {
      if (!p.preisanalyse) { ohneAnalyse++; B.push({ art: "warn", text: "Pos. {nr}: neuer Preis ohne Preisanalyse, Kalkulation verlangen", p: { nr: p.nr } }); }
      empfohlen += p.menge * p.ep;
    }
  }
  empfohlen = r2(empfohlen);
  if (n.grund === "Mehrmenge" && v.preisart === "Pauschal") { B.push({ art: "bad", text: "Mehrmengen sind im Pauschalpreis enthalten (SIA 118 Art. 41), kein Anspruch ohne Bestellungsänderung" }); empfohlen = 0; }
  if (n.grund === "Regie" && !n.rapporte) B.push({ art: "warn", text: "Regiearbeit ohne unterschriebene Rapporte, Rapporte verlangen" });
  if (!n.angekuendigt) B.push({ art: "warn", text: "Mehrkosten nicht vor Ausführung angezeigt, Anspruch prüfen" });
  if (n.bauzeitTage) B.push({ art: "info", text: "Verlangt zusätzlich {t} Tage Bauzeit, Terminprogramm prüfen", p: { t: n.bauzeitTage } });
  const davor = alle.filter(x => x.bkp === n.bkp && x.id !== n.id && x.status !== "abgelehnt").reduce((a, x) => a + (x.status === "freigegeben" ? (x.anerkannt ?? x.betrag) : x.betrag), 0);
  const quoteKumuliert = (davor + n.betrag) / v.summe;
  let stufe = stufeFuerBetrag(n.betrag, schwellen);
  const eskaliert = quoteKumuliert > 0.1;
  if (eskaliert) { B.push({ art: "warn", text: "Nachträge kumuliert {q} % der Vertragssumme (über 10 %), Freigabe eine Stufe höher", p: { q: Math.round(quoteKumuliert * 1000) / 10 } }); stufe = Math.min(2, stufe + 1) as 0 | 1 | 2; }
  if (!B.some(b => b.art !== "info")) B.unshift({ art: "ok", text: "Preise entsprechen dem Vertrag, Rechnung stimmt" });
  const schwer = B.some(b => b.art === "bad");
  const empfehlung = empfohlen === 0 || (schwer && empfohlen < n.betrag * 0.5) ? "ablehnen" : schwer || ueberhoeht || ohneAnalyse || (n.grund === "Regie" && !n.rapporte) ? "verhandeln" : "freigeben";
  return { befunde: B, gerechnet, empfohlen, quoteKumuliert, stufe, eskaliert, empfehlung, ampel: empfehlung === "freigeben" ? "gruen" : empfehlung === "verhandeln" ? "gelb" : "rot" };
}

/* ---------- Rechnungen ---------- */

export const MWST_SATZ = 0.081;
export interface Rechnung {
  id: string; bkp: string; nr: string; art: "Abschlag" | "Schluss"; datum: string;
  /** Wert der Leistung kumuliert netto (inkl. Nachträge), wie vom Unternehmer gefordert */
  leistungKumuliert: number;
  /** darin enthaltene Nachträge (IDs) */
  nachtraege: string[];
  /** vom Unternehmer abgezogener Rückbehalt */
  rueckbehaltAbgezogen: number;
  bisherBezahlt: number;
  mwstSatz: number;
  /** geforderter Zahlbetrag inkl. MWST */
  gefordert: number;
  status: EntscheidStatus;
  bezahlt?: number;
}
export interface RechnungsPruefung {
  befunde: Befund[];
  vertragswert: number;
  /** durch die Bauleitung bestätigter Wert der Leistung */
  leistungBestaetigt: number;
  leistungGeprueft: number;
  rueckbehalt: number;
  netto: number; mwst: number; zahlbar: number;
  differenz: number;
  stufe: 0 | 1 | 2;
  ampel: AmpelA;
}

/**
 * Prüft eine Abschlags- oder Schlussrechnung gegen Vertrag, anerkannte Nachträge und Leistungsstand der Bauleitung.
 * @param leistungsstand Fertigstellung laut Bauleitung (0 bis 1) bezogen auf den Vertragswert inkl. anerkannter Nachträge
 * @param sicherheitGeleistet Solidarbürgschaft/Garantieschein für die Mängelhaftung liegt vor (löst den Rückbehalt bei der Schlussrechnung ab)
 */
export function pruefeRechnung(r: Rechnung, v: Vertrag, nachtraege: Nachtrag[], leistungsstand: number, schwellen: { A: number; B: number }, sicherheitGeleistet = false): RechnungsPruefung {
  const B: Befund[] = [];
  const anerkannt = nachtraege.filter(n => n.bkp === v.bkp && n.status === "freigegeben").reduce((a, n) => a + (n.anerkannt ?? n.betrag), 0);
  const vertragswert = v.summe + anerkannt;
  const nichtFrei = r.nachtraege.map(id => nachtraege.find(n => n.id === id)).filter(n => n && n.status !== "freigegeben") as Nachtrag[];
  const nichtFreiSumme = nichtFrei.reduce((a, n) => a + n.betrag, 0);
  for (const n of nichtFrei) B.push({ art: "bad", text: "Nachtrag {nr} ist nicht freigegeben und wird abgezogen", p: { nr: n.nr } });
  const leistungBestaetigt = Math.round(vertragswert * Math.min(1, Math.max(0, leistungsstand)));
  let leistungGeprueft = r.leistungKumuliert - nichtFreiSumme;
  if (leistungGeprueft > vertragswert) { B.push({ art: "bad", text: "Leistung über dem Vertragswert inkl. anerkannter Nachträge" }); leistungGeprueft = vertragswert; }
  if (r.art === "Abschlag" && leistungGeprueft > leistungBestaetigt * 1.02) { B.push({ art: "warn", text: "Leistungsstand nicht belegt: gefordert {g} %, Bauleitung bestätigt {b} %", p: { g: Math.round((leistungGeprueft / vertragswert) * 100), b: Math.round(leistungsstand * 100) } }); leistungGeprueft = leistungBestaetigt; }
  if (r.art === "Schluss" && leistungsstand < 1) B.push({ art: "bad", text: "Schlussrechnung vor vollständiger Leistung bzw. Abnahme" });
  leistungGeprueft = Math.round(leistungGeprueft);
  const satz = rueckbehaltSatz(v);
  const rbVoll = Math.min(RUECKBEHALT_MAX, Math.round(leistungGeprueft * satz));
  const rueckbehalt = r.art === "Schluss" && sicherheitGeleistet && v.abnahme ? 0 : rbVoll;
  if (r.art === "Schluss") B.push(rueckbehalt ? { art: "warn", text: "Rückbehalt bleibt, bis Abnahme und Sicherheit für die Mängelhaftung vorliegen (SIA 118 Art. 151)" } : { art: "info", text: "Rückbehalt abgelöst durch Solidarbürgschaft/Garantieschein (SIA 118 Art. 151, 181)" });
  else if (r.rueckbehaltAbgezogen + 1 < rbVoll) B.push({ art: "warn", text: "Rückbehalt {s} % nicht oder zu tief abgezogen (SIA 118 Art. 150)", p: { s: Math.round(satz * 100) } });
  if (Math.abs(r.mwstSatz - MWST_SATZ) > 0.0001) B.push({ art: "warn", text: "MWST-Satz {s} % statt 8,1 %", p: { s: Math.round(r.mwstSatz * 1000) / 10 } });
  const netto = Math.max(0, leistungGeprueft - rueckbehalt - r.bisherBezahlt);
  const mwst = r2(netto * MWST_SATZ), zahlbar = r2(netto + mwst);
  const differenz = r2(r.gefordert - zahlbar);
  if (differenz > 1) B.push({ art: "info", text: "Kürzung gegenüber Rechnung {d}", p: { d: differenz } });
  if (!B.some(b => b.art === "warn" || b.art === "bad")) B.unshift({ art: "ok", text: "Rechnung stimmt mit Vertrag, Nachträgen und Leistungsstand überein" });
  const ampel: AmpelA = B.some(b => b.art === "bad") ? "rot" : B.some(b => b.art === "warn") ? "gelb" : "gruen";
  return { befunde: B, vertragswert, leistungBestaetigt, leistungGeprueft, rueckbehalt, netto: r2(netto), mwst, zahlbar, differenz, stufe: stufeFuerBetrag(zahlbar, schwellen), ampel };
}

/* ---------- Versicherungen, Garantien, Eignung ---------- */

export type NachweisTyp = "haftpflicht" | "bauwesen" | "erfuellung" | "maengel" | "eignung" | "sozial" | "gav";
export const NACHWEIS_TEXT: Record<NachweisTyp, string> = {
  sozial: "Sozialversicherungen und Quellensteuer (AHV/IV/EO, SUVA, BVG)",
  gav: "Mindestlohn/GAV und Solidarhaftung (Entsendegesetz)",
  haftpflicht: "Betriebshaftpflicht",
  bauwesen: "Bauwesenversicherung",
  erfuellung: "Erfüllungsgarantie",
  maengel: "Solidarbürgschaft / Garantieschein (Mängelhaftung)",
  eignung: "Eignung (Handelsregister, MWST, Betreibungsauszug)"
};
export interface Nachweis {
  id: string;
  unternehmer: string;
  typ: NachweisTyp;
  /** Versicherer, Bank oder ausstellende Stelle */
  aussteller: string;
  nummer: string;
  /** Deckungssumme bzw. Garantiebetrag CHF */
  betrag: number | null;
  gueltigBis: string | null;
  /** nur zugesagt, Urkunde fehlt noch */
  zugesagt?: boolean;
  /** Bauwesen: über die Police des Bauherrn gedeckt */
  ueberBauherr?: boolean;
}
export interface Anforderung { typ: NachweisTyp; min: number | null; bis: string | null; grund: string; vorUnterzeichnung: boolean; }
/** Projektvorgaben: Mindestdeckung Betriebshaftpflicht (Vorgabe CHF 5 Mio. je Ereignis, im Projekt anpassbar) */
export interface Projektvorgaben { haftpflichtMin: number; erfuellungSatz: number; erfuellungAb: number; }
export const VORGABEN: Projektvorgaben = { haftpflichtMin: 5_000_000, erfuellungSatz: 0.1, erfuellungAb: 100_000 };

/** Was der Unternehmer für diesen Vertrag nachweisen muss */
export function anforderungen(v: Vertrag, heute: Date, vg: Projektvorgaben = VORGABEN): Anforderung[] {
  const A: Anforderung[] = [{ typ: "eignung", min: null, bis: null, grund: "Handelsregisterauszug, MWST-Nummer, Betreibungsauszug nicht älter als 6 Monate", vorUnterzeichnung: true },
    { typ: "sozial", min: null, bis: null, grund: "Bestätigungen AHV-Ausgleichskasse, SUVA/UVG, BVG und Quellensteuer-Abrechnung, nicht älter als 6 Monate", vorUnterzeichnung: true },
    { typ: "gav", min: null, bis: null, grund: "Bestätigung der paritätischen Kommission oder Selbstdeklaration GAV/Mindestlohn; der Erstunternehmer haftet solidarisch für die Löhne seiner Subunternehmer (Art. 5 EntsG)", vorUnterzeichnung: v.art !== "L" },
    { typ: "haftpflicht", min: vg.haftpflichtMin, bis: v.abnahme ?? plusTage(heute, 180), grund: "Deckung bis zur Abnahme", vorUnterzeichnung: true }];
  if (v.art !== "L") A.push({ typ: "bauwesen", min: null, bis: v.abnahme ?? plusTage(heute, 180), grund: "Bauwesenversicherung des Bauherrn oder eigene", vorUnterzeichnung: false });
  if (v.art !== "L" && v.summe >= vg.erfuellungAb && !v.abnahme) A.push({ typ: "erfuellung", min: Math.round(v.summe * vg.erfuellungSatz), bis: plusTage(heute, 120), grund: "Erfüllungsgarantie bis zur Abnahme", vorUnterzeichnung: true });
  if (v.art !== "L") A.push({ typ: "maengel", min: sicherheitBetrag(v), bis: v.abnahme ? garantiefristen(v.abnahme, heute).ruegefristEnde : null, grund: "Sicherheit für die Mängelhaftung bis Ende Rügefrist (SIA 118 Art. 181)", vorUnterzeichnung: false });
  return A;
}

export interface NachweisStatus { anforderung: Anforderung; nachweis: Nachweis | null; ampel: AmpelA; befund: Befund; }
/** Ampel je Anforderung: Rot fehlt/abgelaufen/zu tief, Gelb läuft in 60 Tagen ab oder nur zugesagt */
export function nachweisStatus(a: Anforderung, L: Nachweis[], heute: Date): NachweisStatus {
  const n = L.filter(x => x.typ === a.typ).sort((x, y) => (y.gueltigBis ?? "9999").localeCompare(x.gueltigBis ?? "9999"))[0] ?? null;
  const s = (ampel: AmpelA, befund: Befund): NachweisStatus => ({ anforderung: a, nachweis: n, ampel, befund });
  if (!n) return s(a.vorUnterzeichnung ? "rot" : a.typ === "maengel" && !a.bis ? "gelb" : "rot", { art: a.vorUnterzeichnung ? "bad" : "warn", text: a.typ === "maengel" && !a.bis ? "Fällig mit der Abnahme" : "Nachweis fehlt" });
  if (n.ueberBauherr) return s("gruen", { art: "ok", text: "Über die Bauwesenversicherung des Bauherrn gedeckt" });
  const t = n.gueltigBis ? tageBis(n.gueltigBis, heute) : null;
  if (t != null && t < 0) return s("rot", { art: "bad", text: "Abgelaufen seit {t} Tagen", p: { t: -t } });
  if (a.min != null && n.betrag != null && n.betrag < a.min) return s("rot", { art: "bad", text: "Deckung {b} unter Vorgabe {m}", p: { b: n.betrag, m: a.min } });
  if (a.bis && n.gueltigBis && n.gueltigBis < a.bis) return s("gelb", { art: "warn", text: "Gültig nur bis {d}, verlangt bis {v}: Verlängerung anfordern", p: { d: n.gueltigBis, v: a.bis } });
  if (t != null && t <= 60) return s("gelb", { art: "warn", text: "Läuft in {t} Tagen ab", p: { t } });
  if (n.zugesagt) return s("gelb", { art: "warn", text: "Nur zugesagt, Urkunde fehlt" });
  return s("gruen", { art: "ok", text: "Gültig" });
}

export interface Vertragsreife { bereit: boolean; gruende: Befund[]; status: NachweisStatus[]; ampel: AmpelA; }
/**
 * Sperre vor Unterzeichnung von Werkvertrag bzw. Schlussverhandlungsprotokoll:
 * alle Nachweise „vor Unterzeichnung“ grün oder gelb (Zusage), Bonität nicht rot.
 */
export function vertragsreife(v: Vertrag, L: Nachweis[], heute: Date, bonitaet?: { ampel: AmpelA; ueberLimite?: boolean } | null, vg: Projektvorgaben = VORGABEN): Vertragsreife {
  const status = anforderungen(v, heute, vg).map(a => nachweisStatus(a, L, heute));
  const gruende: Befund[] = status.filter(s => s.anforderung.vorUnterzeichnung && s.ampel === "rot").map(s => ({ art: "bad", text: "{n}: {b}", p: { n: NACHWEIS_TEXT[s.anforderung.typ], b: s.befund.text } }));
  if (bonitaet?.ampel === "rot") gruende.push({ art: "bad", text: "Bonität kritisch (Bieterprüfung)" });
  else if (bonitaet?.ampel === "gelb") gruende.push({ art: "warn", text: bonitaet.ueberLimite ? "Auftragswert über der Kreditlimite: Sicherheiten erhöhen" : "Bonität eingeschränkt: Sicherheiten prüfen" });
  const bereit = !gruende.some(g => g.art === "bad");
  const ampel: AmpelA = !bereit ? "rot" : gruende.length || status.some(s => s.anforderung.vorUnterzeichnung && s.ampel === "gelb") ? "gelb" : "gruen";
  return { bereit, gruende, status, ampel };
}

/* ---------- Demo-Daten (fiktiv) ---------- */

/** Erzeugt fiktive Nachträge, Rechnungen, Nachweise und Leistungsstände für die Verträge, relativ zu „heute“. */
export function demoAbwicklung(V: Vertrag[], heute: Date) {
  const T = (t: number) => plusTage(heute, t);
  const nachtraege: Nachtrag[] = [], rechnungen: Rechnung[] = [], nachweise: Nachweis[] = [];
  const leistungsstand: Record<string, number> = {};
  const VERS = ["Zürich Versicherung", "AXA", "Allianz Suisse", "Helvetia", "Baloise", "Generali", "Mobiliar"];
  const BANK = ["Zürcher Kantonalbank", "UBS", "Raiffeisen", "Berner Kantonalbank", "Luzerner Kantonalbank"];
  V.forEach((v, i) => {
    const u = v.unternehmer.id, pos = v.positionen;
    const p0 = pos[0], p1 = pos[1] ?? pos[0];
    leistungsstand[v.bkp] = v.abnahme ? 1 : [0.65, 0.4, 0.3, 0.55, 0.2, 0.15, 0.35, 0.1][i % 8]!;
    // Nachweise: bewusst einige Lücken, damit die Ampeln etwas zeigen
    nachweise.push({ id: `${u}-E`, unternehmer: u, typ: "eignung", aussteller: "Handelsregister, ESTV, Betreibungsamt", nummer: "", betrag: null, gueltigBis: T(i === 5 ? -10 : 120 + i * 9) });
    nachweise.push({ id: `${u}-S`, unternehmer: u, typ: "sozial", aussteller: "AHV-Ausgleichskasse, SUVA, Pensionskasse, Steueramt", nummer: "", betrag: null, gueltigBis: T(i === 2 ? 25 : 150 + i * 7) });
    if (i !== 7) nachweise.push({ id: `${u}-L`, unternehmer: u, typ: "gav", aussteller: i % 2 ? "Paritätische Kommission" : "Selbstdeklaration GAV", nummer: "", betrag: null, gueltigBis: T(170 + i * 5) });
    nachweise.push({ id: `${u}-H`, unternehmer: u, typ: "haftpflicht", aussteller: VERS[i % VERS.length]!, nummer: `BH-${2400 + i * 37}`, betrag: i === 3 ? 3_000_000 : i % 3 === 0 ? 10_000_000 : 5_000_000, gueltigBis: T(i === 1 ? 41 : i === 6 ? -5 : 250 + i * 30) });
    if (v.art !== "L") nachweise.push({ id: `${u}-B`, unternehmer: u, typ: "bauwesen", aussteller: "Bauherrschaft (Projektpolice)", nummer: "BW-2027-01", betrag: null, gueltigBis: null, ueberBauherr: true });
    if (v.art !== "L" && v.summe >= VORGABEN.erfuellungAb && !v.abnahme && i !== 4)
      nachweise.push({ id: `${u}-G`, unternehmer: u, typ: "erfuellung", aussteller: BANK[i % BANK.length]!, nummer: `EG-${7100 + i}`, betrag: Math.round(v.summe * 0.1), gueltigBis: T(i === 2 ? 30 : 200), zugesagt: i === 7 });
    if (v.abnahme && v.art !== "L") nachweise.push({ id: `${u}-M`, unternehmer: u, typ: "maengel", aussteller: BANK[(i + 2) % BANK.length]!, nummer: `SB-${8800 + i}`, betrag: sicherheitBetrag(v), gueltigBis: i === 0 ? plusJahre(v.abnahme, 2) : plusJahre(v.abnahme, 1) });
    if (!p0 || !p1) return;
    // Nachträge
    const mk = (n: number, x: Omit<Nachtrag, "id" | "bkp" | "nr" | "betrag"> & { betrag?: number }) => {
      const gerechnet = r2(x.positionen.reduce((a, p) => a + p.menge * p.ep, 0));
      nachtraege.push({ ...x, id: `N-${v.bkp}-${n}`, bkp: v.bkp, nr: `N-${v.bkp}-${String(n).padStart(2, "0")}`, betrag: x.betrag ?? gerechnet });
    };
    if (i % 4 === 0) mk(1, { titel: "Zusätzliche Durchbrüche gemäss Planänderung", grund: "Planänderung", eingereicht: T(-40 - i), angekuendigt: true, status: "freigegeben", anerkannt: undefined,
      positionen: [{ nr: "1", t: p0.t, menge: Math.max(2, Math.round(v.summe * 0.025 / p0.ep)), u: p0.u, ep: r2(p0.ep), vertragNr: p0.nr }] });
    if (i % 2 === 0) mk(2, { titel: "Mehraufwand Bestand, Erschwernis", grund: "Erschwernis", eingereicht: T(-6 - i), angekuendigt: i % 4 !== 2, bauzeitTage: i % 4 === 2 ? 5 : undefined, status: "offen",
      positionen: [{ nr: "1", t: p1.t, menge: Math.max(1, Math.round(v.summe * 0.03 / p1.ep)), u: p1.u, ep: r2(p1.ep * (i % 4 === 0 ? 1 : 1.12)), vertragNr: p1.nr }, { nr: "2", t: "Zusatzleistung gemäss Regieofferte", menge: 1, u: "psch", ep: Math.round(v.summe * 0.018), preisanalyse: i % 4 === 0 }] });
    if (i % 3 === 1) mk(3, { titel: "Regiearbeiten Anpassungen Bestand", grund: "Regie", eingereicht: T(-3), angekuendigt: true, rapporte: i % 2 === 0, status: "offen",
      positionen: [{ nr: "1", t: "Facharbeiter", menge: 24 + i * 4, u: "h", ep: 98 }, { nr: "2", t: "Hilfsarbeiter", menge: 16 + i * 2, u: "h", ep: 82 }, { nr: "3", t: "Kleinmaterial", menge: 1, u: "psch", ep: 640, preisanalyse: true }] });
    if (v.preisart === "Pauschal" && i % 3 === 2) mk(4, { titel: "Mehrmengen gemäss Ausmass", grund: "Mehrmenge", eingereicht: T(-12), angekuendigt: false, status: "offen",
      positionen: [{ nr: "1", t: p0.t, menge: 1, u: p0.u, ep: Math.round(v.summe * 0.04) }] });
    if (i === 2) { const n = nachtraege[nachtraege.length - 1]; if (n) n.betrag = r2(n.betrag + 1800); } // Rechenfehler als Beispiel
    // Rechnungen
    const ls = leistungsstand[v.bkp]!;
    const frei = nachtraege.filter(n => n.bkp === v.bkp && n.status === "freigegeben");
    const wert = v.summe + frei.reduce((a, n) => a + n.betrag, 0);
    const satz = rueckbehaltSatz(v);
    if (v.abnahme) {
      const bisher = Math.round(wert * 0.9 * (1 - satz));
      const net = wert - bisher;
      rechnungen.push({ id: `R-${v.bkp}-S`, bkp: v.bkp, nr: `SR-${v.bkp}`, art: "Schluss", datum: T(-20), leistungKumuliert: wert, nachtraege: frei.map(n => n.id), rueckbehaltAbgezogen: 0, bisherBezahlt: bisher, mwstSatz: MWST_SATZ, gefordert: r2(net * (1 + MWST_SATZ)), status: "offen" });
      return;
    }
    const vorher = Math.round(wert * ls * 0.6);
    rechnungen.push({ id: `R-${v.bkp}-1`, bkp: v.bkp, nr: `AR-${v.bkp}-01`, art: "Abschlag", datum: T(-45), leistungKumuliert: vorher, nachtraege: [], rueckbehaltAbgezogen: Math.round(vorher * satz), bisherBezahlt: 0, mwstSatz: MWST_SATZ, gefordert: r2(vorher * (1 - satz) * (1 + MWST_SATZ)), status: "freigegeben", bezahlt: r2(vorher * (1 - satz) * (1 + MWST_SATZ)) });
    const offenN = nachtraege.filter(n => n.bkp === v.bkp && n.status === "offen");
    const fordert = Math.round(wert * (i % 3 === 0 ? ls + 0.08 : ls)) + (i % 4 === 2 && offenN[0] ? offenN[0].betrag : 0);
    const rb = i % 5 === 3 ? 0 : Math.round(fordert * satz);
    const mw = i === 6 ? 0.077 : MWST_SATZ;
    const paid = Math.round(vorher * (1 - satz));
    rechnungen.push({ id: `R-${v.bkp}-2`, bkp: v.bkp, nr: `AR-${v.bkp}-02`, art: "Abschlag", datum: T(-4 - i), leistungKumuliert: fordert, nachtraege: i % 4 === 2 && offenN[0] ? [offenN[0].id, ...frei.map(n => n.id)] : frei.map(n => n.id), rueckbehaltAbgezogen: rb, bisherBezahlt: paid, mwstSatz: mw, gefordert: r2((fordert - rb - paid) * (1 + mw)), status: "offen" });
  });
  return { nachtraege, rechnungen, nachweise, leistungsstand };
}
