/**
 * Fiktive Bauphase des Referenzprojekts (Umnutzung Bürogebäude in 28 Business-Apartments):
 * Baubeginn KW 9/2027, Stichtag Mittwoch 16. Juni 2027 (KW 24). Werkverträge mit Unternehmern aus der
 * fiktiven Bieterliste, Bautagebuch mit Wetter, Personal, Leistungsstand und Fotos, Mängel aus Abnahmen
 * und Begehungen, Termine. Alles synthetisch, deterministisch (gleiche Daten bei jedem Aufruf).
 */
import scenario from "./reference/scenario.json" with { type: "json" };
import { plusKalendertage, sollProzent, type Baustelle, type Mangel, type Tagebucheintrag, type Termin, type Werkvertrag, type Wetter } from "./baustelle.js";

export const DEMO_STICHTAG = "2027-06-16";

const P = (scenario as { P: { k: string; n: string; o: number }[] }).P;
const paket = (k: string) => P.find(p => p.k === k)!;

type V = [bkp: string, unternehmer: string, beginn: string, ende: string, extra?: Partial<Werkvertrag>];
const VERTRAEGE: V[] = [
  ["13", "Fenrik Bauservice AG", "2027-03-01", "2027-09-17"],
  ["112", "Alvero Rückbau AG", "2027-03-01", "2027-03-26", { vollendungAm: "2027-03-26", abnahmeAm: "2027-04-06", abnahmeNotiz: "Abgenommen ohne Mängel. Entsorgungsnachweise vollständig.", buergschaftBetrag: 10940, strafeProTag: 300, strafeMaxProzent: 10 }],
  ["211", "Kerran Bau AG", "2027-03-15", "2027-05-21", { vollendungAm: "2027-05-28", strafeProTag: 800, strafeMaxProzent: 10 }],
  ["254", "Wendal Sanitär AG", "2027-03-29", "2027-07-16", { strafeProTag: 400, strafeMaxProzent: 8 }],
  ["224", "Brenta Gebäudehülle AG", "2027-04-05", "2027-05-14", { vollendungAm: "2027-05-14", abnahmeAm: "2027-05-25", abnahmeNotiz: "Abgenommen mit zwei Mängeln (Protokoll 224-01).", buergschaftBetrag: 14980, strafeProTag: 500, strafeMaxProzent: 10 }],
  ["232", "Quarnet Elektro AG", "2027-04-05", "2027-08-27", { strafeProTag: 600, strafeMaxProzent: 10 }],
  ["242", "Helvara Haustechnik AG", "2027-04-05", "2027-07-30", { strafeProTag: 400, strafeMaxProzent: 10 }],
  ["244", "Montrel Haustechnik AG", "2027-04-19", "2027-08-13", { strafeProTag: 500, strafeMaxProzent: 10 }],
  ["221", "Pradella Gebäudehülle AG", "2027-05-03", "2027-06-18", { strafeProTag: 500, strafeMaxProzent: 10 }],
  ["271", "Norvik Innenausbau AG", "2027-05-10", "2027-07-30", { strafeProTag: 300, strafeMaxProzent: 10 }],
  ["225", "Galvos Gebäudehülle AG", "2027-05-31", "2027-07-02"],
  ["261", "Iseltal Lifttechnik AG", "2027-06-28", "2027-08-27", { strafeProTag: 400, strafeMaxProzent: 10 }]
];

/** Tempo je Gewerk im Vergleich zum Plan (1 = im Plan) */
const TEMPO: Record<string, number> = { "221": 0.74, "244": 0.86, "254": 1.08, "232": 0.97, "271": 0.94, "211": 0.93 };

const ARBEITEN: Record<string, string> = {
  "13": "Baustelleneinrichtung unterhalten, Bauzaun und Zugänge kontrolliert",
  "112": "Rückbau Büroausbau, Trennwände und Doppelböden entfernt, Material getrennt entsorgt",
  "211": "Durchbrüche für Steigzonen gespitzt, Schächte geschalt und betoniert",
  "254": "Sanitärleitungen in den Steigzonen montiert, Druckprobe vorbereitet",
  "224": "Flachdach abgedichtet, Dämmung verlegt, Dachrand ausgebildet",
  "232": "Elektrorohre und Kabelkanäle in den Wohnungen verlegt",
  "242": "Heizungsverteiler montiert, Bodenheizung in den Wohnungen verlegt",
  "244": "Lüftungskanäle und Abluftventilatoren in den Bädern montiert",
  "221": "Alte Fenster ausgebaut, neue Fenster versetzt und angeschlagen",
  "271": "Ständerwände gestellt und beplankt, Installationswände vorbereitet",
  "225": "Abdichtung der Nasszellen aufgetragen, Dichtbänder eingelegt"
};

