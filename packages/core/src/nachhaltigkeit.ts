/**
 * Nachhaltigkeit: CO₂-Bilanz der Materialien (graue Treibhausgasemissionen, THGE Erstellung),
 * Betriebsemissionen, Nachweise für Minergie, Minergie-ECO, SNBS, GEAK und ESG-Berichte.
 *
 * Emissionsfaktoren: Richtwerte in der Grössenordnung der KBOB-Ökobilanzdaten im Baubereich
 * (Herstellung und Entsorgung, kg CO₂-eq je Einheit). Sie dienen der Steuerung in der Beschaffung.
 * Für einen Nachweis (Minergie, SNBS) zählen die aktuelle KBOB-Liste und das Nachweistool der Zertifizierungsstelle.
 * Amortisationszeiten angelehnt an SIA 2032 (Jahre). Ausstattung (BKP 9) liegt ausserhalb der Systemgrenze
 * und wird nur informativ ausgewiesen.
 */
import type { Paket } from "./types.js";

export type Bauteilgruppe = "rohbau" | "huelle" | "technik" | "ausbau" | "oberflaeche" | "rueckbau" | "ausstattung" | "baustelle";

export interface Material {
  id: string;
  /** Bezeichnung (deutsch, wird in der Oberfläche übersetzt) */
  name: string;
  einheit: string;
  /** kg CO₂-eq je Einheit (Herstellung und Entsorgung) */
  gwp: number;
  gruppe: Bauteilgruppe;
}

/** Amortisationszeit in Jahren je Bauteilgruppe (angelehnt an SIA 2032) */
export const AMORTISATION: Record<Bauteilgruppe, number> = { rohbau: 60, rueckbau: 60, baustelle: 60, huelle: 30, technik: 30, ausbau: 30, oberflaeche: 20, ausstattung: 15 };
/** Liegt innerhalb der Systemgrenze der Erstellung (Zielwert). Ausstattung nur informativ. */
export const IN_SYSTEMGRENZE = (g: Bauteilgruppe) => g !== "ausstattung";

