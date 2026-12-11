/**
 * Reporting für Banken und Investoren:
 *  - Endkosten- und Terminprognose (Budget, Vergaben, Nachträge, Reserve) mit Abweichungsampel
 *  - Baukredit: Tranchen nach Baufortschritt mit Nachweisen für die Bank
 *  - Kennzahlen für den Investoren-Monatsbericht und die Ordnerstruktur des Datenraums
 * Reine Fachlogik ohne Datenbank und Oberfläche: dieselben Zahlen im Server, im Bericht und in der Offline-Demo.
 */
import { bestellKW } from "./rules.js";
import type { Paket, Vertragsart } from "./types.js";

export type FinanzAmpel = "gruen" | "gelb" | "rot";

/** Nachtrag (Mehr- oder Minderkosten) zu einem Werkvertrag; Quelle ist das Nachtragsmodul. */
export interface PrognoseNachtrag {
  bkp: string;
  nr: string;
  titel: string;
  /** CHF netto, negativ = Minderkosten */
  betrag: number;
  status: "offen" | "genehmigt" | "abgelehnt";
  datum?: string;
}

/** Rechnung eines Unternehmers; Quelle ist die Rechnungsprüfung. */
export interface PrognoseRechnung {
  bkp: string;
  betrag: number;
  status: "offen" | "geprueft" | "bezahlt";
  datum?: string;
}

export interface PrognoseRegeln {
  /** Reserve für Unvorhergesehenes auf noch nicht vergebene Pakete, in % */
  reserveOffen: number;
  /** Reserve auf vergebene Werkleistungen (Regie, Mengenänderungen), in % */
  reserveVergeben: number;
  /** Anteil offener Nachträge, der in die Prognose einfliesst, in % */
  nachtragAnteil: number;
  /** Ampel Kosten: ab dieser Überschreitung in % gelb bzw. rot */
  gelbAb: number;
  rotAb: number;
  /** Ampel Termin: ab so vielen Wochen Verzug gelb bzw. rot */
  terminGelbAb: number;
  terminRotAb: number;
}

export const PROGNOSE_REGELN: PrognoseRegeln = { reserveOffen: 3, reserveVergeben: 1, nachtragAnteil: 50, gelbAb: 2, rotAb: 5, terminGelbAb: 1, terminRotAb: 3 };

/** Bauzeit eines Pakets ab Montagebeginn in Wochen (gleiche Annahme wie beim Mittelabfluss) */
export const bauzeit = (a: Vertragsart): number => (a === "W" ? 6 : 4);

export interface PaketPrognose {
  k: string;
  n: string;
  budget: number;
  vergeben: boolean;
  /** Vergabesumme oder, solange offen, das Bestangebot */
  basis: number;
  genehmigt: number;
  /** offene Nachträge, gewichtet mit nachtragAnteil */
  offen: number;
  offenBrutto: number;
  reserve: number;
  prognose: number;
  abw: number;
  abwProzent: number;
  ampel: FinanzAmpel;
  planStart: number;
  planEnde: number;
  prognoseEnde: number;
  /** Wochen Verzug (Bestellfrist überschritten und noch nicht vergeben) */
  verzug: number;
}

export interface Prognose {
  pakete: PaketPrognose[];
  summe: {
    budget: number; vergeben: number; vergebenAnzahl: number; offenAngebot: number; genehmigt: number; offen: number; offenBrutto: number;
    reserve: number; prognose: number; abw: number; abwProzent: number; ampel: FinanzAmpel;
  };
  termin: { planEnde: number; prognoseEnde: number; verzug: number; ampel: FinanzAmpel; verzoegert: PaketPrognose[] };
  /** grösste Abweichungen (Mehrkosten zuerst) */
  treiber: PaketPrognose[];
  regeln: PrognoseRegeln;
}

