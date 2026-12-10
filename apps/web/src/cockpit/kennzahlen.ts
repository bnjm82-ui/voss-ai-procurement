/**
 * Kennzahlen für die Executive-Ansichten: Lage, Risiken, offene Freigaben, Fristen, Mittelabfluss.
 * Alles wird aus den geladenen Projektdaten (window.VD) und der Fachlogik (window.VE) berechnet.
 */
import { dez, tr } from "../i18n";

const g = () => window as any;
export const VD = () => g().VD;
export const VE = () => g().VE;
export const F = () => g().VFLOW;

/** "Heute" im Referenzszenario (Kalenderwoche 2027), wie im Bestellfenster der Übersicht */
export const HEUTE = 6;

export interface PaketLage { p: any; l: number; d: number; delta: number; bestell: number; vergeben: boolean }

export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const de = (n: number, d = 0) => n.toLocaleString("de-CH", { minimumFractionDigits: d, maximumFractionDigits: d }).replace(".", dez());
export const fmt = {
  mio: (v: number) => de(v / 1e6, 2),
  k: (v: number) => de(Math.round(v / 1000)),
  chf: (v: number) => "CHF " + de(Math.round(v)),
  chfk: (v: number) => Math.abs(v) >= 1e6 ? `CHF ${de(v / 1e6, 2)} ${tr("Mio.")}` : `CHF ${de(Math.round(v / 1000))}k`,
  pct: (v: number, d = 1) => (v > 0 ? "+" : v < 0 ? "−" : "±") + de(Math.abs(v), d) + " %",
  n: de
};

export function pakete(): PaketLage[] {
  const ve = VE(), f = F();
  return VD().P.map((p: any) => ({ p, l: ve.level(p).l, d: (p.o / p.b - 1) * 100, delta: p.o - p.b, bestell: ve.bestellKW(p), vergeben: f?.dec?.[p.k]?.kind === "ok" }));
}

export function lage() {
  const L = pakete(), pf = VE().portfolio();
  const tb = pf.tb, to = pf.to;
  const gewinn = L.filter(x => x.delta < 0).reduce((a, x) => a - x.delta, 0);
  const mehr = L.filter(x => x.delta > 0).reduce((a, x) => a + x.delta, 0);
  const offen = L.filter(x => x.l > 0 && !x.vergeben).sort((a, b) => b.l - a.l || b.p.o - a.p.o);
  const vergeben = L.filter(x => x.vergeben).length;
  const fristen = L.filter(x => !x.vergeben).sort((a, b) => a.bestell - b.bestell);
  const bald = fristen.filter(x => x.bestell - HEUTE <= 4);
  const kostenrisikoOffen = L.filter(x => !x.vergeben && x.delta > 0).reduce((a, x) => a + x.delta, 0);
  const lvPos = Object.values(VD().LV as Record<string, unknown[]>).reduce((a, v) => a + v.length, 0);
  const bieterJe = L.reduce((a, x) => a + VE().bieterFuer(x.p.k).length, 0) / Math.max(1, L.length);
  return { L, pf, tb, to, abw: pf.abw, gewinn, mehr, netto: tb - to, offen, offenB: offen.filter(x => x.l === 1), offenC: offen.filter(x => x.l === 2), offenVol: offen.reduce((a, x) => a + x.p.o, 0), vergeben, fristen, bald, kostenrisikoOffen, lvPos, bieterJe, risiken: risiken(L) };
}

export interface Risiko { x: PaketLage; sev: "hoch" | "mittel" | "tief"; score: number; gruende: string[]; art: string[] }
export function risiken(L = pakete()): Risiko[] {
  const ve = VE(), out: Risiko[] = [];
  for (const x of L) {
    if (x.vergeben) continue;
    const gr: string[] = [], art: string[] = []; let s = 0;
    if (x.d > 5) { gr.push(tr("Angebot {p} über Budget ({v})", { p: fmt.pct(x.d), v: fmt.chfk(x.delta) })); art.push("Kosten"); s += x.d > 10 ? 3 : 2; }
    const rest = x.bestell - HEUTE;
    if (rest <= 3) { gr.push(rest < 0 ? tr("Bestellfrist KW {kw} überschritten", { kw: x.bestell }) : tr("Bestellung bis KW {kw} ({w})", { kw: x.bestell, w: rest === 0 ? tr("diese Woche") : tr("in {n} Wo.", { n: rest }) })); art.push("Termin"); s += rest <= 1 ? 3 : 2; }
    if (x.p.nw) { gr.push(tr("Neuer, nicht präqualifizierter Lieferant")); art.push("Lieferant"); s += 1.5; }
    if (x.p.kr === "Engpass" && x.p.lz >= 8) { gr.push(tr("Engpassgut mit {n} Wochen Lieferzeit", { n: x.p.lz })); art.push("Versorgung"); s += 1.5; }
    const fl = ve.vergleich(x.p.k).bid.reduce((a: number, b: any) => a + b.flags.length, 0);
    if (fl) { gr.push(fl > 1 ? tr("{n} Auffälligkeiten im Preisspiegel", { n: fl }) : tr("1 Auffälligkeit im Preisspiegel")); art.push("Angebote"); s += Math.min(1.5, fl * 0.5); }
    if (!gr.length) continue;
    const gew = s + Math.log10(Math.max(10_000, x.p.o)) - 4;
    out.push({ x, sev: s >= 3 ? "hoch" : s >= 2 ? "mittel" : "tief", score: gew, gruende: gr, art });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Kumulierter Mittelabfluss je Kalenderwoche. Annahme: Lieferungen 30 % bei Bestellung, Rest über 4 Wochen ab Montage; Werkleistungen über 6 Wochen ab Montage. */
export function mittelabfluss() {
  const W = 44, b: number[] = new Array(W + 1).fill(0), o: number[] = new Array(W + 1).fill(0);
  const add = (arr: number[], kw: number, v: number) => { const i = Math.max(1, Math.min(W, Math.round(kw))); arr[i] = (arr[i] ?? 0) + v; };
  for (const x of pakete()) {
    for (const [arr, v] of [[b, x.p.b], [o, x.p.o]] as const) {
      if (x.p.a === "W") for (let i = 0; i < 6; i++) add(arr, x.p.mk + i, v / 6);
      else { add(arr, x.bestell, v * 0.3); for (let i = 0; i < 4; i++) add(arr, x.p.mk + i, v * 0.7 / 4); }
    }
  }
  for (let i = 1; i <= W; i++) { b[i] = b[i]! + b[i - 1]!; o[i] = o[i]! + o[i - 1]!; }
  return { W, b: b as any[], o: o as any[] };
}
