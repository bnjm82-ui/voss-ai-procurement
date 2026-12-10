/**
 * "Frag das Projekt": Fragen in Alltagssprache an die Projektdaten.
 * Jede Antwort zeigt, wie sie zustande kam (Rechenweg) und woher die Zahlen stammen (Quellen mit Link).
 * In der Demo werden die Antworten aus den Projektdaten berechnet. Im Serverbetrieb mit KI-Zugang beantwortet Claude die Frage
 * aus den Projektdaten des Servers; fällt die KI aus, rechnet die Oberfläche die Antwort wie in der Demo selbst. Entschieden wird immer durch Menschen.
 */
import { ico } from "./icons";
import { HEUTE, VD, VE, esc, fmt, lage, mittelabfluss } from "./kennzahlen";
import { tr } from "../i18n";

const BKP = (k: unknown) => tr("BKP {k}", { k });

type Quelle = [string, string];
interface Antwort { a: string; why: string[]; q: Quelle[]; conf: number; acts?: Quelle[]; von?: string }

/** Antwort der KI auf dem Server (POST /api/projekte/:pid/frage) */
export interface ServerAntwort { antwort: string; rechenweg: string[]; quellen: { art: string; bkp: string | null; titel: string }[]; sicherheit: number; modell: string }
type ServerFrage = (frage: string) => Promise<ServerAntwort>;
let serverFrage: ServerFrage | null = null;
/** Im Serverbetrieb mit aktiver KI gesetzt: Fragen gehen an Claude, mit Rückfall auf die berechneten Antworten. */
export function setzeServerFrage(f: ServerFrage | null) { serverFrage = f; }

const ZIEL: Record<string, (bkp: string | null) => string> = {
  paket: k => k ? `flow?k=${k}&s=1&ran=1` : "port", freigabe: k => k ? `flow?k=${k}&s=2&ran=1` : "kpi",
  portfolio: () => "port", mittelabfluss: () => "home?rolle=investor", regelwerk: () => "kpi", modell: () => "bim"
};
/** Text der KI sicher darstellen: alles escapen, nur **fett** und Zeilenumbrüche übernehmen. */
const ausKi = (t: string) => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n+/g, "<br>");

function vonServer(r: ServerAntwort): Antwort {
  const q = new Map<string, string>();
  for (const x of r.quellen) { const z = (ZIEL[x.art] ?? ZIEL.portfolio!)(x.bkp); if (!q.has(z)) q.set(z, x.titel); }
  const frei = r.quellen.find(x => x.art === "freigabe" && x.bkp);
  return { a: ausKi(r.antwort), why: r.rechenweg, q: [...q].slice(0, 5), conf: r.sicherheit, acts: frei ? [[`flow?k=${frei.bkp}&s=2&ran=1`, tr("BKP {k} zur Freigabe", { k: frei.bkp })]] : [], von: `Claude (${r.modell})` };
}

const VORSCHLAEGE_DE: Record<string, string[]> = {
  investor: ["Wie stabil sind die Kosten?", "Wann fliesst wie viel Geld ab?", "Welche Risiken gibt es?", "Wie ist die Governance geregelt?"],
  bauherr: ["Was wartet auf meine Freigabe?", "Wo liegen wir über Budget?", "Welche Risiken gibt es?", "Wo sparen wir?"],
  planer: ["Welche Bestellfristen kommen als Nächstes?", "Was ist mit den Fenstern?", "Woher kommen die Mengen?", "Welche Risiken gibt es?"],
  gu: ["Wo sparen wir?", "Wer ist Bestbieter für die Bodenbeläge?", "Was wartet auf Freigabe?", "Wie schnell sind die Vergaben?"],
  einkauf: ["Was wartet auf Freigabe?", "Welche Bestellfristen kommen als Nächstes?", "Wer ist Bestbieter für die Fenster?", "Welche Risiken gibt es?"]
};