/** Materialkatalog mit Richtwerten (Demo, vor einem Nachweis mit der aktuellen KBOB-Liste abgleichen) */
export const MATERIALIEN: Material[] = [
  { id: "rueckbau-misch", name: "Rückbau, Entsorgung gemischter Bauabfall", einheit: "m²", gwp: 6, gruppe: "rueckbau" },
  { id: "rueckbau-reuse", name: "Rückbau mit Bauteil-Wiederverwendung", einheit: "m²", gwp: 4, gruppe: "rueckbau" },
  { id: "beton-normal", name: "Normalbeton CEM II", einheit: "m³", gwp: 290, gruppe: "rohbau" },
  { id: "beton-rc", name: "Recyclingbeton CEM III/B", einheit: "m³", gwp: 205, gruppe: "rohbau" },
  { id: "fenster-hm", name: "Fenster Holz-Metall, 3-fach Isolierglas", einheit: "m²", gwp: 130, gruppe: "huelle" },
  { id: "fenster-holz", name: "Fenster Holz, 3-fach Isolierglas", einheit: "m²", gwp: 92, gruppe: "huelle" },
  { id: "blech-cns", name: "Chromstahlblech, Spenglerarbeiten", einheit: "m²", gwp: 30, gruppe: "huelle" },
  { id: "dach-eps", name: "Flachdach, EPS-Dämmung, Bitumenabdichtung", einheit: "m²", gwp: 45, gruppe: "huelle" },
  { id: "dach-mw", name: "Flachdach, Mineralwolle, Kunststoffabdichtung", einheit: "m²", gwp: 33, gruppe: "huelle" },
  { id: "abdichtung-bad", name: "Abdichtung Nasszelle (Verbundabdichtung)", einheit: "Bad", gwp: 60, gruppe: "ausbau" },
  { id: "storen-alu", name: "Lamellenstoren Aluminium", einheit: "Stk", gwp: 45, gruppe: "huelle" },
  { id: "storen-alu-rc", name: "Lamellenstoren Aluminium, hoher Recyclinganteil", einheit: "Stk", gwp: 26, gruppe: "huelle" },
  { id: "elektro", name: "Elektroinstallation je Wohnung", einheit: "Whg", gwp: 450, gruppe: "technik" },
  { id: "leuchten", name: "LED-Leuchten je Wohnung", einheit: "Whg", gwp: 120, gruppe: "technik" },
  { id: "schwachstrom", name: "Schwachstrom, Netzwerk je Wohnung", einheit: "Whg", gwp: 150, gruppe: "technik" },
  { id: "heizung-verteilung", name: "Wärmeverteilung (Leitungen, Heizkörper)", einheit: "m² EBF", gwp: 8, gruppe: "technik" },
  { id: "lueftung", name: "Lüftungsanlage je Wohnung", einheit: "Whg", gwp: 650, gruppe: "technik" },
  { id: "sanitaer-app", name: "Sanitärapparate je Set", einheit: "Set", gwp: 280, gruppe: "technik" },
  { id: "sanitaer-ltg", name: "Sanitärleitungen je Wohnung", einheit: "Whg", gwp: 420, gruppe: "technik" },
  { id: "kueche", name: "Küche, Spanplatte beschichtet", einheit: "Stk", gwp: 750, gruppe: "ausbau" },
  { id: "kueche-massiv", name: "Küche, Massivholzfronten, langlebig", einheit: "Stk", gwp: 590, gruppe: "ausbau" },
  { id: "aufzug", name: "Aufzugsanlage (Modernisierung)", einheit: "Anlage", gwp: 9500, gruppe: "technik" },
  { id: "wand-gk", name: "Trennwand Metallständer, Gipskarton doppelt", einheit: "m²", gwp: 18, gruppe: "ausbau" },
  { id: "wand-holz-lehm", name: "Trennwand Holzständer, Lehmbauplatten", einheit: "m²", gwp: 9, gruppe: "ausbau" },
  { id: "stahl", name: "Stahl, Metallbau", einheit: "t", gwp: 2400, gruppe: "ausbau" },
  { id: "stahl-rc", name: "Stahl aus Elektrostahlwerk (Recycling)", einheit: "t", gwp: 1000, gruppe: "ausbau" },
  { id: "schreiner", name: "Innentüren und Einbauschränke", einheit: "Stk", gwp: 95, gruppe: "ausbau" },
  { id: "vinyl", name: "Vinylbelag (PVC)", einheit: "m²", gwp: 14, gruppe: "oberflaeche" },
  { id: "linoleum", name: "Linoleum", einheit: "m²", gwp: 8, gruppe: "oberflaeche" },
  { id: "feinsteinzeug", name: "Feinsteinzeug inkl. Kleber", einheit: "m²", gwp: 22, gruppe: "oberflaeche" },
  { id: "feinsteinzeug-duenn", name: "Feinsteinzeug 6 mm, Grossformat", einheit: "m²", gwp: 15, gruppe: "oberflaeche" },
  { id: "akustikdecke", name: "Akustikdecke Mineralfaser", einheit: "m²", gwp: 11, gruppe: "ausbau" },
  { id: "farbe", name: "Dispersionsfarbe", einheit: "m²", gwp: 0.6, gruppe: "oberflaeche" },
  { id: "farbe-mineral", name: "Mineralfarbe (Silikat)", einheit: "m²", gwp: 0.4, gruppe: "oberflaeche" },
  { id: "moebel", name: "Möblierung neu je Wohnung", einheit: "Set", gwp: 950, gruppe: "ausstattung" },
  { id: "moebel-reuse", name: "Möblierung aufbereitet (Refurbished)", einheit: "Set", gwp: 400, gruppe: "ausstattung" },
  { id: "textilien", name: "Textilien je Wohnung", einheit: "Set", gwp: 120, gruppe: "ausstattung" },
  { id: "geraete", name: "Geräte je Wohnung", einheit: "Set", gwp: 520, gruppe: "ausstattung" },
  { id: "kleininventar", name: "Kleininventar je Wohnung", einheit: "Set", gwp: 90, gruppe: "ausstattung" }
];
export const materialFuer = (id: string) => MATERIALIEN.find(m => m.id === id);

