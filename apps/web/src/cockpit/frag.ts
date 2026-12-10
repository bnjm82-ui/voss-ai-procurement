/**
 * "Frag das Projekt": Fragen in Alltagssprache an die Projektdaten.
 * Jede Antwort zeigt, wie sie zustande kam (Rechenweg) und woher die Zahlen stammen (Quellen mit Link).
 * In der Demo werden die Antworten aus den Projektdaten berechnet. Im Serverbetrieb mit KI-Zugang beantwortet Claude die Frage
 * aus den Projektdaten des Servers; fällt die KI aus, rechnet die Oberfläche die Antwort wie in der Demo selbst. Entschieden wird immer durch Menschen.
 */
import { ico } from "./icons";
import { HEUTE, VD, VE, esc, fmt, lage, mittelabfluss } from "./kennzahlen";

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
  return { a: ausKi(r.antwort), why: r.rechenweg, q: [...q].slice(0, 5), conf: r.sicherheit, acts: frei ? [[`flow?k=${frei.bkp}&s=2&ran=1`, `BKP ${frei.bkp} zur Freigabe`]] : [], von: `Claude (${r.modell})` };
}

const VORSCHLAEGE: Record<string, string[]> = {
  investor: ["Wie stabil sind die Kosten?", "Wann fliesst wie viel Geld ab?", "Welche Risiken gibt es?", "Wie ist die Governance geregelt?"],
  bauherr: ["Was wartet auf meine Freigabe?", "Wo liegen wir über Budget?", "Welche Risiken gibt es?", "Wo sparen wir?"],
  planer: ["Welche Bestellfristen kommen als Nächstes?", "Was ist mit den Fenstern?", "Woher kommen die Mengen?", "Welche Risiken gibt es?"],
  gu: ["Wo sparen wir?", "Wer ist Bestbieter für die Bodenbeläge?", "Was wartet auf Freigabe?", "Wie schnell sind die Vergaben?"],
  einkauf: ["Was wartet auf Freigabe?", "Welche Bestellfristen kommen als Nächstes?", "Wer ist Bestbieter für die Fenster?", "Welche Risiken gibt es?"]
};

export function fragFeld(rolle = "bauherr") {
  return `<button class="askbtn" data-ask="">${ico("ki")}<span>Frag das Projekt, zum Beispiel „${esc(VORSCHLAEGE[rolle]?.[0] ?? "Welche Risiken gibt es?")}“</span><span class="kbd">⌘K</span></button>${(VORSCHLAEGE[rolle] ?? VORSCHLAEGE.bauherr!).slice(1, 4).map(q => `<button class="qchip" data-ask="${esc(q)}">${esc(q)}</button>`).join("")}`;
}

