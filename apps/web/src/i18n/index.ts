/**
 * Mehrsprachigkeit: Deutsch (Standard), Französisch, Italienisch, Englisch.
 * Der deutsche Text ist zugleich der Schlüssel: tr("Bestellen bis KW {kw}", { kw: 12 }).
 * Fehlt eine Übersetzung, erscheint der deutsche Text (nie ein leerer Platz).
 * Schweizer Fachbegriffe: BKP heisst auf Französisch CFC, auf Italienisch CCC; SIA-Normen bleiben gleich.
 */
import en from "./en";
import fr from "./fr";
import it from "./it";
import { PRUEFUNG } from "./pruefung";
import { FINANZIERUNG } from "./finanzierung";
import { PLANUNG } from "./planung";

export type Sprache = "de" | "fr" | "it" | "en";
export const SPRACHEN: { code: Sprache; kurz: string; name: string }[] = [
  { code: "de", kurz: "DE", name: "Deutsch" },
  { code: "fr", kurz: "FR", name: "Français" },
  { code: "it", kurz: "IT", name: "Italiano" },
  { code: "en", kurz: "EN", name: "English" }
];
export const WOERTERBUCH: Record<Exclude<Sprache, "de">, Record<string, string>> = { fr: { ...fr, ...PRUEFUNG.fr, ...FINANZIERUNG.fr, ...PLANUNG.fr }, it: { ...it, ...PRUEFUNG.it, ...FINANZIERUNG.it, ...PLANUNG.it }, en: { ...en, ...PRUEFUNG.en, ...FINANZIERUNG.en, ...PLANUNG.en } };

const SCHLUESSEL = "voss.sprache";
const gueltig = (s: unknown): s is Sprache => typeof s === "string" && ["de", "fr", "it", "en"].includes(s);

/** Sprache aus Adresse (?lang=fr), gespeicherter Wahl oder Browser/Gerät; sonst Deutsch. */
export function erkenneSprache(): Sprache {
  try {
    const q = /[?&]lang=([a-z]{2})/i.exec(location.search + location.hash)?.[1]?.toLowerCase();
    if (gueltig(q)) { localStorage.setItem(SCHLUESSEL, q); return q; }
    const s = localStorage.getItem(SCHLUESSEL);
    if (gueltig(s)) return s;
  } catch { /* kein Speicher (z. B. gesperrt) */ }
  for (const l of (typeof navigator !== "undefined" ? navigator.languages ?? [navigator.language] : [])) {
    const c = String(l).slice(0, 2).toLowerCase();
    if (gueltig(c)) return c;
  }
  return "de";
}

let aktuell: Sprache = typeof window !== "undefined" ? erkenneSprache() : "de";
export const sprache = (): Sprache => aktuell;
/** Gebietsschema für Zahlen und Daten, immer Schweiz (Tausendertrennung, Datumsformat) */
export const loc = (): string => `${aktuell}-CH`;

/** Sprache wechseln: wird gespeichert, die Seite lädt in der neuen Sprache neu. */
export function setzeSprache(s: Sprache, neuLaden = true) {
  if (!gueltig(s)) return;
  try { localStorage.setItem(SCHLUESSEL, s); } catch { /* ohne Speicher gilt die Wahl nur bis zum Neuladen */ }
  aktuell = s;
  document.documentElement.lang = s;
  if (neuLaden) {
    // ?lang=… aus der Adresse entfernen, sonst gewinnt beim Neuladen wieder die alte Sprache
    const h = location.hash.replace(/([?&])lang=[a-z]{2}&?/i, "$1").replace(/[?&]$/, "");
    history.replaceState(null, "", location.pathname + location.search.replace(/([?&])lang=[a-z]{2}&?/i, "$1").replace(/[?&]$/, "") + h);
    location.reload();
  }
}
/** Nur für Tests */
export function _setzeFuerTest(s: Sprache) { aktuell = s; }

const fuelle = (s: string, p?: Record<string, unknown>) => (p ? s.replace(/\{(\w+)\}/g, (m, k) => (k in p ? String(p[k]) : m)) : s);

/** Übersetzt einen deutschen Text. Platzhalter {name} werden aus p ersetzt. */
export function tr(de: string, p?: Record<string, unknown>): string {
  if (aktuell === "de") return fuelle(de, p);
  return fuelle(WOERTERBUCH[aktuell][de] ?? de, p);
}

/**
 * Texte, die fertig aus Server oder Fachlogik kommen (Fehlermeldungen, Hinweise im Preisspiegel):
 * exakter Treffer im Wörterbuch, sonst Abgleich mit den Mustern unten.
 */
const MUSTER = [
  "Stufe {s}: Entscheid nur durch {wer} oder höher",
  "Stufe {s}: Entscheid nur durch {wer}",
  "Das monatliche KI-Budget von USD {b} ist aufgebraucht.",
  "Einheitspreis {p} % unter Median: Spekulationsverdacht, Mengenrisiko prüfen",
  "Einheitspreis {p} % über Median: Kalkulation erfragen",
  "BKP-Nummer fehlt oder ungültig („{k}“)",
  "BKP {k} kommt mehrfach vor",
  "BKP {k}: Bezeichnung fehlt",
  "BKP {k}: Budget fehlt oder ist keine positive Zahl",
  "Fehler {n}",
  "{n} Betreibung(en) in den letzten 24 Monaten"
];
const MUSTER_RE = MUSTER.map(m => {
  const namen: string[] = [];
  const re = new RegExp("^" + m.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{(\w+)\}/g, (_, n) => { namen.push(n); return "(.+?)"; }) + "$");
  return { m, re, namen };
});
export function trText(s: string): string {
  if (aktuell === "de" || !s) return s;
  const d = WOERTERBUCH[aktuell];
  if (d[s]) return d[s]!;
  for (const x of MUSTER_RE) {
    const r = x.re.exec(s);
    if (r) return tr(x.m, Object.fromEntries(x.namen.map((n, i) => [n, n === "wer" ? trText(r[i + 1]!) : r[i + 1]])));
  }
  return s;
}

/** Name der Sprache für Anweisungen an die KI */
export const SPRACHE_KI: Record<Sprache, string> = { de: "Deutsch (Schweiz, ohne ß)", fr: "Französisch (Schweiz)", it: "Italienisch (Schweiz)", en: "Englisch" };

/** Sprachumschalter (DE · FR · IT · EN) */
export const umschalterHTML = (id = "lang", klasse = "seg") =>
  `<div class="${klasse}" id="${id}" role="group" aria-label="${tr("Sprache")}">${SPRACHEN.map(s => `<button type="button" data-l="${s.code}" class="${s.code === aktuell ? "on" : ""}" title="${s.name}" lang="${s.code}">${s.kurz}</button>`).join("")}</div>`;

/** Dezimaltrennzeichen: Komma in DE/FR/IT, Punkt in EN */
export const dez = (): string => (aktuell === "en" ? "." : ",");

// Projektabwicklung (Nachträge, Rechnungen, Versicherungen): eigene Datei, ins Wörterbuch übernommen
import { ABWICKLUNG } from "./abwicklung";
for (const s of ["fr", "it", "en"] as const) Object.assign(WOERTERBUCH[s], ABWICKLUNG[s]);

// Nachhaltigkeit und Übergabe: eigene Wörterbuchdatei, vorhandene Übersetzungen haben Vorrang
import { ABSCHLUSS } from "./abschluss";
for (const s of ["fr", "it", "en"] as const) WOERTERBUCH[s] = { ...ABSCHLUSS[s], ...WOERTERBUCH[s] };