/** Schätzung über die Kosten, wenn keine Menge vorliegt: kg CO₂-eq je CHF netto (Demo-Kennwert) */
export const KOSTEN_KENNWERT = 0.05;

export interface Zuordnung { material: string; menge: number; alternative?: string; }

/** Zuordnung der Referenz-BKP zu Material und Menge (Demo-Mengen aus dem Gebäudemodell und Raumbuch) */
export const ZUORDNUNG_REFERENZ: Record<string, Zuordnung> = {
  "112": { material: "rueckbau-misch", menge: 2150, alternative: "rueckbau-reuse" },
  "211": { material: "beton-normal", menge: 85, alternative: "beton-rc" },
  "221": { material: "fenster-hm", menge: 110, alternative: "fenster-holz" },
  "222": { material: "blech-cns", menge: 140 },
  "224": { material: "dach-eps", menge: 720, alternative: "dach-mw" },
  "225": { material: "abdichtung-bad", menge: 28 },
  "228": { material: "storen-alu", menge: 96, alternative: "storen-alu-rc" },
  "232": { material: "elektro", menge: 28 },
  "233": { material: "leuchten", menge: 28 },
  "236": { material: "schwachstrom", menge: 28 },
  "242": { material: "heizung-verteilung", menge: 2150 },
  "244": { material: "lueftung", menge: 28 },
  "251": { material: "sanitaer-app", menge: 28 },
  "254": { material: "sanitaer-ltg", menge: 28 },
  "258": { material: "kueche", menge: 28, alternative: "kueche-massiv" },
  "261": { material: "aufzug", menge: 1 },
  "271": { material: "wand-gk", menge: 1180, alternative: "wand-holz-lehm" },
  "272": { material: "stahl", menge: 4.5, alternative: "stahl-rc" },
  "273": { material: "schreiner", menge: 90 },
  "281": { material: "vinyl", menge: 1640, alternative: "linoleum" },
  "282": { material: "feinsteinzeug", menge: 610, alternative: "feinsteinzeug-duenn" },
  "283": { material: "akustikdecke", menge: 420 },
  "285": { material: "farbe", menge: 5900, alternative: "farbe-mineral" },
  "90": { material: "moebel", menge: 28, alternative: "moebel-reuse" },
  "92": { material: "textilien", menge: 28 },
  "93": { material: "geraete", menge: 28 },
  "94": { material: "kleininventar", menge: 28 }
};

/** Bauteilgruppe für Pakete ohne Zuordnung, aus der BKP-Hauptgruppe */
export function gruppeAusBkp(k: string): Bauteilgruppe {
  if (k.startsWith("9")) return "ausstattung";
  if (k.startsWith("11")) return "rueckbau";
  if (k.startsWith("1")) return "baustelle";
  if (k.startsWith("21")) return "rohbau";
  if (k.startsWith("22")) return "huelle";
  if (/^2[3-6]/.test(k)) return "technik";
  if (k.startsWith("28")) return "oberflaeche";
  return "ausbau";
}

export type Energietraeger = "waermepumpe" | "fernwaerme" | "gas" | "oel" | "holz";
/** kg CO₂-eq je kWh Endenergie (Richtwerte in der Grössenordnung KBOB; Fernwärme stark vom Netz abhängig) */
export const ENERGIE_FAKTOR: Record<Energietraeger | "strom", number> = { strom: 0.125, waermepumpe: 0.125, fernwaerme: 0.08, gas: 0.228, oel: 0.301, holz: 0.03 };
/** Jahresarbeitszahl bzw. Nutzungsgrad je Energieträger */
export const NUTZUNGSGRAD: Record<Energietraeger, number> = { waermepumpe: 3.2, fernwaerme: 0.95, gas: 0.92, oel: 0.88, holz: 0.85 };

