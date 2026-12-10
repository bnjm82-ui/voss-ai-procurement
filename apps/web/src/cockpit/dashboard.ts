/**
 * Executive-Übersicht mit rollenbasierten Startseiten.
 * Investor/Bank sieht Kostenstabilität, Mittelabfluss und Governance, Architektur sieht Modell und Fristen,
 * GU/TU sieht Vergabeerfolg und Durchlaufzeit, der Einkauf seine Freigaben. Alle Zahlen kommen aus den Projektdaten.
 */
import { ico } from "./icons";
import { F, HEUTE, VD, VE, esc, fmt, lage, mittelabfluss, type PaketLage, type Risiko } from "./kennzahlen";
import { fragFeld } from "./frag";
import { loc, tr } from "../i18n";

const KW = (kw: unknown) => tr("KW {kw}", { kw }), BKP = (k: string) => tr("BKP {k}", { k }), STF = (s: unknown) => tr("Stufe {s}", { s });

export type Rolle = "investor" | "bauherr" | "planer" | "gu" | "einkauf";
const ROLLEN_DE: Record<Rolle, { n: string; wer: string; ic: string; titel: string; satz: string }> = {
  investor: { n: "Investor & Bank", wer: "Investoren, Banken, Versicherer, Institute", ic: "bank", titel: "Kostenstabilität und Risiko auf einen Blick", satz: "Prognose gegen Budget, Mittelabfluss, Risiken und Governance. Jede Zahl ist bis zum Angebot und zur Freigabe nachvollziehbar." },
  bauherr: { n: "Bauherr & Entwickler", wer: "Bauherrschaften, Projektentwickler, Gesellschaften", ic: "building", titel: "Ihr Projekt, entscheidungsreif vorbereitet", satz: "Was kostet es, wo weicht es ab, was wartet auf Ihre Freigabe. Die Agenten bereiten vor, Sie entscheiden." },
  planer: { n: "Architektur & Planung", wer: "Architektur, Fachplanung, Bauleitung", ic: "plan", titel: "Vom Modell zum Leistungsverzeichnis", satz: "Mengen kommen aus dem Gebäudemodell, Fristen aus dem Bauprogramm. Ein Klick auf ein Paket zeigt es im Modell." },
  gu: { n: "GU / TU & Bau", wer: "General- und Totalunternehmen, Bauunternehmen", ic: "helmet", titel: "Vergaben schneller und mit Marge abschliessen", satz: "Vergabeerfolg je Paket, Durchlaufzeit und offene Entscheide. Verhandlungsspielraum wird sichtbar, bevor er verloren geht." },
  einkauf: { n: "Einkauf", wer: "Einkauf, Projektsteuerung", ic: "cart", titel: "Heute zu tun", satz: "Offene Freigaben, nahe Bestellfristen und was die Agenten gerade erledigen." }
};
export const ROLLEN = Object.fromEntries(Object.entries(ROLLEN_DE).map(([k, r]) => [k, { ...r, n: tr(r.n), wer: tr(r.wer), titel: tr(r.titel), satz: tr(r.satz) }])) as typeof ROLLEN_DE;
const ROLLE_SERVER: Record<string, Rolle> = { geschaeftsleitung: "bauherr", einkaufsleitung: "gu", einkauf: "einkauf", lesen: "investor", admin: "bauherr" };

const w = window as any;
export function aktuelleRolle(): Rolle {
  const q = /[?&]rolle=([a-z]+)/.exec(location.hash)?.[1] as Rolle | undefined;
  if (q && ROLLEN[q]) { w.VSTORE.set("rolle", q); return q; }
  const s = w.VSTORE.get("rolle", null) as Rolle | null;
  if (s && ROLLEN[s]) return s;
  return (w.VICH && ROLLE_SERVER[w.VICH.rolle]) || "bauherr";
}

/* ---------- Bausteine ---------- */
const SC = ["var(--sA)", "var(--sB)", "var(--sC)"];
const ST = ["A", "B", "C"];
const count = (v: number, f: "mio" | "int" | "pct" | "dec1" | "k", txt?: string) => `<span data-count="${v}" data-f="${f}">${txt ?? zahl(v, f)}</span>`;
export function zahl(v: number, f: string) {
  if (f === "mio") return fmt.mio(v);
  if (f === "k") return fmt.k(v);
  if (f === "pct") return fmt.pct(v);
  if (f === "dec1") return fmt.n(v, 1);
  return fmt.n(Math.round(v));
}
interface Kachel { lb: string; v: string; unit?: string; d: string; meter?: number; tip?: string; focus?: boolean; go?: string }
const kachel = (k: Kachel) => `<div class="xk ${k.focus ? "focus" : ""}" ${k.tip ? `data-tip="${esc(k.tip)}"` : ""} ${k.go ? `data-go="${k.go}" style="cursor:pointer"` : ""}><div class="lb">${k.lb}</div><div class="v">${k.v}${k.unit ? `<small>${k.unit}</small>` : ""}</div><div class="d">${k.d}</div>${k.meter != null ? `<div class="meter"><i data-w="${Math.max(0, Math.min(100, k.meter))}"></i></div>` : ""}</div>`;
const karte = (titel: string, sub: string, inhalt: string, extra = "") => `<div class="card"><div class="hd"><div><h3>${titel}</h3>${sub ? `<p class="sub">${sub}</p>` : ""}</div>${extra}</div>${inhalt}</div>`;

