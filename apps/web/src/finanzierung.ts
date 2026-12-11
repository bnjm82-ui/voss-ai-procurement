/**
 * Finanzen für Banken und Investoren (#/finanzen):
 *  - Prognose: Endkosten aus Budget, Vergaben, Nachträgen und Reserve mit Ampel, dazu die Terminprognose
 *  - Baukredit: Tranchen nach Baufortschritt, Nachweise je Tranche, Antrag an die Bank, Auszahlungen
 *  - Monatsbericht: Investorenbericht zum Drucken bzw. als PDF, Archiv mit eingefrorenen Kennzahlen
 *  - Datenraum: Dokumente für die Due Diligence mit Prüfsumme, Versionen und Zugriffsprotokoll
 * Offline-Demo: fiktive Daten, Änderungen bleiben auf dem Gerät. Serverbetrieb: über die API, protokolliert.
 */
import {
  antragHindernis, berichtKennzahlen, DATENRAUM_ORDNER, demoFinanzierung, kreditStand, KREDIT_NACHWEISE, planFortschritt, prognose, PROGNOSE_REGELN,
  type Baukredit, type BerichtKennzahlen, type DatenraumOrdner, type FinanzAmpel, type KreditStand, type PrognoseNachtrag, type NachweisArt,
  type Paket, type Prognose, type PrognoseRegeln, type TrancheStand, type TrancheStatus
} from "@voss/core";
import { api } from "./api";
import { F, HEUTE, VD, VE, esc, fmt, lage, mittelabfluss, risiken } from "./cockpit/kennzahlen";
import { ico } from "./cockpit/icons";
import { loc, sprache, tr } from "./i18n";
import { bestaetige, meldung } from "./ui";

const w = window as any;
const KW = (kw: unknown) => tr("KW {kw}", { kw });
const BKP = (k: string) => tr("BKP {k}", { k });
const datum = (d?: string | null) => (d ? new Date(d).toLocaleDateString(loc()) : "–");
const prozent = (v: number, d = 1) => fmt.n(v, d) + " %";

export const AMPEL: Record<FinanzAmpel, string> = { gruen: "im Plan", gelb: "beobachten", rot: "kritisch" };
const STATUS: Record<TrancheStatus, string> = { geplant: "geplant", faellig: "fällig, Nachweise fehlen", bereit: "bereit zum Abruf", beantragt: "bei der Bank beantragt", ausbezahlt: "ausbezahlt" };
const ORDNER: Record<string, string> = Object.fromEntries(DATENRAUM_ORDNER.map(o => [o.id, o.n]));
const ampel = (a: FinanzAmpel, text?: string) => `<span class="fz-ampel ${a}"><i></i>${text ?? tr(AMPEL[a])}</span>`;

/* ---------- Datenquelle ---------- */

export interface Bericht { id?: string; monat: string; kennzahlen: BerichtKennzahlen; kommentar: string; erstellt_am?: string; erstellt_von?: string | null }
interface Rechte { pflegen: boolean; beantragen: boolean; bericht: boolean; hochladen: boolean; loeschen: boolean }
export interface FinStand { heute_kw: number; kredit: Baukredit; regeln: PrognoseRegeln; nachtraege: PrognoseNachtrag[]; prognose: Prognose; kreditstand: KreditStand; berichte: Bericht[]; darf: Rechte }
export interface Dokument { id: string; ordner: DatenraumOrdner; name: string; typ: string; groesse: number; sha256: string; version: number; vertraulich: boolean; hochgeladen_am: string; hochgeladen_von: string | null; abrufe: number }
interface Zugriff { zeit: string; aktion: "hochgeladen" | "heruntergeladen" | "geloescht"; dokument: string | null; version: number | null; benutzer: string | null }
interface Datenraum { dokumente: Dokument[]; zugriffe: Zugriff[] }

interface Quelle {
  demo: boolean;
  laden(): Promise<FinStand>;
  kredit(k: Baukredit): Promise<void>;
  regeln(r: PrognoseRegeln): Promise<void>;
  fortschritt(m: { prozent: number; datum: string; notiz: string }): Promise<void>;
  nachweis(nr: number, art: NachweisArt, erfuellt: boolean, dokument: string | null): Promise<void>;
  beantragen(nr: number): Promise<void>;
  auszahlung(nr: number, betrag: number, datum: string): Promise<void>;
  bericht(monat: string, kommentar: string): Promise<Bericht>;
  datenraum(): Promise<Datenraum>;
  hochladen(f: File, ordner: DatenraumOrdner, vertraulich: boolean): Promise<void>;
  herunterladen(d: Dokument): Promise<void>;
  loeschen(d: Dokument): Promise<void>;
}

/** Vergaben aus den Entscheiden der Sitzung: BKP → Vergabesumme */
function vergaben(): Record<string, number> {
  const dec = F()?.dec ?? {}, out: Record<string, number> = {};
  for (const p of VD().P as Paket[]) if (dec[p.k]?.kind === "ok") out[p.k] = p.o;
  return out;
}
/** Nachträge aus dem Nachtragsmodul, sobald es geladen ist */
const nachtraegeAusModul = (): PrognoseNachtrag[] => (Array.isArray(w.VNACHTRAEGE) ? (w.VNACHTRAEGE as PrognoseNachtrag[]) : []);