export type NachweisStatus = "offen" | "arbeit" | "erledigt";

export interface NachhaltigkeitDaten {
  /** Zielwert THGE Erstellung in kg CO₂-eq je m² EBF und Jahr (Projektvorgabe) */
  ziel_kg_m2a: number;
  /** Energiebezugsfläche in m² (Standard: Geschossfläche des Projekts) */
  ebf?: number;
  betrieb: { energietraeger: Energietraeger; waerme_kwh_m2a: number; strom_kwh_m2a: number; pv_kwh_a: number };
  /** gewählte Variante je BKP */
  varianten: Record<string, "standard" | "alternative">;
  /** abweichende Mengen je BKP */
  mengen: Record<string, number>;
  /** Nachweise je Label: aktiv und Stand je Punkt */
  nachweise: Record<string, { aktiv: boolean; punkte: Record<string, NachweisStatus> }>;
}

export interface Co2Zeile {
  k: string; n: string;
  gruppe: Bauteilgruppe;
  material: Material | null;
  menge: number | null;
  /** Herkunft: Menge × Faktor oder Schätzung aus den Kosten */
  quelle: "menge" | "kosten";
  variante: "standard" | "alternative";
  /** Tonnen CO₂-eq (gewählte Variante) */
  t: number;
  /** kg CO₂-eq je m² EBF und Jahr (amortisiert) */
  kg_m2a: number;
  alternative: { material: Material; t: number; ersparnis_t: number } | null;
  inSystemgrenze: boolean;
}

export interface Co2Bilanz {
  zeilen: Co2Zeile[];
  ebf: number;
  /** Tonnen CO₂-eq innerhalb der Systemgrenze */
  total_t: number;
  /** Ausstattung (informativ) */
  ausstattung_t: number;
  kg_m2: number;
  kg_m2a: number;
  ziel_kg_m2a: number;
  /** Mögliche Einsparung mit allen noch nicht gewählten Alternativen (Tonnen) */
  potenzial_t: number;
  potenzial_kg_m2a: number;
  betrieb_kg_m2a: number;
  /** Anteil der Zeilen mit Mengen statt Kostenschätzung */
  mengenanteil: number;
  gruppen: { gruppe: Bauteilgruppe; t: number }[];
}

export function standardNachhaltigkeit(gf: number): NachhaltigkeitDaten {
  return {
    ziel_kg_m2a: 5,
    ebf: gf || undefined,
    betrieb: { energietraeger: "waermepumpe", waerme_kwh_m2a: 40, strom_kwh_m2a: 25, pv_kwh_a: 0 },
    varianten: {}, mengen: {},
    nachweise: Object.fromEntries(NACHWEISE.map(n => [n.id, { aktiv: n.standard, punkte: {} }]))
  };
}

/** Betriebsemissionen in kg CO₂-eq je m² EBF und Jahr (Wärme und Strom, abzüglich eigener PV-Strom) */
export function betriebKgM2a(b: NachhaltigkeitDaten["betrieb"], ebf: number): number {
  if (!ebf) return 0;
  const waerme = (b.waerme_kwh_m2a / NUTZUNGSGRAD[b.energietraeger]) * ENERGIE_FAKTOR[b.energietraeger];
  const strom = Math.max(0, b.strom_kwh_m2a - b.pv_kwh_a / ebf) * ENERGIE_FAKTOR.strom;
  return waerme + strom;
}