export interface PrognoseEingabe {
  P: Paket[];
  /** BKP → Vergabesumme (freigegebene Vergaben) */
  vergeben: Record<string, number>;
  nachtraege?: PrognoseNachtrag[];
  heuteKW: number;
  regeln?: Partial<PrognoseRegeln>;
}

export const ampelKosten = (abwProzent: number, r: PrognoseRegeln): FinanzAmpel => (abwProzent > r.rotAb ? "rot" : abwProzent > r.gelbAb ? "gelb" : "gruen");
export const ampelTermin = (verzug: number, r: PrognoseRegeln): FinanzAmpel => (verzug >= r.terminRotAb ? "rot" : verzug >= r.terminGelbAb ? "gelb" : "gruen");
const schlimmer = (a: FinanzAmpel, b: FinanzAmpel): FinanzAmpel => (a === "rot" || b === "rot" ? "rot" : a === "gelb" || b === "gelb" ? "gelb" : "gruen");
export const schlechteste = (...a: FinanzAmpel[]): FinanzAmpel => a.reduce(schlimmer, "gruen");
const r2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Endkosten- und Terminprognose.
 * Vergeben: Vergabesumme + genehmigte Nachträge + Anteil offener Nachträge + Reserve auf Werkleistungen.
 * Offen: Bestangebot (mindestens nichts unter dem Angebot) + Reserve für Unvorhergesehenes.
 * Termin: Ist die Bestellfrist eines offenen Pakets überschritten, verschiebt sich dessen Montage um den Rückstand.
 */
export function prognose(e: PrognoseEingabe): Prognose {
  const r: PrognoseRegeln = { ...PROGNOSE_REGELN, ...e.regeln };
  const N = (e.nachtraege ?? []).filter(n => n.status !== "abgelehnt");
  const pakete: PaketPrognose[] = e.P.map(p => {
    const vergeben = p.k in e.vergeben;
    const basis = vergeben ? e.vergeben[p.k]! : p.o;
    const eigene = N.filter(n => n.bkp === p.k);
    const genehmigt = eigene.filter(n => n.status === "genehmigt").reduce((a, n) => a + n.betrag, 0);
    const offenBrutto = eigene.filter(n => n.status === "offen").reduce((a, n) => a + n.betrag, 0);
    const offen = offenBrutto * r.nachtragAnteil / 100;
    const reserve = vergeben ? (p.a === "L" ? 0 : basis * r.reserveVergeben / 100) : basis * r.reserveOffen / 100;
    const prog = basis + genehmigt + offen + reserve;
    const verzug = vergeben ? 0 : Math.max(0, e.heuteKW - bestellKW(p));
    const planEnde = p.mk + bauzeit(p.a);
    return {
      k: p.k, n: p.n, budget: p.b, vergeben, basis: r2(basis), genehmigt: r2(genehmigt), offen: r2(offen), offenBrutto: r2(offenBrutto), reserve: r2(reserve),
      prognose: r2(prog), abw: r2(prog - p.b), abwProzent: p.b ? (prog / p.b - 1) * 100 : 0, ampel: ampelKosten(p.b ? (prog / p.b - 1) * 100 : 0, r),
      planStart: p.mk, planEnde, prognoseEnde: planEnde + verzug, verzug
    };
  });
  const sum = (f: (x: PaketPrognose) => number) => r2(pakete.reduce((a, x) => a + f(x), 0));
  const budget = sum(x => x.budget), prog = sum(x => x.prognose);
  const abwProzent = budget ? (prog / budget - 1) * 100 : 0;
  const planEnde = Math.max(0, ...pakete.map(x => x.planEnde)), prognoseEnde = Math.max(0, ...pakete.map(x => x.prognoseEnde));
  const verzug = prognoseEnde - planEnde;
  return {
    pakete,
    summe: {
      budget, vergeben: sum(x => (x.vergeben ? x.basis : 0)), vergebenAnzahl: pakete.filter(x => x.vergeben).length, offenAngebot: sum(x => (x.vergeben ? 0 : x.basis)),
      genehmigt: sum(x => x.genehmigt), offen: sum(x => x.offen), offenBrutto: sum(x => x.offenBrutto), reserve: sum(x => x.reserve),
      prognose: prog, abw: r2(prog - budget), abwProzent, ampel: ampelKosten(abwProzent, r)
    },
    // Ende verschoben: Ampel nach Wochen; einzelne Pakete im Verzug bei gehaltenem Ende: mindestens gelb
    termin: { planEnde, prognoseEnde, verzug, ampel: schlechteste(ampelTermin(verzug, r), pakete.some(x => x.verzug >= r.terminGelbAb) ? "gelb" : "gruen"), verzoegert: pakete.filter(x => x.verzug > 0).sort((a, b) => b.verzug - a.verzug) },
    treiber: pakete.filter(x => Math.abs(x.abw) >= 1).sort((a, b) => b.abw - a.abw).slice(0, 5),
    regeln: r
  };
}