const VORSCHLAEGE: Record<string, string[]> = Object.fromEntries(Object.entries(VORSCHLAEGE_DE).map(([k, v]) => [k, v.map(q => tr(q))]));

export function fragFeld(rolle = "bauherr") {
  return `<button class="askbtn" data-ask="">${ico("ki")}<span>${tr("Frag das Projekt, zum Beispiel „{q}“", { q: esc(VORSCHLAEGE[rolle]?.[0] ?? tr("Welche Risiken gibt es?")) })}</span><span class="kbd">⌘K</span></button>${(VORSCHLAEGE[rolle] ?? VORSCHLAEGE.bauherr!).slice(1, 4).map(q => `<button class="qchip" data-ask="${esc(q)}">${esc(q)}</button>`).join("")}`;
}

/* ---------- Antworten ---------- */
const stufe = (l: number) => ["A", "B", "C"][l];
const STOP = new Set(["welche", "wann", "viel", "geld", "fliesst", "liegen", "über", "unter", "kosten", "budget", "stabil", "sind", "gibt", "risiken", "wartet", "meine", "freigabe", "kommen", "nächste", "nächstes", "bestellfristen", "woher", "mengen", "sparen", "schnell", "vergaben", "geregelt", "governance", "bestbieter", "ist", "die", "mit", "den", "der", "das", "für", "wer", "projekt", "agenten",
  "quels", "quelles", "quel", "quelle", "risques", "coûts", "attend", "validation", "prochains", "prochaines", "délais", "commande", "économisons", "meilleur", "soumissionnaire", "pour", "avec", "dans", "sont", "est", "qu'en", "projet", "agents", "combien", "argent", "quand",
  "quali", "quale", "quanto", "rischi", "costi", "attende", "approvazione", "prossime", "scadenze", "ordine", "risparmiamo", "miglior", "offerente", "sono", "progetto", "agenti", "soldi", "quando", "della", "delle", "degli",
  "which", "what", "when", "much", "money", "risks", "costs", "waiting", "approval", "next", "order", "deadlines", "save", "best", "bidder", "with", "there", "project", "agents", "about", "stable", "where", "over", "under"]);
/** Suchwörter in FR/IT/EN, zeigen auf den Anfang der (übersetzten) Paketbezeichnung */
const SYN_TR: Record<string, string> = { sol: "Bodenbeläge Vinyl", revêtement: "Bodenbeläge Vinyl", pavimento: "Bodenbeläge Vinyl", floor: "Bodenbeläge Vinyl", fenêtre: "Fenster, Fenstertüren", finestr: "Fenster, Fenstertüren", window: "Fenster, Fenstertüren", cuisine: "Kücheneinrichtungen", cucin: "Kücheneinrichtungen", kitchen: "Kücheneinrichtungen", ascenseur: "Aufzüge, Modernisierung", ascensor: "Aufzüge, Modernisierung", elevator: "Aufzüge, Modernisierung", toit: "Bedachungsarbeiten Flachdach", tetto: "Bedachungsarbeiten Flachdach", roof: "Bedachungsarbeiten Flachdach", meuble: "Möbel, Möblierungspaket", mobil: "Möbel, Möblierungspaket", furniture: "Möbel, Möblierungspaket", porte: "Schreinerarbeiten, Türen, Einbauschränke", door: "Schreinerarbeiten, Türen, Einbauschränke", chauffage: "Heizungsanlagen, Verteilung", riscaldamento: "Heizungsanlagen, Verteilung", heating: "Heizungsanlagen, Verteilung", peinture: "Innere Oberflächenbehandlungen, Maler", pittur: "Innere Oberflächenbehandlungen, Maler", paint: "Innere Oberflächenbehandlungen, Maler", stores: "Sonnenschutz, Lamellenstoren", tende: "Sonnenschutz, Lamellenstoren", blinds: "Sonnenschutz, Lamellenstoren" };
function paketAus(q: string): any | null {
  const P = VD().P, n = /bkp\s*(\d{2,3})/i.exec(q) ?? /\b(\d{2,3})\b/.exec(q);
  if (n) { const p = P.find((x: any) => x.k === n[1]); if (p) return p; }
  const woerter = q.toLowerCase().replace(/[^a-zäöüéàèêëîïôûùçò0-9 ]/g, " ").split(/\s+/).filter(x => x.length >= 4 && !STOP.has(x));
  const SYN: Record<string, string> = { boden: "bodenbel", fenster: "fenster", küche: "küche", kueche: "küche", bad: "wandbel", möbel: "möbl", tür: "türen", türen: "türen", lift: "aufz", aufzug: "aufz", storen: "sonnenschutz", heizung: "heizung", lüftung: "luft", elektro: "elektro", maler: "maler", gipser: "gipser", sanitär: "sanitär", abbruch: "abbr", dach: "dach",
    ...Object.fromEntries(Object.entries(SYN_TR).map(([k, v]) => [k, tr(v).toLowerCase().slice(0, 7)])) };
  for (const wd of woerter) {
    const s = Object.entries(SYN).find(([k]) => wd.startsWith(k))?.[1] ?? wd.slice(0, 6);
    const p = P.find((x: any) => x.n.toLowerCase().includes(s));
    if (p) return p;
  }
  return null;
}