function risikoListe(R: Risiko[], n = 5) {
  if (!R.length) return `<p class="muted">${tr("Keine offenen Risiken.")}</p>`;
  return `<div class="rlist">${R.slice(0, n).map(r => `<div class="ritem" data-open="${r.x.p.k}" data-bkp="${r.x.p.k}"><i class="sev ${r.sev}" title="${tr("Risiko")} ${tr(r.sev)}"></i><div><b>${BKP(r.x.p.k)} · ${esc(r.x.p.n)}</b><small>${r.gruende.map(esc).join(" · ")}</small></div><div class="amt">${fmt.chfk(r.x.p.o)}<small class="muted">${tr(r.sev)}</small></div></div>`).join("")}</div>`;
}
function freigabeListe(L: PaketLage[], n = 6) {
  if (!L.length) return `<p class="muted">${tr("Alle Freigaben erledigt.")}</p>`;
  return `<div class="rlist">${L.slice(0, n).map(x => `<div class="ritem" data-go-flow="${x.p.k}" data-bkp="${x.p.k}"><i class="sev" style="background:${SC[x.l]}"></i><div><b>${BKP(x.p.k)} · ${esc(x.p.n)}</b><small>${STF(ST[x.l])} · ${VE().STUFE_WER[x.l]} · <span class="nw">${tr("bestellen bis KW {kw}", { kw: x.bestell })}</span></small></div><div class="amt">${fmt.chfk(x.p.o)}<small class="${x.d > 0 ? "" : "muted"}" style="${x.d > 0 ? "color:var(--bad)" : ""}">${fmt.pct(x.d)}</small></div></div>`).join("")}</div>${L.length > n ? `<p class="foot-note">${tr("und {n} weitere", { n: L.length - n })} · <a href="#/port">${tr("alle Pakete")}</a></p>` : ""}`;
}
function fristenListe(L: PaketLage[], n = 6) {
  const max = Math.max(...L.slice(0, n).map(x => x.p.mk)) + 2;
  return `<div class="rlist">${L.slice(0, n).map(x => { const rest = x.bestell - HEUTE; return `<div class="ritem" data-open="${x.p.k}" data-bkp="${x.p.k}"><i class="sev ${rest <= 1 ? "hoch" : rest <= 4 ? "mittel" : "tief"}"></i><div><b>${BKP(x.p.k)} · ${esc(x.p.n)}</b><small>${tr("Lieferzeit {lz} Wo. · Montage ab KW {mk}", { lz: x.p.lz, mk: x.p.mk })}</small><div class="stack" style="height:6px;margin-top:8px;background:transparent;position:relative"><i style="position:absolute;left:${(HEUTE / max) * 100}%;width:${Math.max(1, (x.bestell - HEUTE) / max * 100)}%;background:var(--line2)"></i><i style="position:absolute;left:${(x.bestell / max) * 100}%;width:${(x.p.mk - x.bestell) / max * 100}%;background:${SC[x.l]};opacity:.85"></i></div></div><div class="amt">${KW(x.bestell)}<small class="muted">${rest < 0 ? tr("überfällig") : rest === 0 ? tr("diese Woche") : tr("in {n} Wo.", { n: rest })}</small></div></div>`; }).join("")}</div>`;
}