/** Geplanter Baufortschritt in % (kostengewichtet nach Budget) am Ende der Kalenderwoche kw. */
export function planFortschritt(P: Paket[], kw: number): number {
  const tot = P.reduce((a, p) => a + p.b, 0);
  if (!tot) return 0;
  const fertig = P.reduce((a, p) => a + p.b * Math.max(0, Math.min(1, (kw - p.mk + 1) / bauzeit(p.a))), 0);
  return Math.round(fertig / tot * 1000) / 10;
}

/** Erste Kalenderwoche, in der der geplante Fortschritt den Wert erreicht (null, falls nie). */
export function kwFuerFortschritt(P: Paket[], prozent: number): number | null {
  if (!P.length) return null;
  if (prozent <= 0) return Math.min(...P.map(p => p.mk));
  const ende = Math.max(0, ...P.map(p => p.mk + bauzeit(p.a)));
  for (let kw = 1; kw <= ende + 1; kw++) if (planFortschritt(P, kw) >= prozent) return kw;
  return null;
}

/* ---------- Baukredit ---------- */

export type NachweisArt = "eigenmittel" | "baubewilligung" | "vergaben" | "versicherung" | "fortschritt" | "rechnungen" | "fotos" | "bauleitung" | "abnahme";
export const KREDIT_NACHWEISE: Record<NachweisArt, string> = {
  eigenmittel: "Eigenmittel einbezahlt (Bankbeleg)",
  baubewilligung: "Rechtskräftige Baubewilligung",
  vergaben: "Vergaben und Werkverträge (Kostendach)",
  versicherung: "Bauwesen- und Bauherrenhaftpflichtversicherung",
  fortschritt: "Baufortschrittsbericht",
  rechnungen: "Geprüfte Unternehmerrechnungen",
  fotos: "Fotodokumentation",
  bauleitung: "Bestätigung der Bauleitung",
  abnahme: "Abnahmeprotokoll (SIA 118)"
};

export interface KreditNachweis { art: NachweisArt; erfuellt: boolean; dokument?: string | null; datum?: string | null; }

export interface Tranche {
  nr: number;
  meilenstein: string;
  /** Baufortschritt in %, ab dem die Tranche abgerufen werden kann */
  fortschritt: number;
  betrag: number;
  nachweise: KreditNachweis[];
  beantragt_am?: string | null;
  ausbezahlt_am?: string | null;
  ausbezahlt?: number | null;
}

export interface Fortschrittsmeldung { prozent: number; datum: string; von: string; notiz?: string }

export interface Baukredit {
  bank: string;
  /** Kreditlimite in CHF */
  limite: number;
  /** zugesagte Eigenmittel in CHF */
  eigenmittel: number;
  /** davon einbezahlt */
  eigenmittelEinbezahlt: number;
  zinsProzent: number;
  tranchen: Tranche[];
  fortschritt: Fortschrittsmeldung[];
}

export type TrancheStatus = "geplant" | "faellig" | "bereit" | "beantragt" | "ausbezahlt";
export interface TrancheStand extends Tranche { status: TrancheStatus; fehlend: NachweisArt[]; planKW: number | null }