function paketAntwort(p: any, mitBieter: boolean): Antwort {
  const ve = VE(), m = ve.vergleich(p.k), R = ve.bewertung(m), w = m.bid[R[0].i], lv = ve.level(p), d = (p.o / p.b - 1) * 100, r2 = R[1];
  const fl = w.flags.length, gap = r2 ? R[0].s - r2.s : 1;
  const a = mitBieter
    ? tr("Für <b>BKP {k} {n}</b> empfehlen die Agenten <b>{w}</b> mit {t} ({d} zum Kostenvoranschlag) und {s} von 5 Punkten.", { k: p.k, n: esc(p.n), w: esc(w.name), t: fmt.chf(w.total), d: fmt.pct((w.total / m.kv - 1) * 100), s: fmt.n(R[0].s, 2) })
      + (r2 ? " " + tr("Dahinter folgt {w2} mit {s2}.", { w2: esc(m.bid[r2.i].name), s2: fmt.n(r2.s, 2) }) : "")
      + " " + tr("Freigeben muss <b>{wer}</b> (Stufe {s}).", { wer: ve.STUFE_WER[lv.l], s: stufe(lv.l) })
    : tr("<b>BKP {k} {n}</b>: Budget {b}, Bestangebot {o} (<b>{d}</b>). Bestellen bis <b>KW {kw}</b>, Montage ab KW {mk}.", { k: p.k, n: esc(p.n), b: fmt.chf(p.b), o: fmt.chf(p.o), d: fmt.pct(d), kw: ve.bestellKW(p), mk: p.mk })
      + " " + tr("Freigabe Stufe {s} durch {wer}.", { s: stufe(lv.l), wer: ve.STUFE_WER[lv.l] })
      + (lv.f.length ? " " + tr("Ausgelöst durch: {r}.", { r: lv.f.map((f: string) => ve.REGELN.find((r: any) => r.id === f).kurz).join(", ") }) : "")
      + " " + tr("Empfohlen ist {w}.", { w: esc(w.name) });
  return {
    a,
    why: [tr("Preisspiegel aus {b} Angeboten und {p} LV-Positionen gebildet", { b: m.bid.length, p: m.pos.length }), tr("Bewertet nach Preis 60 %, Termin 20 %, Qualität 15 %, Nachhaltigkeit 5 %"), fl ? tr("{n} Auffälligkeit(en) beim Bestbieter geprüft", { n: fl }) : tr("Keine Auffälligkeiten beim Bestbieter"), tr("Regelwerk angewendet: Wertgrenze {a} / {b}", { a: fmt.chfk(ve.state.A), b: fmt.chfk(ve.state.B) })],
    q: [[`flow?k=${p.k}&s=1&ran=1`, tr("Preisspiegel BKP {k}", { k: p.k })], ["bieter", tr("Bieterliste")], ["kpi", tr("Regelwerk")], ["bim", `${tr("Modell")}: ${p.src}`]],
    conf: Math.max(40, Math.min(95, Math.round(62 + gap * 70 - fl * 15))),
    acts: [[`flow?k=${p.k}&s=2&ran=1`, tr("Zur Freigabe")]]
  };
}