/* ---------- Antworten ---------- */
const stufe = (l: number) => ["A", "B", "C"][l];
const STOP = new Set(["welche", "wann", "viel", "geld", "fliesst", "liegen", "über", "unter", "kosten", "budget", "stabil", "sind", "gibt", "risiken", "wartet", "meine", "freigabe", "kommen", "nächste", "nächstes", "bestellfristen", "woher", "mengen", "sparen", "schnell", "vergaben", "geregelt", "governance", "bestbieter", "ist", "die", "mit", "den", "der", "das", "für", "wer", "projekt", "agenten"]);
function paketAus(q: string): any | null {
  const P = VD().P, n = /bkp\s*(\d{2,3})/i.exec(q) ?? /\b(\d{2,3})\b/.exec(q);
  if (n) { const p = P.find((x: any) => x.k === n[1]); if (p) return p; }
  const woerter = q.toLowerCase().replace(/[^a-zäöüéàè0-9 ]/g, " ").split(/\s+/).filter(x => x.length >= 4 && !STOP.has(x));
  const SYN: Record<string, string> = { boden: "bodenbel", fenster: "fenster", küche: "küche", kueche: "küche", bad: "wandbel", möbel: "möbl", tür: "türen", türen: "türen", lift: "aufz", aufzug: "aufz", storen: "sonnenschutz", heizung: "heizung", lüftung: "luft", elektro: "elektro", maler: "maler", gipser: "gipser", sanitär: "sanitär", abbruch: "abbr", dach: "dach" };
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
    ? `Für <b>BKP ${p.k} ${esc(p.n)}</b> empfehlen die Agenten <b>${esc(w.name)}</b> mit ${fmt.chf(w.total)} (${fmt.pct((w.total / m.kv - 1) * 100)} zum Kostenvoranschlag) und ${R[0].s.toFixed(2).replace(".", ",")} von 5 Punkten${r2 ? `, vor ${esc(m.bid[r2.i].name)} mit ${r2.s.toFixed(2).replace(".", ",")}` : ""}. Freigeben muss <b>${ve.STUFE_WER[lv.l]}</b> (Stufe ${stufe(lv.l)}).`
    : `<b>BKP ${p.k} ${esc(p.n)}</b>: Budget ${fmt.chf(p.b)}, Bestangebot ${fmt.chf(p.o)} (<b>${fmt.pct(d)}</b>). Bestellen bis <b>KW ${ve.bestellKW(p)}</b>, Montage ab KW ${p.mk}. Freigabe Stufe ${stufe(lv.l)} durch ${ve.STUFE_WER[lv.l]}${lv.f.length ? `, ausgelöst durch: ${lv.f.map((f: string) => ve.REGELN.find((r: any) => r.id === f).kurz).join(", ")}` : ""}. Empfohlen ist ${esc(w.name)}.`;
  return {
    a,
    why: [`Preisspiegel aus ${m.bid.length} Angeboten und ${m.pos.length} LV-Positionen gebildet`, "Bewertet nach Preis 60 %, Termin 20 %, Qualität 15 %, Nachhaltigkeit 5 %", fl ? `${fl} Auffälligkeit(en) beim Bestbieter geprüft` : "Keine Auffälligkeiten beim Bestbieter", `Regelwerk angewendet: Wertgrenze ${fmt.chfk(ve.state.A)} / ${fmt.chfk(ve.state.B)}`],
    q: [[`flow?k=${p.k}&s=1&ran=1`, `Preisspiegel BKP ${p.k}`], ["bieter", "Bieterliste"], ["kpi", "Regelwerk"], ["bim", `Modell: ${p.src}`]],
    conf: Math.max(40, Math.min(95, Math.round(62 + gap * 70 - fl * 15))),
    acts: [[`flow?k=${p.k}&s=2&ran=1`, "Zur Freigabe"]]
  };
}