export interface KreditStand {
  tranchen: TrancheStand[];
  /** zuletzt bestätigter Baufortschritt */
  fortschritt: number;
  ausbezahlt: number;
  beantragt: number;
  verfuegbar: number;
  naechste: TrancheStand | null;
  /** Eigenmittel + Kredit */
  mittel: number;
  /** Mittel minus Prognose: positiv = Reserve, negativ = Finanzierungslücke */
  deckung: number;
  ampel: FinanzAmpel;
  eigenmittelQuote: number;
  /** grob: Bauzinsen auf die ausbezahlten Tranchen für ein Jahr */
  zinsJahr: number;
}

const MEILENSTEINE: [string, number, number, NachweisArt[]][] = [
  ["Baubeginn", 0, 20, ["eigenmittel", "baubewilligung", "vergaben", "versicherung"]],
  ["Rückbau und Rohbau abgeschlossen", 25, 20, ["fortschritt", "rechnungen", "fotos", "bauleitung"]],
  ["Gebäudehülle dicht, Installationen", 50, 25, ["fortschritt", "rechnungen", "fotos", "bauleitung"]],
  ["Innenausbau", 75, 20, ["fortschritt", "rechnungen", "fotos", "bauleitung"]],
  ["Bauabnahme und Schlussabrechnung", 100, 15, ["abnahme", "rechnungen", "bauleitung"]]
];

/** Üblicher Tranchenplan: fünf Meilensteine, Anteile in % der Kreditlimite. */
export function standardTranchen(limite: number): Tranche[] {
  let rest = limite;
  return MEILENSTEINE.map(([m, f, anteil, n], i) => {
    const betrag = i === MEILENSTEINE.length - 1 ? rest : Math.round(limite * anteil / 100 / 1000) * 1000;
    rest -= betrag;
    return { nr: i + 1, meilenstein: m, fortschritt: f, betrag, nachweise: n.map(art => ({ art, erfuellt: false })) };
  });
}

/** Neuer Baukredit: Eigenmittel und Kredit decken das Budget plus 5 % Reserve; Belehnung 65 %. */
export function standardKredit(budget: number, bank = ""): Baukredit {
  const bedarf = budget * 1.05, limite = Math.round(bedarf * 0.65 / 10000) * 10000;
  return { bank, limite, eigenmittel: Math.round((bedarf - limite) / 10000) * 10000, eigenmittelEinbezahlt: 0, zinsProzent: 2.1, tranchen: standardTranchen(limite), fortschritt: [] };
}

export const letzterFortschritt = (k: Baukredit): number =>
  k.fortschritt.length ? [...k.fortschritt].sort((a, b) => a.datum.localeCompare(b.datum)).at(-1)!.prozent : 0;

export function trancheStatus(t: Tranche, fortschritt: number): { status: TrancheStatus; fehlend: NachweisArt[] } {
  const fehlend = t.nachweise.filter(n => !n.erfuellt).map(n => n.art);
  if (t.ausbezahlt_am) return { status: "ausbezahlt", fehlend };
  if (t.beantragt_am) return { status: "beantragt", fehlend };
  if (fortschritt < t.fortschritt) return { status: "geplant", fehlend };
  return { status: fehlend.length ? "faellig" : "bereit", fehlend };
}