export function beantworte(frage: string): Antwort {
  const q = frage.toLowerCase(), x = lage(), ve = VE();
  const p = paketAus(q);
  if (p && /(bieter|empfehl|wer |lieferant|vergeben an|bestbieter|soumission|fournisseur|recommand|qui |offerent|fornitore|consigli|chi |bidder|supplier|recommend|who )/.test(q)) return paketAntwort(p, true);
  if (/(risik|gefahr|kritisch|problem|sorge|risque|critique|rischi|critic|risk)/.test(q)) {
    const R = x.risiken.slice(0, 4);
    return { a: `${tr("{n} offene Pakete haben Hinweise, <b>{h} davon hoch</b>.", { n: x.risiken.length, h: x.risiken.filter(r => r.sev === "hoch").length })} ${R.map(r => `<b>${BKP(r.x.p.k)} ${esc(r.x.p.n)}</b>: ${esc(r.gruende.join(", "))}`).join(". ")}.`, why: [tr("Alle noch nicht freigegebenen Pakete geprüft"), tr("Kosten: Angebot mehr als 5 % über Budget"), tr("Termin: Bestellfrist in höchstens 3 Wochen (heute KW {kw})", { kw: HEUTE }), tr("Lieferant, Engpassgüter und Auffälligkeiten im Preisspiegel"), tr("Sortiert nach Schwere und Volumen")], q: [["port", tr("Beschaffungsportfolio")], ...R.slice(0, 2).map(r => [`flow?k=${r.x.p.k}&s=1&ran=1`, tr("Preisspiegel BKP {k}", { k: r.x.p.k })] as Quelle)], conf: 90 };
  }
  if (p) return paketAntwort(p, false);
  if (/(freigab|wartet|offen|entscheid|unterschr|genehmig|valid|attend|signat|approv|approva|attesa|decision|decisi|pending|sign)/.test(q)) {
    return { a: tr("<b>{n} Vergaben</b> mit zusammen {v} warten auf Freigabe: {c} bei der Geschäftsleitung (Stufe C), {b} bei der Einkaufsleitung (Stufe B). Die grössten: {l}.", { n: x.offen.length, v: fmt.chfk(x.offenVol), c: x.offenC.length, b: x.offenB.length, l: x.offen.slice(0, 3).map(o => `${BKP(o.p.k)} ${esc(o.p.n)} (${fmt.chfk(o.p.o)})`).join(", ") }), why: [tr("Freigabestufe je Paket aus Wertgrenze und Eskalationsregeln"), tr("Bereits freigegebene Pakete abgezogen"), tr("Sortiert nach Stufe und Betrag")], q: [["port", tr("Beschaffungsportfolio")], ["kpi", tr("Regelwerk")]], conf: 96, acts: x.offen[0] ? [[`flow?k=${x.offen[0].p.k}&s=2&ran=1`, tr("BKP {k} freigeben", { k: x.offen[0].p.k })]] : [] };
  }
  if (/(mittelabfluss|cash|liquid|geld|zahlung|abfluss|finanzier|kredit|bank|argent|paiement|trésorerie|décaiss|crédit|soldi|pagament|esborsi|credito|money|payment|outflow|financ|credit|loan)/.test(q)) {
    const ab = mittelabfluss(), h = ab.o.findIndex(v => v >= ab.o[ab.W] / 2), q3 = ab.o.findIndex(v => v >= ab.o[ab.W] * 0.9);
    return { a: tr("Bis Ende Jahr fliessen voraussichtlich <b>{v}</b> ab. Die Hälfte ist in <b>KW {h}</b> erreicht, 90 % in KW {q}. Bis heute (KW {kw}) sind {g} gebunden.", { v: fmt.chfk(ab.o[ab.W]), h, q: q3, kw: HEUTE, g: fmt.chfk(ab.o[HEUTE]) }), why: [tr("Bestellwoche je Paket aus Montagebeginn minus Lieferzeit minus 2 Wochen"), tr("Lieferungen: 30 % bei Bestellung, 70 % über 4 Wochen ab Montage"), tr("Werkleistungen: gleichmässig über 6 Wochen ab Montage"), tr("Beträge: Bestangebote je Paket")], q: [["home?rolle=investor", tr("Mittelabfluss-Diagramm")], ["port", tr("Bestellfenster je Paket")]], conf: 72 };
  }
  if (/(spar|einspar|günstig|gewinn|marge|unter budget|économ|marge|sous le budget|rispar|margin|sotto budget|saving|save|under budget)/.test(q)) {
    const top = x.L.filter(l => l.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, 3);
    return { a: tr("Bei {n} Paketen liegen die Bestangebote unter Budget, zusammen <b>{g}</b>. Am meisten: {l}. Dem stehen {m} Mehrkosten gegenüber.", { n: x.L.filter(l => l.delta < 0).length, g: fmt.chfk(x.gewinn), l: top.map(t => `${BKP(t.p.k)} ${esc(t.p.n)} (${fmt.chfk(-t.delta)})`).join(", "), m: fmt.chfk(x.mehr) }), why: [tr("Bestangebot je Paket mit dem Kostenvoranschlag verglichen"), tr("Einsparungen und Mehrkosten getrennt summiert")], q: [["home?rolle=gu", tr("Vergabeerfolg je Paket")], ["port", tr("Beschaffungsportfolio")]], conf: 94 };
  }
  if (/(budget|kosten|teuer|prognose|endkosten|über budget|abweich|stabil|coût|cher|prévision|écart|costi|caro|previsione|scostament|cost|expensive|forecast|deviation)/.test(q)) {
    const top = x.L.filter(l => l.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 3);
    return { a: tr("Budget {b}, Prognose <b>{o}</b>, also <b>{d}</b>. {g} Einsparungen stehen {m} Mehrkosten gegenüber. Treiber der Mehrkosten: {l}.", { b: fmt.chfk(x.tb), o: fmt.chfk(x.to), d: fmt.pct(x.abw), g: fmt.chfk(x.gewinn), m: fmt.chfk(x.mehr), l: top.map(t => `${BKP(t.p.k)} ${esc(t.p.n)} (+${fmt.chfk(t.delta)})`).join(", ") }), why: [tr("Prognose = Summe der Bestangebote aller Pakete"), tr("Budget = Kostenvoranschlag je BKP-Paket"), tr("Abweichungen je Paket nach Betrag sortiert")], q: [["port", tr("Beschaffungsportfolio")], ...top.slice(0, 1).map(t => [`flow?k=${t.p.k}&s=1&ran=1`, tr("Preisspiegel BKP {k}", { k: t.p.k })] as Quelle)], conf: 95 };
  }
  if (/(frist|bestell|termin|wann|liefer|zeitplan|nächste|délai|command|livr|quand|prochain|planning|scadenz|ordin|consegn|quando|prossim|deadline|order|deliver|when|next|schedule)/.test(q)) {
    const F5 = x.fristen.slice(0, 4);
    return { a: tr("Als Nächstes: {l}. {n} Pakete müssen in den nächsten vier Wochen bestellt werden.", { l: F5.map(f => tr("<b>BKP {k} {n}</b> bis KW {kw}", { k: f.p.k, n: esc(f.p.n), kw: f.bestell })).join(", "), n: x.bald.length }), why: [tr("Späteste Bestellung = Montagebeginn − Lieferzeit − 2 Wochen Puffer"), tr("Nur noch nicht freigegebene Pakete"), tr("Heute im Referenzszenario: KW {kw} / 2027", { kw: HEUTE })], q: [["home?rolle=planer", tr("Bestellfristen")], ["bim", tr("Gebäudemodell")]], conf: 93 };
  }
  if (/(schnell|dauer|durchlauf|zeit|rapide|vite|durée|temps|veloc|rapid|durata|tempo|fast|quick|duration|time|lead)/.test(q)) {
    const pf = x.pf;
    return { a: tr("Mit Agenten dauert eine Vergabe im Schnitt <b>{a} Arbeitstage</b> statt {m} manuell, das sind rund <b>{p} % weniger</b>. {n} Routinevergaben laufen autonom.", { a: fmt.n(pf.da, 1), m: fmt.n(pf.dm, 1), p: Math.round((1 - pf.da / pf.dm) * 100), n: pf.st[0].n }), why: [tr("Annahmen: manuell 12/21/30, mit Agenten 1,5/4/7 Arbeitstage je Stufe A/B/C"), tr("Gewichtet nach der Freigabestufe jedes Pakets")], q: [["kpi", tr("KPI & Governance")]], conf: 70 };
  }
  if (/(menge|modell|ifc|bim|woher|quantit|maquette|modèle|modell|provien|modello|da dove|model|where from|come from)/.test(q)) {
    const mg = (window as any).VB.mengen();
    return { a: tr("Die Mengen stammen aus dem Gebäudemodell (IFC): {f} m² Apartmentfläche, {w} m² neue Trennwände, {t} Innentüren, {fe} Fensteröffnungen. Der BIM-Agent leitet daraus die Mengen je BKP-Paket ab, der LV-Agent die Positionen.", { f: fmt.n(Math.round(mg.flaeche)), w: fmt.n(Math.round(mg.wand)), t: mg.tueren, fe: mg.fenster }), why: [tr("Bauteile nach IFC-Klasse gefiltert"), tr("Mengen je Geschoss summiert"), tr("Je Paket ist die Quelle hinterlegt")], q: [["bim", tr("Gebäudemodell")], ["data", tr("Daten & Import")]], conf: 92 };
  }
  if (/(governance|kontroll|regel|autonom|wer entscheidet|mensch|contrôle|règle|qui décide|humain|controllo|regol|chi decide|umano|control|rule|who decides|human)/.test(q)) {
    const pf = x.pf;
    return { a: tr("Die Agenten bereiten vor, Menschen entscheiden. Bis {a} vergibt der Agent autonom mit Protokoll (Stufe A, {na} Pakete), bis {b} gibt die Einkaufsleitung frei (Stufe B, {nb}), darüber die Geschäftsleitung (Stufe C, {nc}). Neue Lieferanten, Budgetüberschreitungen und weitere Regeln heben die Stufe an. Jeder Schritt steht im <b>SHA-256-verketteten Prüfprotokoll</b>.", { a: fmt.chfk(ve.state.A), na: pf.st[0].n, b: fmt.chfk(ve.state.B), nb: pf.st[1].n, nc: pf.st[2].n }), why: [tr("Regelwerk des Mandanten"), tr("Eskalationsregeln je Paket geprüft")], q: [["kpi", tr("Regeln & Schwellen")], ["admin", tr("Prüfprotokoll")]], conf: 98 };
  }
  if (/(daten|schweiz|revdsg|datenschutz|sicher|hosting|protokoll|audit|données|suisse|nlpd|lpd|sécurité|protection|dati|svizzera|sicurezza|data|swiss|switzerland|fadp|privacy|security)/.test(q)) {
    return { a: tr("Die Plattform ist auf <b>Datenhaltung in der Schweiz</b> und das <b>revDSG</b> ausgelegt: Mandantentrennung, Zwei-Faktor-Anmeldung, Datenexport je Mandant und ein Prüfprotokoll, dessen Einträge per SHA-256 verkettet sind und in der Datenbank nicht geändert werden können. Alternativ läuft sie lokal als Desktop-App."), why: [tr("Sicherheits- und Datenschutzkonzept des Produkts")], q: [["admin", tr("Verwaltung & Prüfprotokoll")]], conf: 90 };
  }
  if (/(agent|ki|funktion|wie geht|was macht|\bia\b|\bai\b|fonction|comment|funzion|come funziona|how does|what does)/.test(q)) {
    return { a: tr("Sechs Agenten arbeiten nacheinander: <b>BIM</b> liest Mengen aus dem Modell, <b>LV</b> schreibt das Leistungsverzeichnis, <b>Sourcing</b> wählt Bieter, <b>Analyse</b> prüft und vergleicht Angebote, <b>Verhandlung</b> bereitet Gespräche vor, <b>Compliance</b> bestimmt die Freigabestufe. Die Empfehlung kommt immer mit Begründung und Quellen."), why: [tr("Ablauf je Paket im Live-Ablauf nachvollziehbar")], q: [["flow?s=1", tr("Live-Ablauf")]], conf: 99 };
  }
  return { a: tr("Dazu finde ich in den Projektdaten keine eindeutige Antwort. Fragen Sie nach Kosten, Risiken, Freigaben, Fristen, Mittelabfluss oder nach einem Paket, zum Beispiel „Was ist mit BKP 221?“."), why: [tr("Projektdaten durchsucht: Pakete, Angebote, Bieter, Regelwerk")], q: [["port", tr("Alle Pakete")]], conf: 0 };
}