export function beantworte(frage: string): Antwort {
  const q = frage.toLowerCase(), x = lage(), ve = VE();
  const p = paketAus(q);
  if (p && /(bieter|empfehl|wer |lieferant|vergeben an|bestbieter)/.test(q)) return paketAntwort(p, true);
  if (/(risik|gefahr|kritisch|problem|sorge)/.test(q)) {
    const R = x.risiken.slice(0, 4);
    return { a: `${x.risiken.length} offene Pakete haben Hinweise, <b>${x.risiken.filter(r => r.sev === "hoch").length} davon hoch</b>. ${R.map(r => `<b>BKP ${r.x.p.k} ${esc(r.x.p.n)}</b>: ${esc(r.gruende.join(", "))}`).join(". ")}.`, why: ["Alle noch nicht freigegebenen Pakete geprüft", "Kosten: Angebot mehr als 5 % über Budget", `Termin: Bestellfrist in höchstens 3 Wochen (heute KW ${HEUTE})`, "Lieferant, Engpassgüter und Auffälligkeiten im Preisspiegel", "Sortiert nach Schwere und Volumen"], q: [["port", "Beschaffungsportfolio"], ...R.slice(0, 2).map(r => [`flow?k=${r.x.p.k}&s=1&ran=1`, `Preisspiegel BKP ${r.x.p.k}`] as Quelle)], conf: 90 };
  }
  if (p) return paketAntwort(p, false);
  if (/(freigab|wartet|offen|entscheid|unterschr|genehmig)/.test(q)) {
    return { a: `<b>${x.offen.length} Vergaben</b> mit zusammen ${fmt.chfk(x.offenVol)} warten auf Freigabe: ${x.offenC.length} bei der Geschäftsleitung (Stufe C), ${x.offenB.length} bei der Einkaufsleitung (Stufe B). Die grössten: ${x.offen.slice(0, 3).map(o => `BKP ${o.p.k} ${esc(o.p.n)} (${fmt.chfk(o.p.o)})`).join(", ")}.`, why: ["Freigabestufe je Paket aus Wertgrenze und Eskalationsregeln", "Bereits freigegebene Pakete abgezogen", "Sortiert nach Stufe und Betrag"], q: [["port", "Beschaffungsportfolio"], ["kpi", "Regelwerk"]], conf: 96, acts: x.offen[0] ? [[`flow?k=${x.offen[0].p.k}&s=2&ran=1`, `BKP ${x.offen[0].p.k} freigeben`]] : [] };
  }
  if (/(mittelabfluss|cash|liquid|geld|zahlung|abfluss|finanzier|kredit|bank)/.test(q)) {
    const ab = mittelabfluss(), h = ab.o.findIndex(v => v >= ab.o[ab.W] / 2), q3 = ab.o.findIndex(v => v >= ab.o[ab.W] * 0.9);
    return { a: `Bis Ende Jahr fliessen voraussichtlich <b>${fmt.chfk(ab.o[ab.W])}</b> ab. Die Hälfte ist in <b>KW ${h}</b> erreicht, 90 % in KW ${q3}. Bis heute (KW ${HEUTE}) sind ${fmt.chfk(ab.o[HEUTE])} gebunden.`, why: ["Bestellwoche je Paket aus Montagebeginn minus Lieferzeit minus 2 Wochen", "Lieferungen: 30 % bei Bestellung, 70 % über 4 Wochen ab Montage", "Werkleistungen: gleichmässig über 6 Wochen ab Montage", "Beträge: Bestangebote je Paket"], q: [["home?rolle=investor", "Mittelabfluss-Diagramm"], ["port", "Bestellfenster je Paket"]], conf: 72 };
  }
  if (/(spar|einspar|günstig|gewinn|marge|unter budget)/.test(q)) {
    const top = x.L.filter(l => l.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, 3);
    return { a: `Bei ${x.L.filter(l => l.delta < 0).length} Paketen liegen die Bestangebote unter Budget, zusammen <b>${fmt.chfk(x.gewinn)}</b>. Am meisten: ${top.map(t => `BKP ${t.p.k} ${esc(t.p.n)} (${fmt.chfk(-t.delta)})`).join(", ")}. Dem stehen ${fmt.chfk(x.mehr)} Mehrkosten gegenüber.`, why: ["Bestangebot je Paket mit dem Kostenvoranschlag verglichen", "Einsparungen und Mehrkosten getrennt summiert"], q: [["home?rolle=gu", "Vergabeerfolg je Paket"], ["port", "Beschaffungsportfolio"]], conf: 94 };
  }
  if (/(budget|kosten|teuer|prognose|endkosten|über budget|abweich|stabil)/.test(q)) {
    const top = x.L.filter(l => l.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 3);
    return { a: `Budget ${fmt.chfk(x.tb)}, Prognose <b>${fmt.chfk(x.to)}</b>, also <b>${fmt.pct(x.abw)}</b>. ${fmt.chfk(x.gewinn)} Einsparungen stehen ${fmt.chfk(x.mehr)} Mehrkosten gegenüber. Treiber der Mehrkosten: ${top.map(t => `BKP ${t.p.k} ${esc(t.p.n)} (+${fmt.chfk(t.delta)})`).join(", ")}.`, why: ["Prognose = Summe der Bestangebote aller Pakete", "Budget = Kostenvoranschlag je BKP-Paket", "Abweichungen je Paket nach Betrag sortiert"], q: [["port", "Beschaffungsportfolio"], ...top.slice(0, 1).map(t => [`flow?k=${t.p.k}&s=1&ran=1`, `Preisspiegel BKP ${t.p.k}`] as Quelle)], conf: 95 };
  }
  if (/(frist|bestell|termin|wann|liefer|zeitplan|nächste)/.test(q)) {
    const F5 = x.fristen.slice(0, 4);
    return { a: `Als Nächstes: ${F5.map(f => `<b>BKP ${f.p.k} ${esc(f.p.n)}</b> bis KW ${f.bestell}`).join(", ")}. ${x.bald.length} Pakete müssen in den nächsten vier Wochen bestellt werden.`, why: ["Späteste Bestellung = Montagebeginn − Lieferzeit − 2 Wochen Puffer", "Nur noch nicht freigegebene Pakete", `Heute im Referenzszenario: KW ${HEUTE} / 2027`], q: [["home?rolle=planer", "Bestellfristen"], ["bim", "Gebäudemodell"]], conf: 93 };
  }
  if (/(schnell|dauer|durchlauf|zeit)/.test(q)) {
    const pf = x.pf;
    return { a: `Mit Agenten dauert eine Vergabe im Schnitt <b>${fmt.n(pf.da, 1)} Arbeitstage</b> statt ${fmt.n(pf.dm, 1)} manuell, das sind rund <b>${Math.round((1 - pf.da / pf.dm) * 100)} % weniger</b>. ${pf.st[0].n} Routinevergaben laufen autonom.`, why: ["Annahmen: manuell 12/21/30, mit Agenten 1,5/4/7 Arbeitstage je Stufe A/B/C", "Gewichtet nach der Freigabestufe jedes Pakets"], q: [["kpi", "KPI & Governance"]], conf: 70 };
  }
  if (/(menge|modell|ifc|bim|woher)/.test(q)) {
    const mg = (window as any).VB.mengen();
    return { a: `Die Mengen stammen aus dem Gebäudemodell (IFC): ${fmt.n(Math.round(mg.flaeche))} m² Apartmentfläche, ${fmt.n(Math.round(mg.wand))} m² neue Trennwände, ${mg.tueren} Innentüren, ${mg.fenster} Fensteröffnungen. Der BIM-Agent leitet daraus die Mengen je BKP-Paket ab, der LV-Agent die Positionen.`, why: ["Bauteile nach IFC-Klasse gefiltert", "Mengen je Geschoss summiert", "Je Paket ist die Quelle hinterlegt"], q: [["bim", "Gebäudemodell"], ["data", "Daten & Import"]], conf: 92 };
  }
  if (/(governance|kontroll|regel|autonom|wer entscheidet|mensch)/.test(q)) {
    const pf = x.pf;
    return { a: `Die Agenten bereiten vor, Menschen entscheiden. Bis ${fmt.chfk(ve.state.A)} vergibt der Agent autonom mit Protokoll (Stufe A, ${pf.st[0].n} Pakete), bis ${fmt.chfk(ve.state.B)} gibt die Einkaufsleitung frei (Stufe B, ${pf.st[1].n}), darüber die Geschäftsleitung (Stufe C, ${pf.st[2].n}). Neue Lieferanten, Budgetüberschreitungen und weitere Regeln heben die Stufe an. Jeder Schritt steht im <b>SHA-256-verketteten Prüfprotokoll</b>.`, why: ["Regelwerk des Mandanten", "Eskalationsregeln je Paket geprüft"], q: [["kpi", "Regeln & Schwellen"], ["admin", "Prüfprotokoll"]], conf: 98 };
  }
  if (/(daten|schweiz|revdsg|datenschutz|sicher|hosting|protokoll|audit)/.test(q)) {
    return { a: `Die Plattform ist auf <b>Datenhaltung in der Schweiz</b> und das <b>revDSG</b> ausgelegt: Mandantentrennung, Zwei-Faktor-Anmeldung, Datenexport je Mandant und ein Prüfprotokoll, dessen Einträge per SHA-256 verkettet sind und in der Datenbank nicht geändert werden können. Alternativ läuft sie lokal als Desktop-App.`, why: ["Sicherheits- und Datenschutzkonzept des Produkts"], q: [["admin", "Verwaltung & Prüfprotokoll"]], conf: 90 };
  }
  if (/(agent|ki|funktion|wie geht|was macht)/.test(q)) {
    return { a: `Sechs Agenten arbeiten nacheinander: <b>BIM</b> liest Mengen aus dem Modell, <b>LV</b> schreibt das Leistungsverzeichnis, <b>Sourcing</b> wählt Bieter, <b>Analyse</b> prüft und vergleicht Angebote, <b>Verhandlung</b> bereitet Gespräche vor, <b>Compliance</b> bestimmt die Freigabestufe. Die Empfehlung kommt immer mit Begründung und Quellen.`, why: ["Ablauf je Paket im Live-Ablauf nachvollziehbar"], q: [["flow?s=1", "Live-Ablauf"]], conf: 99 };
  }
  return { a: `Dazu finde ich in den Projektdaten keine eindeutige Antwort. Fragen Sie nach Kosten, Risiken, Freigaben, Fristen, Mittelabfluss oder nach einem Paket, zum Beispiel „Was ist mit BKP 221?“.`, why: ["Projektdaten durchsucht: Pakete, Angebote, Bieter, Regelwerk"], q: [["port", "Alle Pakete"]], conf: 0 };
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
  ov.innerHTML = `<div class="askbox" role="dialog" aria-modal="true" aria-label="Frag das Projekt">
    <form class="askin">${ico("ki")}<input id="askq" autocomplete="off" placeholder="Frag das Projekt …" aria-label="Frage an das Projekt"><span class="kbd">Esc</span></form>
    <div class="askbody" id="askbody"><h4>Vorschläge</h4><div class="asksug">${[...new Set([...(VORSCHLAEGE[rolle] ?? []), "Was ist mit BKP 221?", "Wie ist die Governance geregelt?"])].map(q => `<button class="qchip" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div></div>
    <div class="askfoot"><span>${ico("lock")} ${serverFrage ? "Claude antwortet nur aus den Projektdaten, mit Rechenweg und Quellen" : "Antworten aus den Projektdaten berechnet, mit Rechenweg und Quellen"}</span><span style="margin-left:auto">Entscheide treffen Menschen</span></div></div>`;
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
      ? [`Frage verstanden`, `${P} BKP-Pakete, Angebote und Entscheide zusammengestellt`, `Claude wertet die Projektdaten aus`, `Antwort mit Quellen zusammengestellt`]
      : [`Frage verstanden`, `${P} BKP-Pakete und Angebote gelesen`, `Regelwerk und Fristen angewendet`, `Antwort mit Quellen zusammengestellt`];
    body.innerHTML = `<div class="ans"><div class="q">${esc(text)}</div><div class="thinking">${schritte.map((s, i) => `<div style="animation-delay:${i * 0.18}s"><span class="spin"></span>${s}</div>`).join("")}</div></div>`;
    const t0 = Date.now();
    const holen: Promise<Antwort> = serverFrage
      ? serverFrage(text).then(vonServer, (e: unknown) => ({ ...beantworte(text), von: `aus den Projektdaten berechnet, weil die KI nicht antwortete${e instanceof Error && e.message ? ` (${e.message})` : ""}` }))
      : Promise.resolve(beantworte(text));
    holen.then(A => { if (sofort) fertig(A); else setTimeout(() => fertig(A), Math.max(0, 900 - (Date.now() - t0))); });
    function fertig(A: Antwort) {
      if (id !== lauf || !offen) return;
      const conf = A.conf ? `<span class="conf">Sicherheit <span class="m"><i style="width:${A.conf}%"></i></span>${A.conf} %</span>` : "";
      body.innerHTML = `<div class="ans"><div class="q">${esc(text)}</div><div class="a" id="atext"></div>
        <div class="why"><b style="font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--ink3)">So bin ich darauf gekommen</b><ol>${A.why.map(x => `<li>${esc(x)}</li>`).join("")}</ol></div>
        <div class="meta"><span>Quellen:</span>${A.q.map(q => `<a class="chip" href="#/${q[0]}">${esc(q[1])}</a>`).join("")}<span style="margin-left:auto">${conf}</span></div>
        ${A.von ? `<div class="herkunft">${ico("ki")} Antwort: ${esc(A.von)}</div>` : ""}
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