/** Stand des Baukredits gegen die Endkostenprognose. P (optional) liefert die geplante Kalenderwoche je Tranche. */
export function kreditStand(k: Baukredit, prognoseSumme: number, P?: Paket[]): KreditStand {
  const f = letzterFortschritt(k);
  const tranchen: TrancheStand[] = k.tranchen.map(t => ({ ...t, ...trancheStatus(t, f), planKW: P ? kwFuerFortschritt(P, t.fortschritt) ?? null : null }));
  const ausbezahlt = tranchen.reduce((a, t) => a + (t.status === "ausbezahlt" ? (t.ausbezahlt ?? t.betrag) : 0), 0);
  const beantragt = tranchen.reduce((a, t) => a + (t.status === "beantragt" ? t.betrag : 0), 0);
  const mittel = k.eigenmittel + k.limite, deckung = mittel - prognoseSumme;
  const quote = prognoseSumme ? deckung / prognoseSumme * 100 : 0;
  return {
    tranchen, fortschritt: f, ausbezahlt, beantragt, verfuegbar: k.limite - ausbezahlt - beantragt,
    naechste: tranchen.find(t => t.status !== "ausbezahlt" && t.status !== "beantragt") ?? null,
    mittel, deckung, ampel: deckung < 0 ? "rot" : quote < 2 ? "gelb" : "gruen",
    eigenmittelQuote: mittel ? k.eigenmittel / mittel * 100 : 0,
    zinsJahr: Math.round(ausbezahlt * k.zinsProzent / 100)
  };
}

/** Prüft, ob eine Tranche bei der Bank beantragt werden darf. Gibt den Grund zurück, sonst null. */
export function antragHindernis(t: Tranche, fortschritt: number): string | null {
  const s = trancheStatus(t, fortschritt);
  if (s.status === "ausbezahlt") return "Tranche ist bereits ausbezahlt";
  if (s.status === "beantragt") return "Tranche ist bereits beantragt";
  if (s.status === "geplant") return "Baufortschritt für diese Tranche noch nicht erreicht";
  if (s.fehlend.length) return "Es fehlen noch Nachweise";
  return null;
}

/* ---------- Monatsbericht und Datenraum ---------- */

/** Kennzahlen eines Monatsberichts: wird beim Erstellen gespeichert und dient als Vormonatsvergleich. */
export interface BerichtKennzahlen {
  monat: string;
  budget: number;
  prognose: number;
  abwProzent: number;
  kostenAmpel: FinanzAmpel;
  vergeben: number;
  vergebenAnzahl: number;
  pakete: number;
  nachtraegeGenehmigt: number;
  nachtraegeOffen: number;
  terminVerzug: number;
  terminAmpel: FinanzAmpel;
  planEnde: number;
  prognoseEnde: number;
  fortschritt: number;
  kreditAusbezahlt: number;
  kreditLimite: number;
  deckung: number;
  finanzAmpel: FinanzAmpel;
}

export function berichtKennzahlen(monat: string, pr: Prognose, k: KreditStand | null, kredit: Baukredit | null): BerichtKennzahlen {
  return {
    monat, budget: pr.summe.budget, prognose: pr.summe.prognose, abwProzent: Math.round(pr.summe.abwProzent * 100) / 100, kostenAmpel: pr.summe.ampel,
    vergeben: pr.summe.vergeben, vergebenAnzahl: pr.summe.vergebenAnzahl, pakete: pr.pakete.length,
    nachtraegeGenehmigt: pr.summe.genehmigt, nachtraegeOffen: pr.summe.offenBrutto,
    terminVerzug: pr.termin.verzug, terminAmpel: pr.termin.ampel, planEnde: pr.termin.planEnde, prognoseEnde: pr.termin.prognoseEnde,
    fortschritt: k?.fortschritt ?? 0, kreditAusbezahlt: k?.ausbezahlt ?? 0, kreditLimite: kredit?.limite ?? 0,
    deckung: k?.deckung ?? 0, finanzAmpel: k?.ampel ?? "gruen"
  };
}

/** Ordner des Datenraums (übliche Due-Diligence-Gliederung) */
export const DATENRAUM_ORDNER = [
  { id: "projekt", n: "Projekt und Gesellschaft" },
  { id: "grundstueck", n: "Grundstück und Bewilligungen" },
  { id: "vertraege", n: "Verträge und Vergaben" },
  { id: "plaene", n: "Pläne und Gebäudemodell" },
  { id: "kosten", n: "Kosten und Finanzierung" },
  { id: "versicherungen", n: "Versicherungen und Garantien" },
  { id: "berichte", n: "Berichte" }
] as const;
export type DatenraumOrdner = (typeof DATENRAUM_ORDNER)[number]["id"];
export const DATENRAUM_IDS = DATENRAUM_ORDNER.map(o => o.id) as [DatenraumOrdner, ...DatenraumOrdner[]];