/* ---------- Oberfläche ---------- */
let offen: HTMLElement | null = null;
const w = window as any;

function schliesse() { offen?.remove(); offen = null; }

export function oeffneFrage(start = "") {
  schliesse();
  const rolle = w.VSTORE?.get("rolle", "bauherr") ?? "bauherr";
  const ov = document.createElement("div");
  ov.className = "askov";
  ov.innerHTML = `<div class="askbox" role="dialog" aria-modal="true" aria-label="${tr("Frag das Projekt")}">
    <form class="askin">${ico("ki")}<input id="askq" autocomplete="off" placeholder="${tr("Frag das Projekt …")}" aria-label="${tr("Frage an das Projekt")}"><span class="kbd">Esc</span></form>
    <div class="askbody" id="askbody"><h4>${tr("Vorschläge")}</h4><div class="asksug">${[...new Set([...(VORSCHLAEGE[rolle] ?? []), tr("Was ist mit BKP 221?"), tr("Wie ist die Governance geregelt?")])].map(q => `<button class="qchip" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div></div>
    <div class="askfoot"><span>${ico("lock")} ${serverFrage ? tr("Claude antwortet nur aus den Projektdaten, mit Rechenweg und Quellen") : tr("Antworten aus den Projektdaten berechnet, mit Rechenweg und Quellen")}</span><span style="margin-left:auto">${tr("Entscheide treffen Menschen")}</span></div></div>`;
  document.body.appendChild(ov);
  offen = ov;
  const inp = ov.querySelector<HTMLInputElement>("#askq")!, body = ov.querySelector<HTMLElement>("#askbody")!;
  ov.querySelector(".askfoot svg")?.setAttribute("style", "width:13px;height:13px;vertical-align:-2px");
  ov.addEventListener("click", e => {
    const t = e.target as Element;
    if (t === ov) return schliesse();
    const s = t.closest<HTMLElement>("[data-q]"); if (s) { inp.value = s.dataset.q!; frage(inp.value); return; }
    const a = t.closest<HTMLAnchorElement>("a[href^='#/']"); if (a) schliesse();
  });
  ov.querySelector("form")!.addEventListener("submit", e => { e.preventDefault(); if (inp.value.trim()) frage(inp.value.trim()); });
  ov.addEventListener("keydown", e => { if (e.key === "Escape") schliesse(); });
  inp.focus();
  if (start) { inp.value = start; frage(start); }

  let lauf = 0;
  function frage(text: string) {
    const id = ++lauf, P = VD().P.length, sofort = document.body.classList.contains("shot") || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const schritte = serverFrage
      ? [tr("Frage verstanden"), tr("{n} BKP-Pakete, Angebote und Entscheide zusammengestellt", { n: P }), tr("Claude wertet die Projektdaten aus"), tr("Antwort mit Quellen zusammengestellt")]
      : [tr("Frage verstanden"), tr("{n} BKP-Pakete und Angebote gelesen", { n: P }), tr("Regelwerk und Fristen angewendet"), tr("Antwort mit Quellen zusammengestellt")];
    body.innerHTML = `<div class="ans"><div class="q">${esc(text)}</div><div class="thinking">${schritte.map((s, i) => `<div style="animation-delay:${i * 0.18}s"><span class="spin"></span>${s}</div>`).join("")}</div></div>`;
    const t0 = Date.now();
    const holen: Promise<Antwort> = serverFrage
      ? serverFrage(text).then(vonServer, (e: unknown) => ({ ...beantworte(text), von: tr("aus den Projektdaten berechnet, weil die KI nicht antwortete") + (e instanceof Error && e.message ? ` (${e.message})` : "") }))
      : Promise.resolve(beantworte(text));
    holen.then(A => { if (sofort) fertig(A); else setTimeout(() => fertig(A), Math.max(0, 900 - (Date.now() - t0))); });
    function fertig(A: Antwort) {
      if (id !== lauf || !offen) return;
      const conf = A.conf ? `<span class="conf">${tr("Sicherheit")} <span class="m"><i style="width:${A.conf}%"></i></span>${A.conf} %</span>` : "";
      body.innerHTML = `<div class="ans"><div class="q">${esc(text)}</div><div class="a" id="atext"></div>
        <div class="why"><b style="font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--ink3)">${tr("So bin ich darauf gekommen")}</b><ol>${A.why.map(x => `<li>${esc(x)}</li>`).join("")}</ol></div>
        <div class="meta"><span>${tr("Quellen:")}</span>${A.q.map(q => `<a class="chip" href="#/${q[0]}">${esc(q[1])}</a>`).join("")}<span style="margin-left:auto">${conf}</span></div>
        ${A.von ? `<div class="herkunft">${ico("ki")} ${tr("Antwort:")} ${esc(A.von)}</div>` : ""}
        ${A.acts?.length ? `<div class="acts">${A.acts.map(q => `<a class="btn sm pri" href="#/${q[0]}">${esc(q[1])} ${ico("arrow")}</a>`).join("")}</div>` : ""}</div>`;
      const at = body.querySelector<HTMLElement>("#atext")!;
      if (sofort) { at.innerHTML = A.a; return; }
      // Antwort wortweise einblenden (HTML-Tags bleiben ganz)
      const teile = A.a.match(/<[^>]+>|[^<\s]+\s*|\s+/g) ?? [A.a]; let i = 0, out = "";
      const tick = () => { if (id !== lauf || !at.isConnected) return; const n = Math.min(teile.length, i + 3); for (; i < n; i++) out += teile[i]; at.innerHTML = out + (i < teile.length ? '<span class="caret"></span>' : ""); if (i < teile.length) setTimeout(tick, 28); };
      tick();
    }
  }
}

export function installiereFrage() {
  document.addEventListener("click", e => {
    const t = (e.target as Element).closest<HTMLElement>("[data-ask]");
    if (t) { e.preventDefault(); oeffneFrage(t.dataset.ask ?? ""); }
  });
  document.addEventListener("keydown", e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); offen ? schliesse() : oeffneFrage(); }
    if (e.key === "/" && !offen && !(e.target as Element).matches("input,select,textarea") && !document.body.classList.contains("landing")) { e.preventDefault(); oeffneFrage(); }
  });
  window.addEventListener("hashchange", schliesse);
}