/** Kleiner deterministischer Zufall (gleiche Demo bei jedem Start) */
function zufall(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }

const WETTER_FOLGE: Wetter[] = ["sonnig", "bewoelkt", "sonnig", "regen", "bewoelkt", "sonnig", "sonnig", "regen", "bewoelkt", "sonnig", "sturm", "bewoelkt", "sonnig"];

export function demoBaustelle(): Baustelle {
  const vertraege: Werkvertrag[] = VERTRAEGE.map(([bkp, unternehmer, beginn, ende, extra]) => ({
    bkp, bezeichnung: paket(bkp).n, unternehmer, werkpreis: paket(bkp).o, beginn, ende, ...extra
  }));
  const rnd = zufall(24);
  const tage: string[] = [];
  // Wöchentlich (Freitag) seit Baubeginn, ab KW 22 jeden Arbeitstag
  for (let d = "2027-03-05"; d < "2027-05-31"; d = plusKalendertage(d, 7)) tage.push(d);
  for (let d = "2027-05-31"; d <= DEMO_STICHTAG; d = plusKalendertage(d, 1)) { const wt = new Date(d + "T00:00:00Z").getUTCDay(); if (wt >= 1 && wt <= 5) tage.push(d); }
  const tagebuch: Tagebucheintrag[] = tage.map((datum, i) => {
    const aktiv = vertraege.filter(v => v.beginn <= datum && (v.vollendungAm ?? v.ende) >= datum && !(v.abnahmeAm && v.abnahmeAm <= datum));
    const monat = Number(datum.slice(5, 7)), basis = monat <= 3 ? 4 : monat === 4 ? 9 : monat === 5 ? 14 : 18;
    const wetter = monat === 3 && i % 4 === 1 ? "frost" : WETTER_FOLGE[i % WETTER_FOLGE.length]!;
    const tmin = basis - 4 + Math.round(rnd() * 3) - (wetter === "frost" ? 6 : 0), tmax = tmin + 6 + Math.round(rnd() * 6) - (wetter === "regen" ? 3 : 0);
    const woechentlich = datum < "2027-05-31" || new Date(datum + "T00:00:00Z").getUTCDay() === 5 || datum === "2027-06-14";
    const fortschritt = woechentlich ? aktiv.map(v => {
      const fertig = v.vollendungAm && datum >= v.vollendungAm;
      return { bkp: v.bkp, prozent: fertig ? 100 : Math.min(datum >= v.ende ? 99 : 98, Math.round(sollProzent(v, datum) * (TEMPO[v.bkp] ?? 1))) };
    }).filter(x => x.prozent > 0) : [];
    const haupt = aktiv.filter(v => v.bkp !== "13").slice(-3);
    const behinderung = datum === "2027-06-10" ? "Sturmböen ab 10 Uhr: Kranarbeiten eingestellt, Fenstermontage Fassade Nord unterbrochen (4 Stunden)."
      : datum === "2027-04-16" ? "Lieferung Heizungsverteiler um eine Woche verschoben (Lieferant). Montage der Verteiler verschiebt sich entsprechend." : "";
    const besonderes = datum === "2027-06-14" ? "Bauherrensitzung: Musterwohnung 2.04 besichtigt, Farbkonzept freigegeben."
      : datum === "2027-06-03" ? "Fensterlieferung Fassade Süd unvollständig: 14 von 22 Elementen geliefert. Restlieferung angekündigt für KW 24."
      : datum === "2027-05-25" ? "Abnahme Flachdach mit Bauherrschaft und Unternehmer: zwei Mängel protokolliert."
      : datum === "2027-04-06" ? "Abnahme Rückbau ohne Mängel." : "";
    return {
      id: `tb-${datum}`, datum, wetter, tmin, tmax,
      personal: aktiv.map(v => ({ firma: v.unternehmer, bkp: v.bkp, anzahl: v.bkp === "13" ? 1 : 2 + Math.floor(rnd() * 6) })),
      arbeiten: haupt.map(v => ARBEITEN[v.bkp]).filter(Boolean).join(". ") + (haupt.length ? "." : "Baustelleneinrichtung unterhalten, Bauzaun und Zugänge kontrolliert."),
      besonderes, behinderung, fortschritt,
      fotos: datum >= "2027-06-07" || datum === "2027-05-25" ? haupt.slice(0, 2).map((v, j) => ({ id: `demo-${datum}-${j}`, titel: v.bezeichnung, bkp: v.bkp })) : [],
      verfasser: "Bruno Baumann (Bauleitung)", erstellt_am: `${datum}T17:${String(10 + (i % 40)).padStart(2, "0")}:00Z`, nachtraege: []
    };
  });
  const tb = tagebuch.find(e => e.datum === "2027-06-10");
  if (tb) tb.nachtraege.push({ text: "Unternehmer Fenster hat Behinderung schriftlich angezeigt (Mail vom 11.06.).", verfasser: "Bruno Baumann (Bauleitung)", zeit: "2027-06-11T08:05:00Z" });

  const M = (nr: number, bkp: string, titel: string, beschreibung: string, ort: string, quelle: Mangel["quelle"], schwere: Mangel["schwere"], entdeckt_am: string, frist: string, rest: Partial<Mangel> = {}): Mangel =>
    ({ id: `m-${nr}`, nr, bkp, titel, beschreibung, ort, quelle, schwere, entdeckt_am, frist, status: "offen", fotos: [], verlauf: [], ...rest });
  const maengel: Mangel[] = [
    M(1, "224", "Dachrand undicht", "Wasserflecken an der Decke unter dem Dachrand nach Regen", "Dach, Ecke Nord-Ost", "abnahme", "erheblich", "2027-05-25", "2027-06-11", { geruegt_am: "2027-05-25", fotos: [{ id: "demo-m-1", titel: "Dachrand undicht", bkp: "224" }] }),
    M(2, "224", "Notüberlauf fehlt", "Notüberlauf beim Flachdach gemäss Plan nicht ausgeführt", "Dach, Achse C", "abnahme", "wesentlich", "2027-05-25", "2027-06-25", { geruegt_am: "2027-05-25" }),
    M(3, "211", "Durchbruch zu klein", "Durchbruch Steigzone 3 um 5 cm zu klein, Lüftungskanal passt nicht", "3. OG, Steigzone 3", "begehung", "erheblich", "2027-06-02", "2027-06-16", { fotos: [{ id: "demo-m-3", titel: "Durchbruch zu klein", bkp: "211" }] }),
    M(4, "211", "Abplatzung Betonkante", "Abplatzung an der Kante Schachtwand", "1. OG, Steigzone 1", "begehung", "gering", "2027-06-02", "2027-06-30"),
    M(5, "221", "Fensterflügel klemmt", "Flügel schliesst nicht vollständig, Beschlag einstellen", "2. OG, Whg 2.04, Zimmer", "begehung", "gering", "2027-06-09", "2027-06-23", { status: "behoben", behoben_am: "2027-06-15", verlauf: [{ text: "Beschlag eingestellt, Bauleitung bitte prüfen.", verfasser: "Pradella Gebäudehülle AG", zeit: "2027-06-15T14:20:00Z" }] }),
    M(6, "221", "Glas zerkratzt", "Kratzer im Isolierglas, Element ersetzen", "1. OG, Whg 1.07, Wohnen", "begehung", "erheblich", "2027-06-09", "2027-06-30"),
    M(7, "254", "Leitung nicht gedämmt", "Warmwasserleitung im Schacht auf 2 m ohne Dämmung", "4. OG, Steigzone 2", "begehung", "erheblich", "2027-06-07", "2027-06-21", { status: "bestritten", verlauf: [{ text: "Unternehmer: Dämmung folgt nach Druckprobe, kein Mangel.", verfasser: "Wendal Sanitär AG", zeit: "2027-06-08T09:30:00Z" }] }),
    M(8, "112", "Restanker in Decke", "Alte Deckenanker nicht vollständig entfernt", "EG, Eingangshalle", "garantie", "gering", "2027-05-04", "2027-05-31", { status: "erledigt", geruegt_am: "2027-05-05", behoben_am: "2027-05-20", erledigt_am: "2027-05-21" }),
    M(9, "112", "Bodenkleber nicht entfernt", "Kleberreste auf Rohboden behindern Unterlagsboden", "2. OG, Korridor", "garantie", "erheblich", "2027-06-01", "2027-06-18")
  ];
  const termine: Termin[] = [
    { id: "t-1", titel: "Bauherrensitzung", datum: "2027-06-21", art: "sitzung", erledigt: false, notiz: "Traktanden: Terminplan Fenster, Musterwohnung" },
    { id: "t-2", titel: "Druckprobe Sanitärleitungen", datum: "2027-06-24", art: "termin", bkp: "254", erledigt: false, notiz: "Protokoll an Bauleitung" },
    { id: "t-3", titel: "Start Aufzugsmontage", datum: "2027-06-28", art: "termin", bkp: "261", erledigt: false, notiz: "Schacht freigeben, Gerüst entfernen" },
    { id: "t-4", titel: "Brandschutzabnahme Steigzonen", datum: "2027-07-08", art: "abnahme", erledigt: false, notiz: "Feuerpolizei, Abschottungen fertig" },
    { id: "t-5", titel: "Gerüstkontrolle (SUVA)", datum: "2027-06-04", art: "frist", erledigt: true, notiz: "" }
  ];
  return { stichtag: DEMO_STICHTAG, vertraege, tagebuch, maengel, termine };
}