export function co2Bilanz(P: Paket[], d: NachhaltigkeitDaten, gf: number, zuordnung: Record<string, Zuordnung> = ZUORDNUNG_REFERENZ): Co2Bilanz {
  const ebf = d.ebf && d.ebf > 0 ? d.ebf : gf || 1;
  const zeilen: Co2Zeile[] = P.map(p => {
    const z = zuordnung[p.k];
    const mat = z ? materialFuer(z.material) ?? null : null;
    const alt = z?.alternative ? materialFuer(z.alternative) ?? null : null;
    const gruppe = mat?.gruppe ?? gruppeAusBkp(p.k);
    const variante = alt && d.varianten[p.k] === "alternative" ? "alternative" : "standard";
    const menge = mat ? (d.mengen[p.k] ?? z!.menge) : null;
    const tStd = mat && menge != null ? (menge * mat.gwp) / 1000 : (p.o || p.b) * KOSTEN_KENNWERT / 1000;
    const tAlt = alt && menge != null ? (menge * alt.gwp) / 1000 : null;
    const t = variante === "alternative" && tAlt != null ? tAlt : tStd;
    return {
      k: p.k, n: p.n, gruppe, material: variante === "alternative" && alt ? alt : mat, menge, quelle: mat ? "menge" : "kosten", variante, t,
      kg_m2a: (t * 1000) / ebf / AMORTISATION[gruppe],
      alternative: alt && tAlt != null ? { material: variante === "alternative" ? mat! : alt, t: variante === "alternative" ? tStd : tAlt, ersparnis_t: tStd - tAlt } : null,
      inSystemgrenze: IN_SYSTEMGRENZE(gruppe)
    };
  });
  const innen = zeilen.filter(z => z.inSystemgrenze);
  const total_t = innen.reduce((a, z) => a + z.t, 0);
  const kg_m2a = innen.reduce((a, z) => a + z.kg_m2a, 0);
  const offen = innen.filter(z => z.alternative && z.variante === "standard");
  const potenzial_t = offen.reduce((a, z) => a + z.alternative!.ersparnis_t, 0);
  const potenzial_kg_m2a = offen.reduce((a, z) => a + (z.alternative!.ersparnis_t * 1000) / ebf / AMORTISATION[z.gruppe], 0);
  const gruppen = new Map<Bauteilgruppe, number>();
  for (const z of zeilen) gruppen.set(z.gruppe, (gruppen.get(z.gruppe) ?? 0) + z.t);
  return {
    zeilen, ebf, total_t, ausstattung_t: zeilen.filter(z => !z.inSystemgrenze).reduce((a, z) => a + z.t, 0),
    kg_m2: (total_t * 1000) / ebf, kg_m2a, ziel_kg_m2a: d.ziel_kg_m2a, potenzial_t, potenzial_kg_m2a,
    betrieb_kg_m2a: betriebKgM2a(d.betrieb, ebf),
    mengenanteil: zeilen.length ? zeilen.filter(z => z.quelle === "menge").length / zeilen.length : 0,
    gruppen: [...gruppen].map(([gruppe, t]) => ({ gruppe, t })).sort((a, b) => b.t - a.t)
  };
}

/* ---------- Nachweise ---------- */

export interface Nachweis { id: string; name: string; beschreibung: string; standard: boolean; punkte: { id: string; text: string; wer: string }[]; }