function speichern(f: File): Promise<string> {
  return new Promise((ok, fehler) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => fehler(r.error);
    r.readAsDataURL(f);
  });
}
async function sha256(b: ArrayBuffer): Promise<string> {
  if (!crypto?.subtle) return "";
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map(x => x.toString(16).padStart(2, "0")).join("");
}
function laden(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

function offlineQuelle(): Quelle {
  const S = w.VSTORE, P = () => VD().P as Paket[];
  const demo = demoFinanzierung(P(), HEUTE);
  const zustand = () => S.get("finanzierung", null) as { kredit: Baukredit; regeln: PrognoseRegeln; berichte: Bericht[] } | null
    ?? { kredit: demo.kredit, regeln: { ...PROGNOSE_REGELN }, berichte: demo.berichte.map(k => ({ monat: k.monat, kennzahlen: k, kommentar: tr("Demo"), erstellt_von: tr("Demo") })) };
  const sichern = (z: ReturnType<typeof zustand>) => S.set("finanzierung", z);
  // Datenraum der Demo: Beispieldokumente und eigene Dateien nur im Speicher dieser Sitzung
  const blobs = new Map<string, Blob>();
  const raum: Datenraum = { dokumente: [], zugriffe: [] };
  const start = Date.parse("2027-01-20T09:00:00Z");
  demo.dokumente.forEach((d, i) => {
    const id = "demo-" + i, b = new Blob([d.text], { type: "text/plain" });
    blobs.set(id, b);
    raum.dokumente.push({ id, ordner: d.ordner, name: d.name, typ: d.typ, groesse: b.size, sha256: "", version: 1, vertraulich: Boolean(d.vertraulich), hochgeladen_am: new Date(start + i * 36e5).toISOString(), hochgeladen_von: tr("Demo"), abrufe: 0 });
  });
  void Promise.all(raum.dokumente.map(async d => { d.sha256 = await sha256(await blobs.get(d.id)!.arrayBuffer()); }));
  const log = (aktion: Zugriff["aktion"], d: Dokument) => raum.zugriffe.unshift({ zeit: new Date().toISOString(), aktion, dokument: d.name, version: d.version, benutzer: tr("Sie (Demo)") });
  const kredit = (fn: (k: Baukredit) => void) => { const z = zustand(); fn(z.kredit); sichern(z); };
  const tranche = (k: Baukredit, nr: number) => { const t = k.tranchen.find(t => t.nr === nr); if (!t) throw new Error(tr("Tranche nicht gefunden")); return t; };
  const heute = () => new Date().toISOString().slice(0, 10);
  return {
    demo: true,
    async laden() {
      const z = zustand();
      const pr = prognose({ P: P(), vergeben: vergaben(), nachtraege: nachtraegeAusModul(), heuteKW: HEUTE, regeln: z.regeln });
      return { heute_kw: HEUTE, kredit: z.kredit, regeln: z.regeln, nachtraege: nachtraegeAusModul(), prognose: pr, kreditstand: kreditStand(z.kredit, pr.summe.prognose, P()), berichte: [...z.berichte].sort((a, b) => b.monat.localeCompare(a.monat)), darf: { pflegen: true, beantragen: true, bericht: true, hochladen: true, loeschen: true } };
    },
    async kredit(k) { kredit(alt => Object.assign(alt, { ...k, fortschritt: alt.fortschritt, tranchen: k.tranchen.map(t => ({ ...t, ...pick(alt.tranchen.find(a => a.nr === t.nr)) })) })); },
    async regeln(r) { const z = zustand(); z.regeln = r; sichern(z); },
    async fortschritt(m) { kredit(k => k.fortschritt.push({ prozent: m.prozent, datum: m.datum, von: tr("Sie (Demo)"), ...(m.notiz ? { notiz: m.notiz } : {}) })); },
    async nachweis(nr, art, erfuellt, dokument) { kredit(k => { const n = tranche(k, nr).nachweise.find(n => n.art === art)!; Object.assign(n, { erfuellt, dokument, datum: erfuellt ? heute() : null }); }); },
    async beantragen(nr) {
      kredit(k => {
        const fs = kreditStand(k, 0).fortschritt, t = tranche(k, nr), g = antragHindernis(t, fs);
        if (g) throw new Error(tr(g));
        t.beantragt_am = heute();
      });
    },
    async auszahlung(nr, betrag, d) { kredit(k => Object.assign(tranche(k, nr), { ausbezahlt_am: d, ausbezahlt: betrag })); },
    async bericht(monat, kommentar) {
      const st = await this.laden(), z = zustand();
      const b: Bericht = { monat, kennzahlen: berichtKennzahlen(monat, st.prognose, st.kreditstand, st.kredit), kommentar, erstellt_am: new Date().toISOString(), erstellt_von: tr("Sie (Demo)") };
      z.berichte = [b, ...z.berichte]; sichern(z);
      return b;
    },
    async datenraum() { return raum; },
    async hochladen(f, ordner, vertraulich) {
      const v = Math.max(0, ...raum.dokumente.filter(d => d.ordner === ordner && d.name.toLowerCase() === f.name.toLowerCase()).map(d => d.version)) + 1;
      const d: Dokument = { id: "lokal-" + Date.now(), ordner, name: f.name, typ: f.type || "application/octet-stream", groesse: f.size, sha256: await sha256(await f.arrayBuffer()), version: v, vertraulich, hochgeladen_am: new Date().toISOString(), hochgeladen_von: tr("Sie (Demo)"), abrufe: 0 };
      blobs.set(d.id, f); raum.dokumente.push(d); log("hochgeladen", d);
    },
    async herunterladen(d) { d.abrufe++; log("heruntergeladen", d); laden(blobs.get(d.id)!, d.name); },
    async loeschen(d) { raum.dokumente = raum.dokumente.filter(x => x.id !== d.id); log("geloescht", d); }
  };
}
const pick = (t?: { beantragt_am?: string | null; ausbezahlt_am?: string | null; ausbezahlt?: number | null }) => ({ beantragt_am: t?.beantragt_am ?? null, ausbezahlt_am: t?.ausbezahlt_am ?? null, ausbezahlt: t?.ausbezahlt ?? null });

function serverQuelle(pid: string): Quelle {
  const u = `/api/projekte/${pid}`;
  return {
    demo: false,
    laden: () => api<FinStand>("GET", `${u}/finanzierung?kw=${HEUTE}`),
    async kredit(k) { await api("PUT", `${u}/finanzierung/kredit`, { bank: k.bank, limite: k.limite, eigenmittel: k.eigenmittel, eigenmittelEinbezahlt: k.eigenmittelEinbezahlt, zinsProzent: k.zinsProzent, tranchen: k.tranchen }); },
    async regeln(r) { await api("PUT", `${u}/finanzierung/regeln`, r); },
    async fortschritt(m) { await api("POST", `${u}/finanzierung/fortschritt`, m); },
    async nachweis(nr, art, erfuellt, dokument) { await api("PUT", `${u}/finanzierung/tranchen/${nr}/nachweise/${art}`, { erfuellt, dokument }); },
    async beantragen(nr) { await api("POST", `${u}/finanzierung/tranchen/${nr}/antrag`, {}); },
    async auszahlung(nr, betrag, datum) { await api("POST", `${u}/finanzierung/tranchen/${nr}/auszahlung`, { betrag, datum }); },
    bericht: (monat, kommentar) => api<Bericht>("POST", `${u}/berichte`, { monat, kommentar, kw: HEUTE }),
    datenraum: () => api<Datenraum>("GET", `${u}/datenraum`),
    async hochladen(f, ordner, vertraulich) {
      if (f.size > 4 * 1024 * 1024) throw new Error(tr("Die Datei ist grösser als 4 MB"));
      await api("POST", `${u}/datenraum`, { ordner, name: f.name, typ: f.type || "application/octet-stream", inhalt: await speichern(f), vertraulich });
    },
    async herunterladen(d) {
      const r = await fetch(`${u}/datenraum/${d.id}/datei`, { credentials: "same-origin" });
      if (!r.ok) throw new Error(tr("Dokument nicht gefunden"));
      laden(await r.blob(), d.name);
    },
    async loeschen(d) { await api("DELETE", `${u}/datenraum/${d.id}`); }
  };
}

let Q: Quelle | null = null;
const quelle = () => (Q ??= w.VPROJEKT && w.VICH ? serverQuelle(w.VPROJEKT) : offlineQuelle());

/* ---------- Ansicht ---------- */

type Reiter = "prognose" | "kredit" | "bericht" | "datenraum";
const REITER: [Reiter, string][] = [["prognose", "Prognose"], ["kredit", "Baukredit"], ["bericht", "Monatsbericht"], ["datenraum", "Datenraum"]];
const ui = { tab: "prognose" as Reiter, alle: false, ordner: "" as "" | DatenraumOrdner };
let stand: FinStand | null = null, raum: Datenraum | null = null;

const kachel = (lb: string, v: string, d: string, extra = "") => `<div class="xk fz-k"><div class="lb">${lb}</div><div class="v">${v}</div><div class="d">${d}</div>${extra}</div>`;
const karte = (titel: string, sub: string, inhalt: string, extra = "", cls = "") => `<section class="card ${cls}"><div class="hd"><div><h3>${titel}</h3>${sub ? `<p class="sub">${sub}</p>` : ""}</div>${extra}</div>${inhalt}</section>`;

function kopf(s: FinStand) {
  const p = s.prognose, k = s.kreditstand;
  const vz = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "±");
  const tsd = (v: number) => `${vz(v)}${fmt.k(Math.abs(v))}<small>${tr("Tsd. CHF")}</small>`;
  return `<div class="fz-kacheln">
    ${kachel(tr("Endkostenprognose"), `${fmt.mio(p.summe.prognose)}<small>${tr("Mio. CHF")}</small>`, `${ampel(p.summe.ampel)} ${tr("{p} zum Budget", { p: fmt.pct(p.summe.abwProzent) })}`)}
    ${kachel(tr("Abweichung zum Budget"), tsd(p.summe.abw), tr("Budget {b}", { b: fmt.chfk(p.summe.budget) }))}
    ${kachel(tr("Bauende"), KW(p.termin.prognoseEnde), `${ampel(p.termin.ampel)} ${p.termin.verzug ? tr("{n} Wo. später als geplant", { n: p.termin.verzug }) : p.termin.verzoegert.length ? tr("{n} Pakete im Verzug", { n: p.termin.verzoegert.length }) : tr("Plan {kw}", { kw: KW(p.termin.planEnde) })}`)}
    ${kachel(tr("Finanzierungsreserve"), tsd(k.deckung), `${ampel(k.ampel, k.deckung < 0 ? tr("Lücke") : k.ampel === "gelb" ? tr("knapp gedeckt") : tr("gedeckt"))} ${tr("Mittel {m}", { m: fmt.chfk(k.mittel) })}`)}
    ${kachel(tr("Baukredit beansprucht"), `${fmt.mio(k.ausbezahlt)}<small>${tr("Mio. CHF")}</small>`, tr("von {l} · {p} Fortschritt", { l: fmt.chfk(s.kredit.limite), p: prozent(k.fortschritt, 0) }), `<div class="meter"><i style="width:${s.kredit.limite ? Math.min(100, k.ausbezahlt / s.kredit.limite * 100) : 0}%"></i></div>`)}
  </div>`;
}

/* ----- Reiter Prognose ----- */

function bruecke(p: Prognose) {
  const s = p.summe, vgl = s.vergeben + s.offenAngebot - s.budget;
  const stufen: [string, number, boolean][] = [[tr("Budget"), s.budget, true], [tr("Vergaben und Angebote"), vgl, false], [tr("Genehmigte Nachträge"), s.genehmigt, false], [tr("Offene Nachträge (gewichtet)"), s.offen, false], [tr("Reserve"), s.reserve, false], [tr("Prognose"), s.prognose, true]];
  const min = Math.min(s.budget, s.prognose) * 0.94, max = Math.max(s.budget, s.prognose, s.budget + Math.max(0, vgl)) * 1.01;
  const X0 = 210, X1 = 640, x = (v: number) => X0 + (v - min) / (max - min) * (X1 - X0);
  let lauf = 0;
  const zeilen = stufen.map(([n, v, summe], i) => {
    const y = i * 34 + 6;
    let a: number, b: number;
    if (summe) { a = min; b = v; lauf = v; } else { a = lauf; b = lauf + v; lauf = b; }
    const lo = Math.min(a, b), hi = Math.max(a, b), farbe = summe ? "var(--ink3)" : v > 0 ? "var(--sC)" : "var(--acc)";
    const txt = summe ? fmt.chfk(v) : `${v >= 0 ? "+" : "−"}${fmt.chfk(Math.abs(v)).replace("CHF ", "")}`;
    return `<text x="0" y="${y + 15}" class="ax" font-size="12" fill="var(--ink2)">${esc(n)}</text>
      <rect x="${x(lo).toFixed(1)}" y="${y + 3}" width="${Math.max(2, x(hi) - x(lo)).toFixed(1)}" height="18" rx="3" fill="${farbe}" opacity="${summe ? 0.55 : 0.9}"/>
      <text x="${(x(hi) + 6).toFixed(1)}" y="${y + 16}" font-size="11.5" font-weight="600" fill="var(--ink2)">${txt}</text>`;
  }).join("");
  return `<div class="chart"><svg viewBox="0 0 720 ${stufen.length * 34 + 8}" role="img" aria-label="${esc(tr("Herleitung der Endkostenprognose"))}">${zeilen}</svg></div>`;
}