function abflussChart() {
  const { W, b, o } = mittelabfluss(), X0 = 46, X1 = 700, Y0 = 14, Y1 = 214, max = Math.ceil(Math.max(b[W], o[W]) / 5e5) * 5e5;
  const x = (k: number) => X0 + (k - 1) / (W - 1) * (X1 - X0), y = (v: number) => Y1 - v / max * (Y1 - Y0);
  const path = (a: number[]) => a.slice(1).map((v, i) => `${i ? "L" : "M"}${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join("");
  let grid = "";
  for (let v = 0; v <= max; v += max / 4) grid += `<line x1="${X0}" x2="${X1}" y1="${y(v)}" y2="${y(v)}"/><text x="${X0 - 8}" y="${y(v) + 4}" text-anchor="end">${fmt.n(v / 1e6, 1)}</text>`;
  const xt = [1, 9, 18, 27, 36, 44].map(k => `<text x="${x(k)}" y="${Y1 + 18}" text-anchor="middle">${KW(k)}</text>`).join("");
  const hw = x(HEUTE);
  const svg = `<svg viewBox="0 0 760 240" role="img" aria-label="${tr("Kumulierter Mittelabfluss 2027 in Mio. CHF, Budget gegenüber Prognose")}">
    <g class="grid ax">${grid}${xt}</g>
    <line x1="${hw}" x2="${hw}" y1="${Y0}" y2="${Y1}" stroke="var(--swiss)" stroke-width="1.5" stroke-dasharray="2 3"/><text x="${hw + 5}" y="${Y0 + 10}" class="lbl" fill="var(--swiss)">${tr("heute")}</text>
    <path d="${path(b)}" fill="none" stroke="var(--ink3)" stroke-width="2" stroke-dasharray="5 4"/>
    <path d="${path(o)}" fill="none" stroke="var(--acc)" stroke-width="2.25" class="draw" style="--len:1400"/>
    <path d="${path(o)}L${x(W)},${Y1}L${x(1)},${Y1}Z" fill="var(--acc)" opacity=".06"/>
    <text x="${X1 + 6}" y="${y(o[W]) - 4}" class="lbl" fill="var(--ink)">${tr("Prognose")} ${fmt.mio(o[W])}</text>
    <text x="${X1 + 6}" y="${y(b[W]) + 14}" class="lbl" fill="var(--ink3)">${tr("Budget")} ${fmt.mio(b[W])}</text>
    <line class="xh" x1="0" x2="0" y1="${Y0}" y2="${Y1}" style="display:none"/>
    <circle class="xd" r="4" fill="var(--acc)" stroke="var(--s1)" stroke-width="2" style="display:none"/>
    <rect class="hit" x="${X0}" y="${Y0}" width="${X1 - X0}" height="${Y1 - Y0}"/>
  </svg>`;
  const tab = `<details class="tabview"><summary>${tr("Als Tabelle")}</summary><table><thead><tr><th>${tr("KW")}</th><th class="r">${tr("Budget kumuliert")}</th><th class="r">${tr("Prognose kumuliert")}</th></tr></thead><tbody>${[4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44].map(k => `<tr><td>${KW(k)}</td><td class="r">${fmt.chf(b[k])}</td><td class="r">${fmt.chf(o[k])}</td></tr>`).join("")}</tbody></table></details>`;
  const halb = o.findIndex(v => v >= o[W] / 2);
  return karte(tr("Mittelabfluss 2027"), tr("Kumuliert in Mio. CHF. 50 % der Prognose fliessen bis KW {kw} ab. Annahme: Lieferungen 30 % bei Bestellung, Rest ab Montage.", { kw: halb }),
    `<div class="chart" id="abfluss">${svg}<div class="ctip"></div></div><div class="legend2"><span><i style="background:var(--acc)"></i>${tr("Prognose (Bestangebote)")}</span><span><i class="dash"></i>${tr("Budget (Kostenvoranschlag)")}</span></div>${tab}`);
}

function abweichungChart(L: PaketLage[], titel: string, sub: string) {
  const top = L.slice().sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 10);
  const m = Math.max(...top.map(x => Math.abs(x.delta))) || 1, H = 26, W0 = 200, MID = 455, SPAN = 165;
  const rows = top.map((x, i) => { const len = Math.abs(x.delta) / m * SPAN, neg = x.delta < 0, yy = i * H + 4;
    return `<g class="bar" data-tip="${BKP(x.p.k)} ${esc(x.p.n)}<br>${tr("Budget")} ${fmt.chf(x.p.b)} · ${tr("Angebot")} ${fmt.chf(x.p.o)}<br>${neg ? tr("Einsparung") : tr("Mehrkosten")} ${fmt.chf(Math.abs(x.delta))} (${fmt.pct(x.d)})" data-open="${x.p.k}" style="cursor:pointer">
      <text x="0" y="${yy + 14}" class="ax" fill="var(--ink2)" font-size="12"><tspan font-weight="650" fill="var(--ink)">${x.p.k}</tspan> ${esc(x.p.n.length > 24 ? x.p.n.slice(0, 23) + "…" : x.p.n)}</text>
      <rect x="${neg ? MID - len : MID}" y="${yy + 3}" width="${Math.max(2, len)}" height="14" rx="3" fill="${neg ? "var(--acc)" : "var(--sC)"}"/>
      <text x="${neg ? MID - len - 6 : MID + len + 6}" y="${yy + 14}" text-anchor="${neg ? "end" : "start"}" font-size="11.5" fill="var(--ink2)" font-weight="600">${neg ? "−" : "+"}${fmt.k(Math.abs(x.delta))}k</text></g>`; }).join("");
  const svg = `<svg viewBox="0 0 680 ${top.length * H + 10}" role="img" aria-label="${esc(titel)}"><line x1="${MID}" x2="${MID}" y1="0" y2="${top.length * H + 6}" stroke="var(--line2)"/>${rows}</svg>`;
  void W0;
  return karte(titel, sub, `<div class="chart">${svg}</div><div class="legend2"><span><i style="background:var(--acc);height:8px;width:10px"></i>${tr("unter Budget")}</span><span><i style="background:var(--sC);height:8px;width:10px"></i>${tr("über Budget")}</span><span class="muted">${tr("in Tausend CHF · Klick öffnet das Paket")}</span></div>`);
}

function governance(x: ReturnType<typeof lage>) {
  const pf = x.pf;
  return karte(tr("Governance"), tr("Wer entscheidet, und ist es belegt?"), `
    <div class="stack" aria-label="${tr("Verteilung der Freigabestufen")}">${pf.st.map((s: any, i: number) => `<i data-w="${s.n / pf.n * 100}" style="width:0;background:${SC[i]}" data-tip="${tr("Stufe {s}: {n} Pakete · {v}", { s: ST[i], n: s.n, v: fmt.chfk(s.v) })}"></i>`).join("")}</div>
    <div class="legend" style="margin-top:10px">${pf.st.map((s: any, i: number) => `<span><i style="background:${SC[i]}"></i>${STF(ST[i])} · ${s.n}</span>`).join("")}</div>
    <div class="kv">
      <span>${tr("Freigaben durch Menschen")}</span><b>${tr("{a} von {b}", { a: pf.n - pf.st[0].n, b: pf.n })}</b>
      <span>${tr("davon Geschäftsleitung (Stufe C)")}</span><b>${pf.st[2].n} · ${fmt.chfk(pf.st[2].v)}</b>
      <span>${tr("Bereits freigegeben")}</span><b>${x.vergeben}</b>
      <span>${tr("Prüfprotokoll")}</span><b style="color:var(--ok)">${ico("check", "")}${tr("lückenlos, SHA-256")}</b>
      <span>${tr("Regelwerk")}</span><b>${tr("A bis {a} · B bis {b}", { a: fmt.chfk(VE().state.A), b: fmt.chfk(VE().state.B) })}</b>
    </div>`);
}

function bimMini(L: PaketLage[]) {
  const VB = w.VB, ks = (["271", "221", "273", "281", "282", "251", "258", "90", "283"] as string[]).filter(k => VB.COL[k] && L.some(x => x.p.k === k));
  VB.st.floor = 1;
  return `<div class="card bimmini"><div class="hd"><div><h3>${tr("Pakete im Gebäudemodell · 1. OG")}</h3><p class="sub">${tr("Maus über ein Paket: es leuchtet im Modell auf. Klick öffnet die Vergabe.")}</p></div><button class="btn sm" data-go="bim">${tr("Modell öffnen")} ${ico("arrow")}</button></div>
    <div class="sheet" id="minisheet"><svg viewBox="${VB.planVB()}">${VB.planSVG(1)}</svg></div>
    <div class="pk">${ks.map(k => `<span class="chip" data-hl="${k}" data-open="${k}"><i style="background:${VB.COL[k]}"></i>${k} ${esc(VB.LBL[k])}</span>`).join("")}</div></div>`;
}

const AGF: [string, string, (p: any) => string][] = [
  ["bim", "BIM-Agent", p => tr("Mengen für BKP {k} aus {src} abgeleitet: {q}", { k: p.k, src: p.src, q: p.q })],
  ["lv", "LV-Agent", p => tr("Leistungsverzeichnis BKP {k} aktualisiert ({n} Positionen)", { k: p.k, n: (VD().LV[p.k] || []).length })],
  ["src", "Sourcing-Agent", p => tr("{n} Bieter für BKP {k} geprüft", { n: VE().bieterFuer(p.k).length, k: p.k })],
  ["ana", "Analyse-Agent", p => tr("Preisspiegel BKP {k}: Bestbieter {d} zum Budget", { k: p.k, d: fmt.pct((p.o / p.b - 1) * 100) })],
  ["com", "Compliance-Agent", p => tr("BKP {k}: Freigabe Stufe {s} bestätigt", { k: p.k, s: ST[VE().level(p).l] })],
  ["log", "Logistik-Agent", p => tr("Bestellfenster BKP {k} überwacht: bis KW {kw}", { k: p.k, kw: VE().bestellKW(p) })]
];
const feed: { ic: string; a: string; m: string; t: Date }[] = [];
function feedNeu() { const P = VD().P, p = P[Math.floor(Math.random() * P.length)], a = AGF[Math.floor(Math.random() * AGF.length)]!; feed.unshift({ ic: a[0], a: tr(a[1]), m: a[2](p), t: new Date() }); feed.length = Math.min(feed.length, 7); }
const feedHTML = () => feed.map(f => `<div class="it"><div class="dot">${ico(f.ic)}</div><div><b>${f.a}</b> · <span class="muted">${f.t.toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span><small>${esc(f.m)}</small></div></div>`).join("");
const agentenKarte = () => { if (!feed.length) for (let i = 0; i < 6; i++) feedNeu(); return karte(`<span class="pulse"></span>${tr("Agenten live")}`, tr("Was die Agenten gerade vorbereiten"), `<div class="feed" id="xfeed">${feedHTML()}</div>`, `<span class="tag">${tr("Simulation")}</span>`); };

/* ---------- KI-Lagebericht ---------- */
function lagebericht(r: Rolle, x: ReturnType<typeof lage>) {
  const R = x.risiken, r1 = R[0], f1 = x.fristen[0], ab = mittelabfluss(), halb = ab.o.findIndex(v => v >= ab.o[ab.W]! / 2);
  const s: Record<Rolle, string> = {
    investor: [tr(x.abw > 0 ? "Die Prognose liegt mit <b>{to}</b> <b>{abw}</b> über dem Budget ({tb})." : "Die Prognose liegt mit <b>{to}</b> <b>{abw}</b> unter dem Budget ({tb}).", { to: fmt.chfk(x.to), abw: fmt.pct(x.abw), tb: fmt.chfk(x.tb) }),
      tr("{n} Vergaben mit {v} warten noch auf menschliche Freigabe.", { n: x.offen.length, v: fmt.chfk(x.offenVol) }),
      r1 ? tr("Grösstes Einzelrisiko ist <b>BKP {k} {name}</b> ({g}).", { k: r1.x.p.k, name: esc(r1.x.p.n), g: esc(r1.gruende[0] ?? "") }) : "",
      tr("Die Hälfte des Mittelbedarfs fällt bis KW {kw} an.", { kw: halb })].filter(Boolean).join(" "),
    bauherr: [tr("{n} Vergaben warten auf Freigabe, {c} davon bei der Geschäftsleitung.", { n: x.offen.length, c: x.offenC.length }),
      tr("Insgesamt liegt das Projekt <b>{abw}</b> zum Budget: {g} Einsparungen stehen {m} Mehrkosten gegenüber.", { abw: fmt.pct(x.abw), g: fmt.chfk(x.gewinn), m: fmt.chfk(x.mehr) }),
      r1 ? tr("Zuerst ansehen: <b>BKP {k} {name}</b>. Grund: {g}.", { k: r1.x.p.k, name: esc(r1.x.p.n), g: esc(r1.gruende[0] ?? "") }) : ""].filter(Boolean).join(" "),
    planer: [tr("Alle {n} Pakete sind mit Mengen aus dem Gebäudemodell hinterlegt, {lv} LV-Positionen sind erzeugt.", { n: x.L.length, lv: fmt.n(x.lvPos) }),
      f1 ? tr("{n} Pakete müssen in den nächsten vier Wochen bestellt werden, zuerst <b>BKP {k} {name}</b> bis KW {kw}.", { n: x.bald.length, k: f1.p.k, name: esc(f1.p.n), kw: f1.bestell }) : tr("{n} Pakete müssen in den nächsten vier Wochen bestellt werden.", { n: x.bald.length })].join(" "),
    gu: [tr(x.netto >= 0 ? "Vergabevolumen {v}, netto <b>{d} unter</b> Budget." : "Vergabevolumen {v}, netto <b>{d} über</b> Budget.", { v: fmt.chfk(x.to), d: fmt.chfk(Math.abs(x.netto)) }),
      tr("Mit Agenten dauert eine Vergabe im Schnitt <b>{a} statt {m} Arbeitstage</b>.", { a: fmt.n(x.pf.da, 1), m: fmt.n(x.pf.dm, 1) }),
      f1 ? tr("{n} Entscheide sind offen; die nächste Bestellfrist ist KW {kw} (BKP {k}).", { n: x.offen.length, kw: f1.bestell, k: f1.p.k }) : tr("{n} Entscheide sind offen.", { n: x.offen.length })].join(" "),
    einkauf: [tr("Heute stehen <b>{n} Freigaben</b> an, {b} Bestellfristen fallen in die nächsten vier Wochen.", { n: x.offen.length, b: x.bald.length }),
      r1 ? tr("Priorität: <b>BKP {k} {name}</b> ({g}).", { k: r1.x.p.k, name: esc(r1.x.p.n), g: esc(r1.gruende.join(", ")) }) : "",
      tr("{n} Routinevergaben erledigen die Agenten autonom mit Protokoll.", { n: x.pf.st[0].n })].filter(Boolean).join(" ")
  };
  const quellen = [["port", tr("{n} BKP-Pakete", { n: x.L.length })], ["bieter", tr("{n} Bieter", { n: VD().BIETER.length })], ["kpi", tr("Regelwerk A/B/C")], ...(r1 ? [[`flow?k=${r1.x.p.k}&s=1`, tr("Preisspiegel BKP {k}", { k: r1.x.p.k })]] : [])];
  return `<div class="brief"><div class="orb">${ico("ki")}</div><div>
    <div class="k">${tr("KI-Lagebericht")} <span class="tag acc" style="text-transform:none;letter-spacing:0">${tr("aus Projektdaten berechnet")}</span></div>
    <p class="txt" id="brieftxt">${s[r]}</p>
    <div class="src">${tr("Quellen:")} ${quellen.map(q => `<a class="chip" href="#/${q[0]}">${q[1]}</a>`).join("")}</div>
    <div class="ask">${fragFeld(r)}</div></div></div>`;
}

/* ---------- Ansicht ---------- */
export function uebersicht() {
  const r = aktuelleRolle(), R = ROLLEN[r], x = lage(), pf = x.pf;
  const proj = VD().projekt;
  const K: Record<Rolle, Kachel[]> = {
    investor: [
      { lb: `${ico("coins")} ${tr("Prognose Endkosten")}`, v: count(x.to, "mio"), unit: tr("Mio. CHF"), d: `<b class="${x.abw > 0 ? "dn" : "up"}">${fmt.pct(x.abw)}</b> ${tr("zum Budget {b} Mio.", { b: fmt.mio(x.tb) })}`, focus: true, tip: tr("Summe der Bestangebote aller BKP-Pakete") },
      { lb: `${ico("risk")} ${tr("Offenes Kostenrisiko")}`, v: count(x.kostenrisikoOffen, "k"), unit: tr("Tsd. CHF"), d: tr("{n} offene Pakete über Budget", { n: x.L.filter(l => !l.vergeben && l.delta > 0).length }), tip: tr("Summe der Mehrkosten in noch nicht freigegebenen Paketen") },
      { lb: `${ico("risk")} ${tr("Risiken hoch")}`, v: count(x.risiken.filter(q => q.sev === "hoch").length, "int"), d: tr("{n} Pakete mit Hinweisen insgesamt", { n: x.risiken.length }) },
      { lb: `${ico("audit")} ${tr("Menschliche Freigaben")}`, v: count(pf.n - pf.st[0].n, "int"), unit: `/ ${pf.n}`, d: tr("lückenlos im Prüfprotokoll"), meter: (pf.n - pf.st[0].n) / pf.n * 100 }
    ],
    bauherr: [
      { lb: `${ico("coins")} ${tr("Budget")}`, v: count(x.tb, "mio"), unit: tr("Mio. CHF"), d: tr("{n} BKP-Pakete · {w} Einheiten", { n: pf.n, w: proj.whg ?? "–" }) },
      { lb: `${ico("trend")} ${tr("Prognose")}`, v: count(x.to, "mio"), unit: tr("Mio. CHF"), d: `<b class="${x.abw > 0 ? "dn" : "up"}">${fmt.pct(x.abw)}</b> ${tr("zum Budget")}`, focus: true },
      { lb: `${ico("trend")} ${tr("Einsparungen")}`, v: count(x.gewinn, "k"), unit: tr("Tsd. CHF"), d: tr("bei {n} Paketen unter Budget", { n: x.L.filter(l => l.delta < 0).length }) },
      { lb: `${ico("person")} ${tr("Offene Freigaben")}`, v: count(x.offen.length, "int"), d: `<b class="wn">${x.offenC.length}</b> ${tr("bei der Geschäftsleitung")} · ${fmt.chfk(x.offenVol)}`, go: "port" }
    ],
    planer: [
      { lb: `${ico("bim")} ${tr("Pakete aus dem Modell")}`, v: count(pf.n, "int"), d: tr("Mengen aus IFC abgeleitet"), meter: 100 },
      { lb: `${ico("lv")} ${tr("LV-Positionen")}`, v: count(x.lvPos, "int"), d: tr("nach NPK-Struktur erzeugt") },
      { lb: `${ico("clock")} ${tr("Nächste Bestellfrist")}`, v: KW(count(x.fristen[0]?.bestell ?? 0, "int")), d: x.fristen[0] ? `${BKP(x.fristen[0].p.k)} ${esc(x.fristen[0].p.n)}` : "–", focus: true },
      { lb: `${ico("risk")} ${tr("Fristen ≤ 4 Wochen")}`, v: count(x.bald.length, "int"), d: tr("Pakete jetzt ausschreiben") }
    ],
    gu: [
      { lb: `${ico("coins")} ${tr("Vergabevolumen")}`, v: count(x.to, "mio"), unit: tr("Mio. CHF"), d: tr("{n} Pakete nach BKP", { n: pf.n }) },
      { lb: `${ico("trend")} ${tr("Vergabeerfolg netto")}`, v: count(x.netto, "k"), unit: tr("Tsd. CHF"), d: tr("{g} unter, {m} über Budget", { g: fmt.chfk(x.gewinn), m: fmt.chfk(x.mehr) }), focus: true },
      { lb: `${ico("clock")} ${tr("Durchlaufzeit je Vergabe")}`, v: count(pf.da, "dec1"), unit: tr("Tage"), d: tr("statt <b class=\"dn\">{n} Tage</b> manuell (Annahme)", { n: fmt.n(pf.dm, 1) }), meter: pf.da / pf.dm * 100 },
      { lb: `${ico("src")} ${tr("Bieter je Paket")}`, v: count(x.bieterJe, "dec1"), d: tr("{n} Bieter in der Liste", { n: VD().BIETER.length }) }
    ],
    einkauf: [
      { lb: `${ico("person")} ${tr("Offene Freigaben")}`, v: count(x.offen.length, "int"), d: `${x.offenB.length} ${STF("B")} · ${x.offenC.length} ${STF("C")}`, focus: true, go: "port" },
      { lb: `${ico("clock")} ${tr("Fristen ≤ 4 Wochen")}`, v: count(x.bald.length, "int"), d: x.fristen[0] ? tr("zuerst BKP {k} bis KW {kw}", { k: x.fristen[0].p.k, kw: x.fristen[0].bestell }) : "–" },
      { lb: `${ico("ki")} ${tr("Autonom vergeben")}`, v: count(pf.st[0].n, "int"), unit: `/ ${pf.n}`, d: tr("Stufe A bis {a}", { a: fmt.chfk(VE().state.A) }), meter: pf.st[0].n / pf.n * 100 },
      { lb: `${ico("clock")} ${tr("Durchlaufzeit")}`, v: count(pf.da, "dec1"), unit: tr("Tage"), d: tr("statt {n} Tage manuell (Annahme)", { n: fmt.n(pf.dm, 1) }) }
    ]
  };
  const RK = karte(tr("Risiken"), tr("nach Schwere und Volumen sortiert"), risikoListe(x.risiken), `<button class="btn sm ghost" data-ask="${esc(tr("Welche Risiken gibt es?"))}">${ico("ki")} ${tr("erklären")}</button>`);
  const FK = karte(tr("Wartet auf Freigabe"), `${tr("{n} Pakete", { n: x.offen.length })} · ${fmt.chfk(x.offenVol)}`, freigabeListe(x.offen));
  const TK = karte(tr("Nächste Bestellfristen"), tr("heute: KW {kw} / 2027 (Demo)", { kw: HEUTE }), fristenListe(x.fristen));
  const AB = abweichungChart(x.L, tr("Abweichung je Paket"), tr("Die zehn grössten Abweichungen zwischen Angebot und Budget"));
  const VG = abweichungChart(x.L, tr("Vergabeerfolg je Paket"), tr("Bestangebot gegenüber Budget, die zehn grössten Abweichungen"));
  const reihen: Record<Rolle, string[]> = {
    investor: [`<div class="xgrid x21">${abflussChart()}${RK}</div>`, `<div class="xgrid x11 mt">${governance(x)}${AB}</div>`],
    bauherr: [`<div class="xgrid x21">${AB}${FK}</div>`, `<div class="xgrid x21 mt">${abflussChart()}${RK}</div>`, `<div class="xgrid x21 mt">${bimMini(x.L)}${governance(x)}</div>`],
    planer: [`<div class="xgrid x21">${bimMini(x.L)}${TK}</div>`, `<div class="xgrid x11 mt">${RK}${agentenKarte()}</div>`],
    gu: [`<div class="xgrid x21">${VG}${FK}</div>`, `<div class="xgrid x11 mt">${TK}${agentenKarte()}</div>`],
    einkauf: [`<div class="xgrid x21">${FK}${agentenKarte()}</div>`, `<div class="xgrid x11 mt">${TK}${RK}</div>`]
  };
  const html = `
    <div class="xhead"><div class="t"><div class="eyebrow">${esc(proj.name)}${proj.fiktiv ? " · " + tr("fiktiv") : ""}</div><h2>${R.titel}</h2><p>${R.satz}</p></div>
      <div><div class="muted" style="font-size:12px;margin:0 0 6px 2px">${tr("Ansicht für")}</div><div class="rollen" role="tablist">${(Object.keys(ROLLEN) as Rolle[]).map(k => `<button role="tab" aria-selected="${k === r}" data-rolle="${k}" class="${k === r ? "on" : ""}" title="${esc(ROLLEN[k].wer)}">${ROLLEN[k].n}</button>`).join("")}</div></div></div>
    ${lagebericht(r, x)}
    <div class="xgrid xk4" style="margin-bottom:18px">${K[r].map(kachel).join("")}</div>
    ${reihen[r].join("")}
    ${vertrauensleiste()}`;
  return { title: tr("Übersicht"), crumb: `${R.n} · ${R.wer}`, html, mount: () => montiere() };
}

export function vertrauensleiste() {
  return `<div class="trustbar"><span><i class="ch"></i>${tr("Datenhaltung in der Schweiz")}</span><span>${ico("law")}${tr("ausgelegt auf revDSG")}</span><span>${ico("audit")}${tr("Prüfprotokoll SHA-256")}</span><span>${ico("layers")}${tr("BKP SN 506 500 · SIA 118")}</span><span>${ico("person")}${tr("Mensch entscheidet nach Stufe A/B/C")}</span></div>`;
}

/* ---------- Bewegung und Interaktion ---------- */
export function zaehle(root: ParentNode = document) {
  const shot = document.body.classList.contains("shot") || matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.querySelectorAll<HTMLElement>("[data-count]").forEach(el => {
    const ziel = +el.dataset.count!, f = el.dataset.f!;
    if (shot) { el.textContent = zahl(ziel, f); return; }
    const t0 = performance.now(), dur = 900;
    const step = (t: number) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = zahl(ziel * e, f); if (k < 1 && el.isConnected) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
  requestAnimationFrame(() => root.querySelectorAll<HTMLElement>("[data-w]").forEach(el => { el.style.width = el.dataset.w + "%"; }));
}

function montiere() {
  zaehle();
  const VB = w.VB;
  // Mittelabfluss: Fadenkreuz mit Werten
  const ch = document.querySelector<HTMLElement>("#abfluss");
  if (ch) {
    const { W, b, o } = mittelabfluss(), svg = ch.querySelector("svg")!, hit = svg.querySelector(".hit")!, xh = svg.querySelector<SVGLineElement>(".xh")!, xd = svg.querySelector<SVGCircleElement>(".xd")!, tip = ch.querySelector<HTMLElement>(".ctip")!;
    const X0 = 46, X1 = 700, Y0 = 14, Y1 = 214, max = Math.ceil(Math.max(b[W], o[W]) / 5e5) * 5e5;
    hit.addEventListener("mousemove", e => {
      const pt = svg.createSVGPoint(); pt.x = (e as MouseEvent).clientX; pt.y = (e as MouseEvent).clientY;
      const p = pt.matrixTransform(svg.getScreenCTM()!.inverse()), k = Math.max(1, Math.min(W, Math.round((p.x - X0) / (X1 - X0) * (W - 1) + 1)));
      const xx = X0 + (k - 1) / (W - 1) * (X1 - X0), yy = Y1 - o[k] / max * (Y1 - Y0);
      xh.setAttribute("x1", String(xx)); xh.setAttribute("x2", String(xx)); xh.style.display = ""; xd.setAttribute("cx", String(xx)); xd.setAttribute("cy", String(yy)); xd.style.display = "";
      tip.innerHTML = `<b>${KW(k)} / 2027</b><br>${tr("Prognose")} ${fmt.chfk(o[k])}<br>${tr("Budget")} ${fmt.chfk(b[k])}`; tip.style.display = "block";
      const r = ch.getBoundingClientRect(), sx = r.width / 760; tip.style.left = Math.min(r.width - 170, xx * sx + 12) + "px"; tip.style.top = Math.max(0, yy * sx - 30) + "px";
    });
    hit.addEventListener("mouseleave", () => { xh.style.display = "none"; xd.style.display = "none"; tip.style.display = "none"; });
  }
  // Modell: Paket leuchtet auf
  const sheet = document.querySelector<HTMLElement>("#minisheet");
  const zeichne = (k: string | null) => { if (!sheet) return; VB.st.hl = k; VB.st.floor = 1; sheet.querySelector("svg")!.innerHTML = VB.planSVG(1); document.querySelectorAll(".bimmini .chip").forEach(c => c.classList.toggle("on", (c as HTMLElement).dataset.hl === k)); };
  let hlTimer: ReturnType<typeof setTimeout> | undefined;
  const ueber = (e: Event) => { const t = (e.target as Element).closest<HTMLElement>("[data-hl],[data-bkp]"); if (!t || !sheet) return; const k = t.dataset.hl ?? t.dataset.bkp!; if (!VB.COL[k]) return; clearTimeout(hlTimer); zeichne(k); };
  const weg = (e: Event) => { const t = (e.target as Element).closest("[data-hl],[data-bkp]"); if (!t) return; clearTimeout(hlTimer); hlTimer = setTimeout(() => zeichne(null), 120); };
  const view = document.querySelector("#view")!;
  view.addEventListener("mouseover", ueber); view.addEventListener("mouseout", weg);
  // Agenten-Feed
  const iv = setInterval(() => { const f = document.querySelector("#xfeed"); if (!f) return; feedNeu(); f.innerHTML = feedHTML(); }, 2800);
  return () => { clearInterval(iv); view.removeEventListener("mouseover", ueber); view.removeEventListener("mouseout", weg); if (VB) VB.st.hl = null; };
}

/** Klicks in der Übersicht (Rollenwahl, Freigabe öffnen). Einmalig registriert. */
export function installiereUebersicht() {
  document.addEventListener("click", e => {
    const t = e.target as Element;
    const ro = t.closest<HTMLElement>("[data-rolle]");
    if (ro) { w.VSTORE.set("rolle", ro.dataset.rolle); if (/rolle=/.test(location.hash)) location.hash = "/home"; else w.VAPP.render(); return; }
    const fl = t.closest<HTMLElement>("[data-go-flow]");
    if (fl) { const f = F(); f.k = fl.dataset.goFlow; f.step = 2; f.ran[f.k] = true; f.auto = false; w.VAPP.go("flow"); }
  });
}