/* ---------- Demo (fiktiv) ---------- */

export interface DemoDokument { ordner: DatenraumOrdner; name: string; typ: string; text: string; vertraulich?: boolean }

/**
 * Fiktive Finanzierung für das Referenzszenario (Offline-Demo und Demo-Mandant): Baukredit einer Demo-Bank,
 * Eigenmittel einbezahlt, erste Tranche teilweise belegt, zwei frühere Monatsberichte und Beispieldokumente.
 */
export function demoFinanzierung(P: Paket[], heuteKW = 6): { kredit: Baukredit; berichte: BerichtKennzahlen[]; dokumente: DemoDokument[] } {
  const budget = P.reduce((a, p) => a + p.b, 0);
  const kredit = standardKredit(budget, "Demo-Bank AG (fiktiv)");
  kredit.eigenmittelEinbezahlt = kredit.eigenmittel;
  for (const n of kredit.tranchen[0]!.nachweise) if (n.art !== "vergaben") Object.assign(n, { erfuellt: true, datum: "2027-01-29" });
  const pr = prognose({ P, vergeben: {}, heuteKW });
  const jetzt = berichtKennzahlen("", pr, kreditStand(kredit, pr.summe.prognose, P), kredit);
  const frueher = (monat: string, f: number, verzug: number): BerichtKennzahlen => {
    const prognose = Math.round(jetzt.prognose * f), abwProzent = Math.round((prognose / jetzt.budget - 1) * 10000) / 100;
    return { ...jetzt, monat, prognose, abwProzent, kostenAmpel: ampelKosten(abwProzent, PROGNOSE_REGELN), terminVerzug: verzug, terminAmpel: ampelTermin(verzug, PROGNOSE_REGELN), prognoseEnde: jetzt.planEnde + verzug, deckung: jetzt.deckung + jetzt.prognose - prognose };
  };
  const txt = (t: string) => `${t}\n\nFIKTIVES DEMO-DOKUMENT. Inhalt dient nur der Veranschaulichung des Datenraums.\n`;
  return {
    kredit,
    berichte: [frueher("2026-12", 0.982, 0), frueher("2027-01", 0.991, 0)],
    dokumente: [
      { ordner: "projekt", name: "Projektbeschrieb Business-Apartments.pdf", typ: "application/pdf", text: txt("Projektbeschrieb: Umnutzung Bürogebäude in 28 Business-Apartments") },
      { ordner: "grundstueck", name: "Baubewilligung.pdf", typ: "application/pdf", text: txt("Baubewilligung (rechtskräftig)") },
      { ordner: "grundstueck", name: "Grundbuchauszug.pdf", typ: "application/pdf", text: txt("Grundbuchauszug"), vertraulich: true },
      { ordner: "vertraege", name: "Werkvertrag Baumeister BKP 211.pdf", typ: "application/pdf", text: txt("Werkvertrag nach SIA 118") },
      { ordner: "plaene", name: "Gebäudemodell.ifc", typ: "application/octet-stream", text: txt("IFC-Modell (Platzhalter)") },
      { ordner: "kosten", name: "Kostenvoranschlag BKP.xlsx", typ: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", text: txt("Kostenvoranschlag nach BKP") },
      { ordner: "kosten", name: "Baukreditvertrag.pdf", typ: "application/pdf", text: txt("Baukreditvertrag Demo-Bank AG"), vertraulich: true },
      { ordner: "versicherungen", name: "Police Bauwesenversicherung.pdf", typ: "application/pdf", text: txt("Bauwesenversicherung") }
    ]
  };
}