function verlauf(s: FinStand) {
  const punkte = [...s.berichte].sort((a, b) => a.monat.localeCompare(b.monat)).map(b => ({ m: b.monat, p: b.kennzahlen.prognose, b: b.kennzahlen.budget }));
  punkte.push({ m: tr("heute"), p: s.prognose.summe.prognose, b: s.prognose.summe.budget });
  if (punkte.length < 2) return `<p class="muted">${tr("Der Verlauf entsteht mit den Monatsberichten.")}</p>`;
  const W = 520, H = 150, X0 = 54, Y0 = 10, Y1 = H - 24, vals = punkte.flatMap(x => [x.p, x.b]);
  const lo = Math.min(...vals) * 0.985, hi = Math.max(...vals) * 1.01;
  const x = (i: number) => X0 + i / (punkte.length - 1) * (W - X0 - 30), y = (v: number) => Y1 - (v - lo) / (hi - lo) * (Y1 - Y0);
  const linie = (f: (p: typeof punkte[0]) => number) => punkte.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(f(p)).toFixed(1)}`).join("");
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(tr("Verlauf der Endkostenprognose"))}">
    <g class="grid ax">${[lo, (lo + hi) / 2, hi].map(v => `<line x1="${X0}" x2="${W - 20}" y1="${y(v)}" y2="${y(v)}"/><text x="${X0 - 6}" y="${y(v) + 4}" text-anchor="end">${fmt.n(v / 1e6, 2)}</text>`).join("")}
    ${punkte.map((p, i) => `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(p.m)}</text>`).join("")}</g>
    <path d="${linie(p => p.b)}" fill="none" stroke="var(--ink3)" stroke-dasharray="5 4" stroke-width="1.6"/>
    <path d="${linie(p => p.p)}" fill="none" stroke="var(--acc)" stroke-width="2.2"/>
    ${punkte.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.p)}" r="3.5" fill="var(--acc)"><title>${esc(p.m)}: ${fmt.chf(p.p)}</title></circle>`).join("")}
  </svg></div><div class="legend2"><span><i style="background:var(--acc)"></i>${tr("Prognose")}</span><span><i class="dash"></i>${tr("Budget")}</span><span class="muted">${tr("in Mio. CHF")}</span></div>`;
}

function paketTabelle(p: Prognose) {
  const L = [...p.pakete].sort((a, b) => b.abw - a.abw).filter(x => ui.alle || x.ampel !== "gruen" || x.verzug > 0 || x.genehmigt || x.offenBrutto);
  return `<div class="tbl-wrap"><table class="tbl fz-tab"><thead><tr><th>${tr("BKP")}</th><th>${tr("Leistung")}</th><th>${tr("Stand")}</th><th class="r">${tr("Budget")}</th><th class="r">${tr("Vergabe / Angebot")}</th><th class="r">${tr("Nachträge")}</th><th class="r">${tr("Reserve")}</th><th class="r">${tr("Prognose")}</th><th class="r">${tr("Abw.")}</th><th>${tr("Ende")}</th></tr></thead><tbody>
    ${L.map(x => `<tr data-open="${esc(x.k)}" style="cursor:pointer"><td><b>${esc(x.k)}</b></td><td>${esc(x.n)}</td><td>${x.vergeben ? `<span class="tag okk">${tr("vergeben")}</span>` : `<span class="tag">${tr("offen")}</span>`}</td>
      <td class="r">${fmt.chf(x.budget)}</td><td class="r">${fmt.chf(x.basis)}</td><td class="r">${x.genehmigt || x.offenBrutto ? `${fmt.chf(x.genehmigt + x.offen)}${x.offenBrutto ? `<br><small class="muted">${tr("davon offen {v}", { v: fmt.chf(x.offenBrutto) })}</small>` : ""}` : "–"}</td>
      <td class="r">${x.reserve ? fmt.chf(x.reserve) : "–"}</td><td class="r"><b>${fmt.chf(x.prognose)}</b></td><td class="r">${ampel(x.ampel, fmt.pct(x.abwProzent))}</td>
      <td>${x.verzug ? `<span class="fz-ampel ${x.verzug >= p.regeln.terminRotAb ? "rot" : "gelb"}"><i></i>${KW(x.prognoseEnde)}</span><br><small class="muted">${tr("Plan {kw}", { kw: KW(x.planEnde) })}</small>` : KW(x.planEnde)}</td></tr>`).join("")}
    ${L.length ? "" : `<tr><td colspan="10" class="muted">${tr("Keine Abweichungen. Alle Pakete im Plan.")}</td></tr>`}
  </tbody></table></div>
  <p class="foot-note"><label><input type="checkbox" id="fz-alle" ${ui.alle ? "checked" : ""}> ${tr("Alle {n} Pakete zeigen", { n: p.pakete.length })}</label></p>`;
}

function regelnForm(s: FinStand) {
  const r = s.regeln, f = (id: keyof PrognoseRegeln, lb: string, einheit: string) => `<label>${lb}<span class="fz-inp"><input type="number" name="${id}" value="${r[id]}" min="0" max="100" step="${einheit === "Wo." ? 1 : 0.5}" ${s.darf.pflegen ? "" : "disabled"}><small>${einheit}</small></span></label>`;
  return `<details class="fz-regeln"><summary>${tr("Annahmen der Prognose")}</summary><form id="fz-regeln" class="fz-form">
    ${f("reserveOffen", tr("Reserve auf offene Pakete"), "%")}${f("reserveVergeben", tr("Reserve auf vergebene Werkleistungen"), "%")}${f("nachtragAnteil", tr("Anteil offener Nachträge"), "%")}
    ${f("gelbAb", tr("Kosten gelb ab"), "%")}${f("rotAb", tr("Kosten rot ab"), "%")}${f("terminGelbAb", tr("Termin gelb ab"), "Wo.")}${f("terminRotAb", tr("Termin rot ab"), "Wo.")}
    ${s.darf.pflegen ? `<div class="row-end"><button class="btn sm pri">${tr("Annahmen speichern")}</button></div>` : ""}</form></details>`;
}

function vPrognose(s: FinStand) {
  const p = s.prognose, n = s.nachtraege.length, quelleNachtraege = n ? tr("{n} Nachträge aus der Nachtragsprüfung", { n }) : tr("noch keine Nachträge erfasst");
  const termin = karte(tr("Terminprognose"), tr("Überschrittene Bestellfristen verschieben die Montage um den Rückstand."), `
      <div class="kv"><span>${tr("Geplantes Bauende")}</span><b>${KW(p.termin.planEnde)}</b><span>${tr("Prognose")}</span><b>${KW(p.termin.prognoseEnde)} ${ampel(p.termin.ampel)}</b><span>${tr("Pakete im Verzug")}</span><b>${p.termin.verzoegert.length}</b></div>
      ${p.termin.verzoegert.length ? `<div class="rlist">${p.termin.verzoegert.slice(0, 4).map(x => `<div class="ritem" data-open="${esc(x.k)}"><i class="sev ${x.verzug >= p.regeln.terminRotAb ? "hoch" : "mittel"}"></i><div><b>${esc(BKP(x.k))} · ${esc(x.n)}</b><small>${tr("Bestellung überfällig, Montage voraussichtlich {n} Wo. später", { n: x.verzug })}</small></div><div class="amt">${KW(x.prognoseEnde)}<small class="muted">${tr("Plan {kw}", { kw: KW(x.planEnde) })}</small></div></div>`).join("")}</div>` : `<p class="muted">${tr("Alle Bestellfristen eingehalten.")}</p>`}`);
  return `<div class="xgrid x21">
    ${karte(tr("Herleitung der Endkostenprognose"), tr("Vergaben zum Vergabebetrag, offene Pakete zum Bestangebot, dazu Nachträge und Reserve. {v} von {n} Paketen vergeben; {q}.", { v: p.summe.vergebenAnzahl, n: p.pakete.length, q: quelleNachtraege }), bruecke(p) + regelnForm(s))}
    <div class="fz-stapel">${karte(tr("Verlauf"), tr("Prognose je Monatsbericht gegenüber dem Budget"), verlauf(s))}${termin}</div>
  </div>
  <div class="mt">${karte(tr("Prognose je BKP-Paket"), tr("Sortiert nach Abweichung. Klick öffnet das Paket."), paketTabelle(p))}</div>`;
}

/* ----- Reiter Baukredit ----- */

function trancheKarte(t: TrancheStand, s: FinStand) {
  const d = s.darf, frei = !t.beantragt_am && !t.ausbezahlt_am && d.pflegen;
  const docs = (raum?.dokumente ?? []);
  return `<div class="fz-tr ${t.status}">
    <div class="fz-tr-k"><span class="fz-nr">${t.nr}</span><div><b>${esc(tr(t.meilenstein))}</b><small>${tr("ab {p} Baufortschritt", { p: prozent(t.fortschritt, 0) })}${t.planKW ? " · " + tr("geplant ca. {kw}", { kw: KW(t.planKW) }) : ""}</small></div>
      <div class="amt">${fmt.chf(t.betrag)}<span class="fz-st ${t.status}">${tr(STATUS[t.status])}</span></div></div>
    <ul class="fz-nw">${t.nachweise.map(n => {
      const dok = n.dokument ? docs.find(x => x.id === n.dokument) : null;
      return `<li><label><input type="checkbox" data-nw="${t.nr}:${n.art}" ${n.erfuellt ? "checked" : ""} ${frei ? "" : "disabled"}> ${tr(KREDIT_NACHWEISE[n.art])}</label>${n.erfuellt && n.datum ? `<small class="muted">${datum(n.datum)}</small>` : ""}${dok ? `<small><a href="#" data-dok="${dok.id}">${ico("doc")} ${esc(dok.name)}</a></small>` : frei && t.status !== "geplant" && docs.length ? `<select data-nwdok="${t.nr}:${n.art}" aria-label="${esc(tr("Dokument aus dem Datenraum"))}"><option value="">${tr("Beleg aus Datenraum…")}</option>${docs.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join("")}</select>` : ""}</li>`;
    }).join("")}</ul>
    <div class="fz-tr-f">
      ${t.beantragt_am ? `<small class="muted">${tr("Beantragt am {d}", { d: datum(t.beantragt_am) })}</small>` : ""}
      ${t.ausbezahlt_am ? `<small class="muted">${tr("Ausbezahlt am {d}: {b}", { d: datum(t.ausbezahlt_am), b: fmt.chf(t.ausbezahlt ?? t.betrag) })}</small>` : ""}
      <span class="sp"></span>
      ${t.status !== "geplant" ? `<button class="btn sm" data-abruf="${t.nr}">${ico("doc")} ${tr("Abrufgesuch drucken")}</button>` : ""}
      ${t.status === "bereit" && d.beantragen ? `<button class="btn sm pri" data-beantragen="${t.nr}">${tr("Bei der Bank beantragen")}</button>` : ""}
      ${t.status === "bereit" && !d.beantragen ? `<small class="muted">${tr("Beantragen kann die Geschäftsleitung.")}</small>` : ""}
      ${t.status === "beantragt" && d.beantragen ? `<button class="btn sm" data-auszahlung="${t.nr}">${tr("Auszahlung verbuchen")}</button>` : ""}
    </div></div>`;
}

function kreditForm(s: FinStand) {
  const k = s.kredit, dis = s.darf.pflegen ? "" : "disabled";
  return `<details class="fz-regeln"><summary>${tr("Kreditvertrag und Tranchenplan")}</summary><form id="fz-kredit" class="fz-form">
    <label>${tr("Bank")}<input name="bank" value="${esc(k.bank)}" maxlength="200" ${dis}></label>
    <label>${tr("Kreditlimite (CHF)")}<input type="number" name="limite" value="${k.limite}" min="0" step="1000" ${dis}></label>
    <label>${tr("Eigenmittel zugesagt (CHF)")}<input type="number" name="eigenmittel" value="${k.eigenmittel}" min="0" step="1000" ${dis}></label>
    <label>${tr("Eigenmittel einbezahlt (CHF)")}<input type="number" name="eigenmittelEinbezahlt" value="${k.eigenmittelEinbezahlt}" min="0" step="1000" ${dis}></label>
    <label>${tr("Zins (%)")}<input type="number" name="zinsProzent" value="${k.zinsProzent}" min="0" max="20" step="0.05" ${dis}></label>
    <table class="tbl fz-plan"><thead><tr><th>#</th><th>${tr("Meilenstein")}</th><th class="r">${tr("ab Fortschritt %")}</th><th class="r">${tr("Betrag CHF")}</th></tr></thead><tbody>
      ${k.tranchen.map(t => `<tr><td>${t.nr}</td><td><input name="m${t.nr}" value="${esc(tr(t.meilenstein))}" maxlength="200" ${dis || (t.beantragt_am ? "disabled" : "")}></td><td class="r"><input type="number" name="f${t.nr}" value="${t.fortschritt}" min="0" max="100" ${dis || (t.beantragt_am ? "disabled" : "")}></td><td class="r"><input type="number" name="b${t.nr}" value="${t.betrag}" min="0" step="1000" ${dis || (t.beantragt_am ? "disabled" : "")}></td></tr>`).join("")}
      <tr><td></td><td class="muted">${tr("Summe Tranchen")}</td><td></td><td class="r"><b>${fmt.chf(k.tranchen.reduce((a, t) => a + t.betrag, 0))}</b></td></tr>
    </tbody></table>
    ${s.darf.pflegen ? `<div class="row-end"><button class="btn sm pri">${tr("Kredit speichern")}</button></div>` : ""}</form></details>`;
}

function vKredit(s: FinStand) {
  const k = s.kreditstand, kr = s.kredit, plan = planFortschritt(VD().P, HEUTE);
  const letzte = [...kr.fortschritt].sort((a, b) => b.datum.localeCompare(a.datum));
  const summe = kr.tranchen.reduce((a, t) => a + t.betrag, 0);
  return `<div class="xgrid x21">
    ${karte(tr("Tranchen nach Baufortschritt"), tr("Abruf, sobald der bestätigte Baufortschritt den Meilenstein erreicht und alle Nachweise vorliegen."), `<div class="fz-trs">${k.tranchen.map(t => trancheKarte(t, s)).join("")}</div>
      ${summe !== kr.limite ? `<p class="fz-warn">${tr("Die Tranchen ergeben {s}, die Kreditlimite beträgt {l}.", { s: fmt.chf(summe), l: fmt.chf(kr.limite) })}</p>` : ""}${kreditForm(s)}`)}
    <div class="fz-stapel">
      ${karte(esc(kr.bank || tr("Baukredit")), tr("Kreditlimite {l} · Zins {z}", { l: fmt.chfk(kr.limite), z: prozent(kr.zinsProzent, 2) }), `<div class="kv">
        <span>${tr("Eigenmittel")}</span><b>${fmt.chf(kr.eigenmittel)}${kr.eigenmittelEinbezahlt < kr.eigenmittel ? ` <span class="tag warn">${tr("{v} einbezahlt", { v: fmt.chfk(kr.eigenmittelEinbezahlt) })}</span>` : ` <span class="tag okk">${tr("einbezahlt")}</span>`}</b>
        <span>${tr("Ausbezahlt")}</span><b>${fmt.chf(k.ausbezahlt)}</b>
        <span>${tr("Beantragt")}</span><b>${fmt.chf(k.beantragt)}</b>
        <span>${tr("Noch verfügbar")}</span><b>${fmt.chf(k.verfuegbar)}</b>
        <span>${tr("Eigenmittelanteil")}</span><b>${prozent(k.eigenmittelQuote)}</b>
        <span>${tr("Deckung zur Prognose")}</span><b>${ampel(k.ampel, (k.deckung >= 0 ? "+" : "−") + fmt.chf(Math.abs(k.deckung)))}</b>
        <span>${tr("Bauzins pro Jahr (ausbezahlt)")}</span><b>${fmt.chf(k.zinsJahr)}</b></div>
        ${k.deckung < 0 ? `<p class="fz-warn">${tr("Die Prognose übersteigt Eigenmittel und Kredit. Die Bank verlangt in der Regel, dass Mehrkosten zuerst mit Eigenmitteln gedeckt werden.")}</p>` : ""}`)}
      ${karte(tr("Baufortschritt"), tr("Bestätigt durch die Bauleitung; Grundlage für den Abruf"), `
        <div class="fz-fs"><div><small>${tr("bestätigt")}</small><b>${prozent(k.fortschritt, 0)}</b></div><div><small>${tr("Plan {kw}", { kw: KW(HEUTE) })}</small><b>${prozent(plan, 0)}</b></div></div>
        <div class="fz-bar"><i style="width:${Math.min(100, k.fortschritt)}%"></i><em style="left:${Math.min(100, plan)}%" title="${esc(tr("Plan"))}"></em></div>
        ${letzte.length ? `<ul class="fz-log">${letzte.slice(0, 4).map(m => `<li><b>${prozent(m.prozent, 0)}</b> · ${datum(m.datum)} · ${esc(m.von)}${m.notiz ? `<br><small class="muted">${esc(m.notiz)}</small>` : ""}</li>`).join("")}</ul>` : `<p class="muted">${tr("Noch keine Fortschrittsmeldung.")}</p>`}
        ${s.darf.pflegen ? `<form id="fz-fs" class="fz-form fz-inline"><label>${tr("Fortschritt %")}<input type="number" name="prozent" min="0" max="100" step="1" required value="${Math.round(k.fortschritt)}"></label><label>${tr("Datum")}<input type="date" name="datum" required value="${new Date().toISOString().slice(0, 10)}"></label><label class="breit">${tr("Notiz")}<input name="notiz" maxlength="500" placeholder="${esc(tr("z. B. Rohbau abgeschlossen, Begehung mit Bank"))}"></label><button class="btn sm pri">${tr("Fortschritt melden")}</button></form>` : ""}`)}
    </div>
  </div>`;
}

/* ----- Reiter Monatsbericht ----- */

const MONAT_DEMO = "2027-02";
const standardMonat = () => (quelle().demo || w.VICH?.mandant?.demo ? MONAT_DEMO : new Date().toISOString().slice(0, 7));
const monatName = (m: string) => { const [y, mm] = m.split("-").map(Number); return new Date(y!, mm! - 1, 15).toLocaleDateString(loc(), { month: "long", year: "numeric" }); };

function vBericht(s: FinStand) {
  const B = s.berichte;
  return `<div class="xgrid x21">
    ${karte(tr("Investoren-Monatsbericht"), tr("Ein Bericht für Investoren, Banken und Verwaltungsrat: Ampeln, Endkostenprognose, Termine, Baukredit, Risiken und Datenraum. Drucken oder als PDF speichern."), `
      <form id="fz-bericht" class="fz-form">
        <label>${tr("Berichtsmonat")}<input type="month" name="monat" value="${standardMonat()}" required></label>
        <label class="breit">${tr("Kommentar der Geschäftsleitung (optional)")}<textarea name="kommentar" rows="4" maxlength="4000" placeholder="${esc(tr("Was ist im Berichtsmonat passiert, was steht an?"))}"></textarea></label>
        <div class="row-end"><button type="button" class="btn" id="fz-vorschau">${ico("doc")} ${tr("Vorschau als PDF")}</button>${s.darf.bericht ? `<button class="btn pri">${tr("Bericht ausstellen und archivieren")}</button>` : ""}</div>
      </form>
      <p class="foot-note">${tr("Beim Ausstellen werden die Kennzahlen eingefroren und im Prüfprotokoll vermerkt; sie dienen im nächsten Bericht als Vormonat. Im Druckdialog „Als PDF speichern“ wählen.")}</p>`)}
    ${karte(tr("Archiv"), tr("{n} ausgestellte Berichte", { n: B.length }), B.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${tr("Monat")}</th><th class="r">${tr("Prognose")}</th><th>${tr("Kosten")}</th><th>${tr("Termin")}</th><th></th></tr></thead><tbody>
      ${B.map((b, i) => `<tr><td><b>${esc(monatName(b.monat))}</b><br><small class="muted">${b.erstellt_am ? datum(b.erstellt_am) : ""}${b.erstellt_von ? " · " + esc(b.erstellt_von) : ""}</small></td><td class="r">${fmt.chfk(b.kennzahlen.prognose)}</td><td>${ampel(b.kennzahlen.kostenAmpel, fmt.pct(b.kennzahlen.abwProzent))}</td><td>${ampel(b.kennzahlen.terminAmpel, KW(b.kennzahlen.prognoseEnde))}</td><td><button class="btn sm ghost" data-archiv="${i}" title="${esc(tr("Kennzahlen drucken"))}">${ico("doc")}</button></td></tr>`).join("")}
    </tbody></table></div>` : `<p class="muted">${tr("Noch kein Bericht ausgestellt.")}</p>`)}
  </div>`;
}

/* ----- Reiter Datenraum ----- */

const groesse = (b: number) => b >= 1048576 ? `${fmt.n(b / 1048576, 1)} MB` : b >= 1024 ? `${fmt.n(Math.round(b / 1024))} KB` : `${b} B`;
const AKTION: Record<Zugriff["aktion"], string> = { hochgeladen: "hochgeladen", heruntergeladen: "heruntergeladen", geloescht: "entfernt" };

function vDatenraum(s: FinStand) {
  if (!raum) return `<div class="card"><p class="muted">${tr("Datenraum wird geladen …")}</p></div>`;
  const D = raum.dokumente, sicht = ui.ordner ? D.filter(d => d.ordner === ui.ordner) : D;
  return `<div class="fz-raum">
    <nav class="card fz-ordner" aria-label="${esc(tr("Ordner"))}">
      <button class="${ui.ordner ? "" : "on"}" data-ordner="">${ico("layers")}<span>${tr("Alle Dokumente")}</span><b>${D.length}</b></button>
      ${DATENRAUM_ORDNER.map((o, i) => `<button class="${ui.ordner === o.id ? "on" : ""}" data-ordner="${o.id}">${ico("doc")}<span>${i + 1} ${tr(o.n)}</span><b>${D.filter(d => d.ordner === o.id).length}</b></button>`).join("")}
    </nav>
    <div class="fz-stapel">
      ${karte(ui.ordner ? tr(ORDNER[ui.ordner]!) : tr("Alle Dokumente"), tr("Für Investoren und Banken: Zugang mit der Rolle „Nur lesen“. Jeder Abruf wird protokolliert."), `
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>${tr("Dokument")}</th><th>${tr("Version")}</th><th class="r">${tr("Grösse")}</th><th>${tr("Hochgeladen")}</th><th>${tr("Prüfsumme")}</th><th class="r">${tr("Abrufe")}</th><th></th></tr></thead><tbody>
        ${sicht.map(d => `<tr><td><a href="#" data-dok="${d.id}">${ico("doc")} ${esc(d.name)}</a>${d.vertraulich ? ` <span class="tag warn">${tr("vertraulich")}</span>` : ""}${ui.ordner ? "" : `<br><small class="muted">${esc(tr(ORDNER[d.ordner] ?? d.ordner))}</small>`}</td><td>v${d.version}</td><td class="r">${groesse(d.groesse)}</td><td>${datum(d.hochgeladen_am)}<br><small class="muted">${esc(d.hochgeladen_von ?? "")}</small></td><td><code title="SHA-256 ${esc(d.sha256)}">${esc(d.sha256.slice(0, 10))}…</code></td><td class="r">${d.abrufe}</td>
          <td>${s.darf.loeschen ? `<button class="btn sm ghost" data-weg="${d.id}" title="${esc(tr("Entfernen"))}">✕</button>` : ""}</td></tr>`).join("")}
        ${sicht.length ? "" : `<tr><td colspan="7" class="muted">${tr("Noch keine Dokumente in diesem Ordner.")}</td></tr>`}
        </tbody></table></div>
        ${s.darf.hochladen ? `<form id="fz-upload" class="fz-form fz-inline"><label class="breit">${tr("Datei (max. 4 MB)")}<input type="file" name="datei" required></label><label>${tr("Ordner")}<select name="ordner">${DATENRAUM_ORDNER.map(o => `<option value="${o.id}" ${o.id === (ui.ordner || "berichte") ? "selected" : ""}>${tr(o.n)}</option>`).join("")}</select></label><label class="chk"><input type="checkbox" name="vertraulich"> ${tr("vertraulich")}</label><button class="btn sm pri">${tr("Hochladen")}</button></form>` : ""}
        ${quelle().demo ? `<p class="foot-note">${tr("Demo: Beispieldokumente sind fiktiv; eigene Dateien bleiben nur in diesem Browserfenster.")}</p>` : ""}`)}
      ${karte(tr("Zugriffsprotokoll"), tr("Wer hat wann welches Dokument geöffnet"), raum.zugriffe.length ? `<ul class="fz-log">${raum.zugriffe.slice(0, 12).map(z => `<li><b>${esc(z.benutzer ?? "–")}</b> ${tr(AKTION[z.aktion])} · ${esc(z.dokument ?? "–")}${z.version ? ` v${z.version}` : ""}<br><small class="muted">${new Date(z.zeit).toLocaleString(loc())}</small></li>`).join("")}</ul>` : `<p class="muted">${tr("Noch keine Zugriffe.")}</p>`)}
    </div>
  </div>`;
}

/* ---------- Druck: Monatsbericht und Abrufgesuch ---------- */

function drucke(html: string) {
  document.querySelector("#druck")?.remove();
  const box = document.createElement("div");
  box.id = "druck"; box.innerHTML = html;
  document.body.appendChild(box);
  const weg = () => { box.remove(); window.removeEventListener("afterprint", weg); };
  window.addEventListener("afterprint", weg);
  window.print();
}
const AMPEL_DRUCK = (a: FinanzAmpel, t?: string) => `<span class="da ${a}">● ${t ?? tr(AMPEL[a])}</span>`;

function abflussSvg() {
  const { W, b, o } = mittelabfluss(), X0 = 40, X1 = 620, Y0 = 8, Y1 = 150, max = Math.max(b[W], o[W]) * 1.05;
  const x = (k: number) => X0 + (k - 1) / (W - 1) * (X1 - X0), y = (v: number) => Y1 - v / max * (Y1 - Y0);
  const pfad = (a: number[]) => a.slice(1).map((v, i) => `${i ? "L" : "M"}${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join("");
  return `<svg viewBox="0 0 660 172" width="100%"><g font-size="9" fill="#555">${[0, 0.5, 1].map(f => `<line x1="${X0}" x2="${X1}" y1="${y(max * f / 1.05)}" y2="${y(max * f / 1.05)}" stroke="#ddd"/><text x="${X0 - 4}" y="${y(max * f / 1.05) + 3}" text-anchor="end">${fmt.n(max * f / 1.05 / 1e6, 1)}</text>`).join("")}${[1, 10, 20, 30, 40].map(k => `<text x="${x(k)}" y="${Y1 + 14}" text-anchor="middle">${KW(k)}</text>`).join("")}</g>
    <path d="${pfad(b)}" fill="none" stroke="#888" stroke-dasharray="4 3" stroke-width="1.5"/><path d="${pfad(o)}" fill="none" stroke="#1b34a8" stroke-width="2"/>
    <line x1="${x(HEUTE)}" x2="${x(HEUTE)}" y1="${Y0}" y2="${Y1}" stroke="#c00" stroke-dasharray="2 2"/></svg>`;
}

function vergleichZeile(lb: string, jetzt: number, vor: number | undefined, f: (v: number) => string) {
  const d = vor == null ? "" : jetzt - vor;
  return `<tr><th>${lb}</th><td class="r">${f(jetzt)}</td><td class="r">${vor == null ? "–" : f(vor)}</td><td class="r">${d === "" ? "–" : (d > 0 ? "+" : d < 0 ? "−" : "±") + f(Math.abs(d)).replace(/^CHF /, "")}</td></tr>`;
}

export function berichtHtml(s: FinStand, monat: string, kommentar: string, docs: Dokument[] = []): string {
  const p = s.prognose, k = s.kreditstand, kr = s.kredit, VDx = VD(), pf = VE().portfolio(), L = lage();
  const vor = [...s.berichte].filter(b => b.monat < monat).sort((a, b) => b.monat.localeCompare(a.monat))[0]?.kennzahlen;
  const R = risiken().slice(0, 5);
  const satz = [
    tr(p.summe.abw > 0 ? "Die Endkostenprognose liegt mit {p} {a} über dem Budget von {b}." : "Die Endkostenprognose liegt mit {p} {a} unter dem Budget von {b}.", { p: fmt.chf(p.summe.prognose), a: fmt.pct(p.summe.abwProzent).replace(/^[+−±]/, ""), b: fmt.chf(p.summe.budget) }),
    vor ? tr("Gegenüber dem Vormonat hat sich die Prognose um {d} verändert.", { d: (p.summe.prognose - vor.prognose >= 0 ? "+" : "−") + fmt.chf(Math.abs(p.summe.prognose - vor.prognose)) }) : "",
    tr("{v} von {n} Paketen sind vergeben ({s}).", { v: p.summe.vergebenAnzahl, n: p.pakete.length, s: fmt.chf(p.summe.vergeben) }),
    p.termin.verzug ? tr("Das Bauende verschiebt sich voraussichtlich um {n} Wochen auf {kw}.", { n: p.termin.verzug, kw: KW(p.termin.prognoseEnde) }) : tr("Das geplante Bauende {kw} wird gehalten.", { kw: KW(p.termin.planEnde) }),
    k.deckung >= 0 ? tr("Eigenmittel und Baukredit decken die Prognose mit einer Reserve von {r}.", { r: fmt.chf(k.deckung) }) : tr("Eigenmittel und Baukredit reichen nicht: Es fehlen {r}.", { r: fmt.chf(-k.deckung) })
  ].filter(Boolean).join(" ");
  return `<article class="antrag fz-druck" lang="${sprache()}">
    <header><div><small>${esc(VDx.projekt.name)}${VDx.projekt.fiktiv ? " · " + tr("fiktiv") : ""}</small><h1>${tr("Investorenbericht {m}", { m: esc(monatName(monat)) })}</h1></div><div class="r"><small>${tr("Stand {kw} · erstellt {d}", { kw: KW(s.heute_kw), d: new Date().toLocaleDateString(loc()) })}</small></div></header>
    <table class="kv fz-ampeln"><tbody><tr><th>${tr("Kosten")}</th><td>${AMPEL_DRUCK(p.summe.ampel)} ${fmt.pct(p.summe.abwProzent)}</td><th>${tr("Termin")}</th><td>${AMPEL_DRUCK(p.termin.ampel)} ${KW(p.termin.prognoseEnde)}</td><th>${tr("Finanzierung")}</th><td>${AMPEL_DRUCK(k.ampel)} ${k.deckung >= 0 ? tr("gedeckt") : tr("Lücke")}</td></tr></tbody></table>
    <h2>${tr("Zusammenfassung")}</h2><p>${esc(satz)}</p>${kommentar ? `<p><b>${tr("Kommentar der Geschäftsleitung:")}</b> ${esc(kommentar).replace(/\n/g, "<br>")}</p>` : ""}
    <h2>${tr("Kennzahlen")}</h2>
    <table class="liste"><thead><tr><th></th><th class="r">${tr("Aktuell")}</th><th class="r">${vor ? esc(monatName(vor.monat)) : tr("Vormonat")}</th><th class="r">${tr("Veränderung")}</th></tr></thead><tbody>
      ${vergleichZeile(tr("Budget"), p.summe.budget, vor?.budget, fmt.chf)}
      ${vergleichZeile(tr("Endkostenprognose"), p.summe.prognose, vor?.prognose, fmt.chf)}
      ${vergleichZeile(tr("Vergeben"), p.summe.vergeben, vor?.vergeben, fmt.chf)}
      ${vergleichZeile(tr("Nachträge genehmigt"), p.summe.genehmigt, vor?.nachtraegeGenehmigt, fmt.chf)}
      ${vergleichZeile(tr("Nachträge offen"), p.summe.offenBrutto, vor?.nachtraegeOffen, fmt.chf)}
      ${vergleichZeile(tr("Baufortschritt"), k.fortschritt, vor?.fortschritt, v => prozent(v, 0))}
      ${vergleichZeile(tr("Baukredit ausbezahlt"), k.ausbezahlt, vor?.kreditAusbezahlt, fmt.chf)}
      ${vergleichZeile(tr("Bauende (KW)"), p.termin.prognoseEnde, vor?.prognoseEnde, v => String(v))}
    </tbody></table>
    <h2>${tr("Endkostenprognose")}</h2>
    <table class="liste"><tbody>
      <tr><td>${tr("Budget (Kostenvoranschlag)")}</td><td class="r">${fmt.chf(p.summe.budget)}</td></tr>
      <tr><td>${tr("Vergaben ({n} Pakete)", { n: p.summe.vergebenAnzahl })}</td><td class="r">${fmt.chf(p.summe.vergeben)}</td></tr>
      <tr><td>${tr("Offene Pakete zum Bestangebot")}</td><td class="r">${fmt.chf(p.summe.offenAngebot)}</td></tr>
      <tr><td>${tr("Genehmigte Nachträge")}</td><td class="r">${fmt.chf(p.summe.genehmigt)}</td></tr>
      <tr><td>${tr("Offene Nachträge, {a} % eingerechnet", { a: p.regeln.nachtragAnteil })}</td><td class="r">${fmt.chf(p.summe.offen)}</td></tr>
      <tr><td>${tr("Reserve ({o} % offen, {v} % vergebene Werkleistungen)", { o: p.regeln.reserveOffen, v: p.regeln.reserveVergeben })}</td><td class="r">${fmt.chf(p.summe.reserve)}</td></tr>
      <tr class="erst"><td>${tr("Endkostenprognose")}</td><td class="r">${fmt.chf(p.summe.prognose)}</td></tr>
    </tbody></table>
    ${p.treiber.length ? `<p><b>${tr("Grösste Abweichungen:")}</b></p><table class="liste"><thead><tr><th>${tr("BKP")}</th><th>${tr("Leistung")}</th><th class="r">${tr("Budget")}</th><th class="r">${tr("Prognose")}</th><th class="r">${tr("Abw.")}</th></tr></thead><tbody>${p.treiber.map(x => `<tr><td>${esc(x.k)}</td><td>${esc(x.n)}</td><td class="r">${fmt.chf(x.budget)}</td><td class="r">${fmt.chf(x.prognose)}</td><td class="r">${fmt.pct(x.abwProzent)}</td></tr>`).join("")}</tbody></table>` : ""}
    <h2>${tr("Mittelabfluss")}</h2>${abflussSvg()}<p class="klein">${tr("Kumuliert in Mio. CHF; gestrichelt Budget, durchgezogen Prognose (Bestangebote). Rote Linie: Stichtag.")}</p>
    <h2>${tr("Baukredit")}</h2>
    <p>${esc(kr.bank)} · ${tr("Limite {l}, Eigenmittel {e} ({q} der Mittel)", { l: fmt.chf(kr.limite), e: fmt.chf(kr.eigenmittel), q: prozent(k.eigenmittelQuote) })} · ${tr("bestätigter Baufortschritt {p}", { p: prozent(k.fortschritt, 0) })}</p>
    <table class="liste"><thead><tr><th>#</th><th>${tr("Meilenstein")}</th><th class="r">${tr("ab")}</th><th class="r">${tr("Betrag")}</th><th>${tr("Status")}</th></tr></thead><tbody>${k.tranchen.map(t => `<tr><td>${t.nr}</td><td>${esc(tr(t.meilenstein))}</td><td class="r">${prozent(t.fortschritt, 0)}</td><td class="r">${fmt.chf(t.betrag)}</td><td>${tr(STATUS[t.status])}${t.ausbezahlt_am ? " " + datum(t.ausbezahlt_am) : t.planKW && t.status === "geplant" ? " · " + tr("ca. {kw}", { kw: KW(t.planKW) }) : ""}</td></tr>`).join("")}</tbody></table>
    <h2>${tr("Termine und Risiken")}</h2>
    ${R.length ? `<ul>${R.map(r => `<li><b>${esc(BKP(r.x.p.k))} ${esc(r.x.p.n)}</b> (${tr(r.sev)}): ${r.gruende.map(esc).join("; ")}</li>`).join("")}</ul>` : `<p>${tr("Keine offenen Risiken.")}</p>`}
    <h2>${tr("Governance")}</h2>
    <p>${tr("Freigaben nach Regelwerk: {a} Pakete Stufe A, {b} Stufe B, {c} Stufe C (Geschäftsleitung, {v}). {o} Entscheide offen. Alle Freigaben stehen im Prüfprotokoll (SHA-256-Kette).", { a: pf.st[0].n, b: pf.st[1].n, c: pf.st[2].n, v: fmt.chf(pf.st[2].v), o: L.offen.length })}</p>
    ${docs.length ? `<h2>${tr("Datenraum")}</h2><p class="klein">${tr("{n} Dokumente, Stand {d}. Prüfsumme SHA-256 (Anfang).", { n: docs.length, d: new Date().toLocaleDateString(loc()) })}</p><table class="liste"><tbody>${docs.map(d => `<tr><td>${esc(tr(ORDNER[d.ordner] ?? d.ordner))}</td><td>${esc(d.name)} v${d.version}</td><td><small>${esc(d.sha256.slice(0, 16))}</small></td></tr>`).join("")}</tbody></table>` : ""}
    <footer>Voss AI Procurement · ${tr("Prognose nach den dargelegten Annahmen; massgebend sind Verträge, Rechnungen und das Prüfprotokoll.")}${VDx.projekt.fiktiv ? " " + tr("Alle Zahlen fiktiv (Demo).") : ""}</footer>
  </article>`;
}

function archivHtml(b: Bericht) {
  const k = b.kennzahlen;
  return `<article class="antrag fz-druck" lang="${sprache()}"><header><div><small>${esc(VD().projekt.name)}</small><h1>${tr("Investorenbericht {m}", { m: esc(monatName(b.monat)) })}</h1></div><div class="r"><small>${tr("Kennzahlen aus dem Archiv")}${b.erstellt_am ? " · " + datum(b.erstellt_am) : ""}</small></div></header>
    <table class="liste"><tbody>
      <tr><th>${tr("Budget")}</th><td class="r">${fmt.chf(k.budget)}</td></tr><tr><th>${tr("Endkostenprognose")}</th><td class="r">${fmt.chf(k.prognose)} ${AMPEL_DRUCK(k.kostenAmpel, fmt.pct(k.abwProzent))}</td></tr>
      <tr><th>${tr("Vergeben")}</th><td class="r">${fmt.chf(k.vergeben)} (${k.vergebenAnzahl}/${k.pakete})</td></tr><tr><th>${tr("Nachträge genehmigt / offen")}</th><td class="r">${fmt.chf(k.nachtraegeGenehmigt)} / ${fmt.chf(k.nachtraegeOffen)}</td></tr>
      <tr><th>${tr("Bauende")}</th><td class="r">${KW(k.prognoseEnde)} ${AMPEL_DRUCK(k.terminAmpel)}</td></tr><tr><th>${tr("Baufortschritt")}</th><td class="r">${prozent(k.fortschritt, 0)}</td></tr>
      <tr><th>${tr("Baukredit ausbezahlt")}</th><td class="r">${fmt.chf(k.kreditAusbezahlt)} / ${fmt.chf(k.kreditLimite)}</td></tr><tr><th>${tr("Deckung zur Prognose")}</th><td class="r">${fmt.chf(k.deckung)} ${AMPEL_DRUCK(k.finanzAmpel)}</td></tr>
    </tbody></table>${b.kommentar ? `<p><b>${tr("Kommentar der Geschäftsleitung:")}</b> ${esc(b.kommentar)}</p>` : ""}<footer>Voss AI Procurement</footer></article>`;
}

function abrufHtml(s: FinStand, t: TrancheStand) {
  const kr = s.kredit, VDx = VD(), docs = raum?.dokumente ?? [];
  return `<article class="antrag fz-druck" lang="${sprache()}">
    <header><div><small>${esc(VDx.projekt.name)}</small><h1>${tr("Abrufgesuch Tranche {n}", { n: t.nr })}</h1></div><div class="r"><small>${tr("Erstellt {d}", { d: new Date().toLocaleDateString(loc()) })}</small><b class="stufe">${fmt.chf(t.betrag)}</b></div></header>
    <table class="kv"><tbody>
      <tr><th>${tr("An")}</th><td>${esc(kr.bank)}</td><th>${tr("Kreditlimite")}</th><td>${fmt.chf(kr.limite)}</td></tr>
      <tr><th>${tr("Meilenstein")}</th><td>${esc(tr(t.meilenstein))}</td><th>${tr("Baufortschritt")}</th><td>${tr("{b} bestätigt, verlangt {v}", { b: prozent(s.kreditstand.fortschritt, 0), v: prozent(t.fortschritt, 0) })}</td></tr>
      <tr><th>${tr("Bisher ausbezahlt")}</th><td>${fmt.chf(s.kreditstand.ausbezahlt)}</td><th>${tr("Endkostenprognose")}</th><td>${fmt.chf(s.prognose.summe.prognose)} (${fmt.pct(s.prognose.summe.abwProzent)})</td></tr>
    </tbody></table>
    <h2>${tr("Nachweise")}</h2>
    <table class="liste"><tbody>${t.nachweise.map(n => { const d = n.dokument ? docs.find(x => x.id === n.dokument) : null; return `<tr><td>${n.erfuellt ? "☑" : "☐"}</td><td>${tr(KREDIT_NACHWEISE[n.art])}</td><td>${d ? esc(d.name) + ` <small>(SHA-256 ${esc(d.sha256.slice(0, 12))}…)</small>` : n.datum ? datum(n.datum) : ""}</td></tr>`; }).join("")}</tbody></table>
    <h2>${tr("Gesuch")}</h2><p>${tr("Wir ersuchen um Auszahlung der Tranche {n} über <b>{b}</b> gemäss Baukreditvertrag. Die Nachweise liegen im Datenraum des Projekts bereit.", { n: t.nr, b: fmt.chf(t.betrag) })}</p>
    <div class="unterschriften"><div>${tr("Bauherrschaft")}<br><br>${tr("Datum, Unterschrift")}</div><div>${tr("Bauleitung")}<br><br>${tr("Datum, Unterschrift")}</div></div>
    <footer>Voss AI Procurement${VDx.projekt.fiktiv ? " · " + tr("Alle Zahlen fiktiv (Demo).") : ""}</footer></article>`;
}

/* ---------- Rahmen und Ereignisse ---------- */

function html(s: FinStand | null) {
  const tabs = `<div class="seg fz-tabs" role="tablist">${REITER.map(([id, n]) => `<button role="tab" aria-selected="${ui.tab === id}" class="${ui.tab === id ? "on" : ""}" data-fztab="${id}">${tr(n)}</button>`).join("")}</div>`;
  if (!s) return `<div class="fz">${tabs}<div class="card"><p class="muted">${tr("Finanzdaten werden geladen …")}</p></div></div>`;
  const inhalt = ui.tab === "kredit" ? vKredit(s) : ui.tab === "bericht" ? vBericht(s) : ui.tab === "datenraum" ? vDatenraum(s) : vPrognose(s);
  return `<div class="fz">${kopf(s)}${tabs}${inhalt}${quelle().demo ? `<p class="foot-note">${tr("Demo: Bank, Kredit und Dokumente sind fiktiv. Änderungen bleiben auf diesem Gerät.")}</p>` : ""}</div>`;
}

async function neu(nurRaum = false) {
  try {
    if (!nurRaum) stand = await quelle().laden();
    if (ui.tab === "datenraum" || ui.tab === "kredit" || ui.tab === "bericht" || nurRaum) raum = await quelle().datenraum();
  } catch (e) { meldung((e as Error).message, "fehler"); }
  const v = document.querySelector("#view .fz")?.parentElement;
  if (v && location.hash.startsWith("#/finanzen")) { v.innerHTML = html(stand); }
}

async function aktion(fn: () => Promise<unknown>, ok?: string) {
  try { await fn(); if (ok) meldung(ok); } catch (e) { meldung((e as Error).message, "fehler"); }
  await neu();
}

function zahlen(form: HTMLFormElement, namen: string[]) {
  const d = new FormData(form);
  return Object.fromEntries(namen.map(n => [n, Number(d.get(n))]));
}

function binde(root: HTMLElement) {
  const klick = async (e: MouseEvent) => {
    const t = e.target as HTMLElement;
    const tab = t.closest<HTMLElement>("[data-fztab]");
    if (tab) { ui.tab = tab.dataset.fztab as Reiter; history.replaceState(null, "", `#/finanzen?tab=${ui.tab}`); root.innerHTML = html(stand); if (ui.tab !== "prognose" && !raum) neu(true); return; }
    const o = t.closest<HTMLElement>("[data-ordner]");
    if (o) { ui.ordner = o.dataset.ordner as DatenraumOrdner | ""; root.innerHTML = html(stand); return; }
    const dok = t.closest<HTMLElement>("[data-dok]");
    if (dok) { e.preventDefault(); const d = raum?.dokumente.find(x => x.id === dok.dataset.dok); if (d) await aktion(() => quelle().herunterladen(d)); return; }
    const weg = t.closest<HTMLElement>("[data-weg]");
    if (weg) { const d = raum?.dokumente.find(x => x.id === weg.dataset.weg); if (d && await bestaetige(tr("Dokument entfernen?"), tr("„{n}“ wird aus dem Datenraum entfernt. Der Eintrag bleibt im Zugriffsprotokoll.", { n: d.name }), tr("Entfernen"))) await aktion(async () => { await quelle().loeschen(d); raum = await quelle().datenraum(); }, tr("Dokument entfernt")); return; }
    const b = t.closest<HTMLElement>("[data-beantragen]");
    if (b && stand) {
      const nr = Number(b.dataset.beantragen), tt = stand.kredit.tranchen.find(x => x.nr === nr)!;
      if (await bestaetige(tr("Tranche bei der Bank beantragen?"), tr("Tranche {n} über {b} wird beantragt. Die Nachweise werden eingefroren; der Antrag steht im Prüfprotokoll.", { n: nr, b: fmt.chf(tt.betrag) }), tr("Beantragen")))
        await aktion(() => quelle().beantragen(nr), tr("Tranche beantragt"));
      return;
    }
    const a = t.closest<HTMLElement>("[data-auszahlung]");
    if (a && stand) {
      const nr = Number(a.dataset.auszahlung), tt = stand.kredit.tranchen.find(x => x.nr === nr)!;
      if (await bestaetige(tr("Auszahlung verbuchen?"), tr("Die Bank hat Tranche {n} über {b} ausbezahlt.", { n: nr, b: fmt.chf(tt.betrag) }), tr("Verbuchen")))
        await aktion(() => quelle().auszahlung(nr, tt.betrag, new Date().toISOString().slice(0, 10)), tr("Auszahlung verbucht"));
      return;
    }
    const ab = t.closest<HTMLElement>("[data-abruf]");
    if (ab && stand) { const tt = stand.kreditstand.tranchen.find(x => x.nr === Number(ab.dataset.abruf)); if (tt) drucke(abrufHtml(stand, tt)); return; }
    const ar = t.closest<HTMLElement>("[data-archiv]");
    if (ar && stand) { drucke(archivHtml(stand.berichte[Number(ar.dataset.archiv)]!)); return; }
    if (t.closest("#fz-vorschau") && stand) {
      const f = root.querySelector<HTMLFormElement>("#fz-bericht")!, d = new FormData(f);
      drucke(berichtHtml(stand, String(d.get("monat") || standardMonat()), String(d.get("kommentar") ?? "").trim(), raum?.dokumente ?? []));
    }
  };
  const aendern = async (e: Event) => {
    const t = e.target as HTMLInputElement;
    if (t.id === "fz-alle") { ui.alle = t.checked; root.innerHTML = html(stand); return; }
    if (t.dataset.nw) { const [nr, art] = t.dataset.nw.split(":"); const alt = stand?.kredit.tranchen.find(x => x.nr === Number(nr))?.nachweise.find(n => n.art === art); await aktion(() => quelle().nachweis(Number(nr), art as NachweisArt, t.checked, t.checked ? alt?.dokument ?? null : null)); return; }
    if (t.dataset.nwdok && t.value) { const [nr, art] = t.dataset.nwdok.split(":"); await aktion(() => quelle().nachweis(Number(nr), art as NachweisArt, true, t.value), tr("Nachweis belegt")); }
  };
  const senden = async (e: SubmitEvent) => {
    const f = e.target as HTMLFormElement;
    if (!f.id.startsWith("fz-")) return;
    e.preventDefault();
    const d = new FormData(f);
    if (f.id === "fz-regeln") {
      const r = zahlen(f, Object.keys(PROGNOSE_REGELN)) as unknown as PrognoseRegeln;
      if (r.rotAb < r.gelbAb || r.terminRotAb < r.terminGelbAb) { meldung(tr("Rot muss mindestens so hoch sein wie Gelb"), "fehler"); return; }
      await aktion(() => quelle().regeln(r), tr("Annahmen gespeichert"));
    } else if (f.id === "fz-fs") {
      await aktion(() => quelle().fortschritt({ prozent: Number(d.get("prozent")), datum: String(d.get("datum")), notiz: String(d.get("notiz") ?? "").trim() }), tr("Baufortschritt gemeldet"));
    } else if (f.id === "fz-kredit" && stand) {
      const k = stand.kredit;
      const neu: Baukredit = { ...k, bank: String(d.get("bank") ?? "").trim(), ...zahlen(f, ["limite", "eigenmittel", "eigenmittelEinbezahlt", "zinsProzent"]),
        tranchen: k.tranchen.map(t => t.beantragt_am ? t : { ...t, meilenstein: String(d.get("m" + t.nr) ?? t.meilenstein).trim() || t.meilenstein, fortschritt: Number(d.get("f" + t.nr)), betrag: Number(d.get("b" + t.nr)) }) };
      neu.tranchen = neu.tranchen.map(t => ({ ...t, meilenstein: rueckuebersetze(t.meilenstein) }));
      await aktion(() => quelle().kredit(neu), tr("Kredit gespeichert"));
    } else if (f.id === "fz-bericht" && stand) {
      const monat = String(d.get("monat")), kommentar = String(d.get("kommentar") ?? "").trim();
      try {
        await quelle().bericht(monat, kommentar);
        const alt = stand; await neu();
        meldung(tr("Bericht ausgestellt und archiviert"));
        drucke(berichtHtml({ ...(stand ?? alt), berichte: (stand ?? alt).berichte }, monat, kommentar, raum?.dokumente ?? []));
      } catch (x) { meldung((x as Error).message, "fehler"); }
    } else if (f.id === "fz-upload") {
      const datei = (f.elements.namedItem("datei") as HTMLInputElement).files?.[0];
      if (!datei) return;
      await aktion(async () => { await quelle().hochladen(datei, String(d.get("ordner")) as DatenraumOrdner, d.get("vertraulich") === "on"); raum = await quelle().datenraum(); }, tr("„{n}“ hochgeladen", { n: datei.name }));
    }
  };
  root.addEventListener("click", klick);
  root.addEventListener("change", aendern);
  root.addEventListener("submit", senden);
  return () => { root.removeEventListener("click", klick); root.removeEventListener("change", aendern); root.removeEventListener("submit", senden); };
}

/** Übersetzte Standard-Meilensteine wieder als deutschen Schlüssel speichern */
function rueckuebersetze(m: string) {
  for (const de of ["Baubeginn", "Rückbau und Rohbau abgeschlossen", "Gebäudehülle dicht, Installationen", "Innenausbau", "Bauabnahme und Schlussabrechnung"]) if (tr(de) === m) return de;
  return m;
}

export function finanzenAnsicht() {
  const t = /[?&]tab=(\w+)/.exec(location.hash)?.[1] as Reiter | undefined;
  if (t && REITER.some(r => r[0] === t)) ui.tab = t;
  return {
    title: tr("Finanzen"),
    crumb: tr("Banken und Investoren · Prognose, Baukredit, Bericht, Datenraum"),
    html: html(stand),
    mount: () => {
      const root = document.querySelector<HTMLElement>("#view .fz")!.parentElement!;
      const los = binde(root);
      void neu();
      return los;
    }
  };
}

/** Registriert die Ansicht und den Eintrag in der Navigation (nach „KPI & Governance“). */
export function installiere() {
  const V = w.VVIEWS;
  if (!V || V.finanzen) return;
  V.finanzen = finanzenAnsicht;
  const i = V.NAV.findIndex((n: string[]) => n[0] === "kpi");
  V.NAV.splice(i >= 0 ? i + 1 : V.NAV.length, 0, ["finanzen", "Finanzen"]);
  const alt = V.ico;
  V.ico = (k: string) => (k === "finanzen" ? ico("bank") : alt(k));
}