export const NACHWEISE: Nachweis[] = [
  { id: "minergie", name: "Minergie (Modernisierung)", beschreibung: "Komfort, Effizienz und Klimaschutz; seit 2023 mit Grenzwert für die Treibhausgasemissionen der Erstellung.", standard: true, punkte: [
    { id: "antrag", text: "Antrag bei der Zertifizierungsstelle eingereicht", wer: "Fachplanung Energie" },
    { id: "energie", text: "Energienachweis (Heizwärmebedarf, gewichtete Energiekennzahl)", wer: "Fachplanung Energie" },
    { id: "thge", text: "Treibhausgasemissionen der Erstellung berechnet", wer: "Fachplanung Energie" },
    { id: "lueftung", text: "Lüftungskonzept mit kontrolliertem Luftwechsel", wer: "HLK-Planung" },
    { id: "provisorisch", text: "Provisorisches Zertifikat erhalten", wer: "Bauherrschaft" },
    { id: "definitiv", text: "Definitives Zertifikat nach Bauabschluss", wer: "Bauherrschaft" }
  ] },
  { id: "minergie_eco", name: "Minergie-ECO", beschreibung: "Zusatz für Gesundheit und Bauökologie.", standard: false, punkte: [
    { id: "ausschreibung", text: "ECO-Vorgaben in den Ausschreibungen (Devis) verankert", wer: "Einkauf" },
    { id: "materialien", text: "Ausschlusskriterien Materialien geprüft", wer: "Bauleitung" },
    { id: "innenraum", text: "Innenraumluftmessung (Formaldehyd, TVOC) nach Fertigstellung", wer: "Fachplanung Energie" }
  ] },
  { id: "snbs", name: "SNBS Hochbau", beschreibung: "Standard Nachhaltiges Bauen Schweiz: Gesellschaft, Wirtschaft, Umwelt.", standard: false, punkte: [
    { id: "vorpruefung", text: "Vorprüfung abgeschlossen", wer: "Bauherrschaft" },
    { id: "umwelt", text: "Kriterien Umwelt (Emissionen Erstellung und Betrieb) belegt", wer: "Fachplanung Energie" },
    { id: "wirtschaft", text: "Lebenszykluskosten und Werterhalt belegt", wer: "Bauherrschaft" },
    { id: "gesellschaft", text: "Nutzung, Zugänglichkeit und Wohlbefinden belegt", wer: "Architektur" },
    { id: "zertifikat", text: "Zertifikat erhalten", wer: "Bauherrschaft" }
  ] },
  { id: "geak", name: "GEAK Plus", beschreibung: "Gebäudeenergieausweis der Kantone nach der Sanierung.", standard: true, punkte: [
    { id: "experte", text: "GEAK-Expertin oder -Experte beauftragt", wer: "Bauherrschaft" },
    { id: "ausweis", text: "Ausweis nach Sanierung ausgestellt", wer: "GEAK-Experte" }
  ] },
  { id: "esg", name: "ESG-Bericht für Investoren", beschreibung: "Kennzahlen für Investoren und Banken, z. B. für AMAS-Umweltkennzahlen, REIDA oder GRESB.", standard: true, punkte: [
    { id: "erstellung", text: "Emissionen der Erstellung ausgewiesen", wer: "Voss AI" },
    { id: "betrieb", text: "Betriebsemissionen und Energiekennzahlen ausgewiesen", wer: "Fachplanung Energie" },
    { id: "label", text: "Stand der Zertifikate dokumentiert", wer: "Bauherrschaft" },
    { id: "freigabe", text: "Bericht durch die Bauherrschaft freigegeben", wer: "Bauherrschaft" }
  ] }
];

/** Fortschritt der aktiven Nachweise (0 bis 1) */
export function nachweisStand(d: NachhaltigkeitDaten) {
  return NACHWEISE.filter(n => d.nachweise[n.id]?.aktiv).map(n => {
    const s = d.nachweise[n.id]!.punkte;
    const erledigt = n.punkte.filter(p => s[p.id] === "erledigt").length, arbeit = n.punkte.filter(p => s[p.id] === "arbeit").length;
    return { id: n.id, name: n.name, erledigt, arbeit, gesamt: n.punkte.length, anteil: n.punkte.length ? (erledigt + arbeit * 0.5) / n.punkte.length : 1 };
  });
}

/** Demo-Stand: Minergie in Arbeit, ESG teilweise, einige Alternativen gewählt */
export function demoNachhaltigkeit(gf: number): NachhaltigkeitDaten {
  const d = standardNachhaltigkeit(gf);
  d.varianten = { "211": "alternative", "281": "alternative", "285": "alternative" };
  d.nachweise.minergie!.punkte = { antrag: "erledigt", energie: "erledigt", thge: "arbeit", lueftung: "erledigt", provisorisch: "arbeit" };
  d.nachweise.geak!.punkte = { experte: "erledigt" };
  d.nachweise.esg!.punkte = { erstellung: "erledigt", betrieb: "arbeit" };
  return d;
}
