/**
 * Freigaben per Handy: Eingang der offenen Freigaben, Freigeben oder Ablehnen mit einem Tipp samt Begründung,
 * Bestätigung per Passkey (Face ID, Fingerabdruck) oder Code, Push-Mitteilungen.
 * Mit Server gelten dieselben Regeln wie im Cockpit (Stufen A/B/C, Prüfprotokoll);
 * in der Offline-Demo wird alles mit dem Referenzszenario simuliert und als Demo gekennzeichnet.
 */
import { api, type Ich } from "../api";
import { HEUTE } from "../cockpit/kennzahlen";
import { esc, meldung } from "../ui";
import { dez, loc, tr, trText } from "../i18n";
import { bestaetigungsFenster, mitBestaetigung, type Verfahren } from "./bestaetigung";
import {
  alsAppGestartet, passkeyEinrichten, passkeyEntfernen, passkeys, passkeysMoeglich,
  pushAusschalten, pushEinschalten, pushStand, PUSH_TEXT, type PushStand
} from "./geraet";

type Art = "freigabe" | "verhandeln" | "ablehnen";
export interface OffeneFreigabe {
  projekt: { id: string; name: string; kurz: string };
  bkp: string; bezeichnung: string; menge: string; kraljic: string; budget: number; angebot: number; bestellKW: number;
  stufe: 0 | 1 | 2; stufeText: string; wer: string; regeln: string[]; darf: boolean; quelle: string; angebote: number;
  bestbieter: { name: string; ort: string; total: number; punkte: number; bewertung: number; praeq: boolean; auffaelligkeiten: number; bonitaet?: "gruen" | "gelb" | "rot" | null; performance?: { note: number; anzahl: number } | null } | null;
  verlauf: { art: Art; text: string; begruendung: string; benutzer: string; erstellt_am: string }[];
}
export interface Erledigt { projekt: { id: string; name: string; kurz: string } | null; bkp: string; benutzer: string; erstellt_am: string; bieter: string | null; betrag: number | null; stufeText: string; bestaetigt: string | null; quelle: string }
interface Daten { offen: OffeneFreigabe[]; erledigt: Erledigt[]; bestaetigung: Verfahren[] }

interface Quelle {
  demo: boolean;
  wer: () => string;
  laden(): Promise<Daten>;
  /** Liefert false bei Abbruch */
  entscheiden(x: OffeneFreigabe, art: Art, begruendung: string): Promise<boolean>;
}

const ART_TEXT: Record<Art, string> = { freigabe: tr("Freigegeben"), verhandeln: tr("Zurück an Verhandlung"), ablehnen: tr("Abgelehnt, Neuausschreibung") };
const rolleTr = (r: string) => tr(r);
const g = () => window as any;
const VE = () => g().VE;
const zeit = (z: string) => new Date(z).toLocaleString(loc(), { dateStyle: "short", timeStyle: "short" });

/* ---------- Offline-Demo: Referenzszenario, Rolle wählbar, Bestätigung und Push simuliert ---------- */
const ROLLEN_DEMO = { geschaeftsleitung: ["Gabriela Leitner", "Geschäftsleitung", [0, 1, 2]], einkaufsleitung: ["Elias Lang", "Einkaufsleitung", [0, 1]], einkauf: ["Eva Kaufmann", "Einkauf", [0]] } as const;
type DemoRolle = keyof typeof ROLLEN_DEMO;
const demoErledigt: Erledigt[] = [];

function demoQuelle(): Quelle {
  const rolle = (): DemoRolle => { const r = g().VSTORE.get("handy.rolle", "geschaeftsleitung"); return r in ROLLEN_DEMO ? r : "geschaeftsleitung"; };
  const projekt = () => { const p = g().VD.projekt; return { id: "demo", name: p.name, kurz: p.kurz }; };
  return {
    demo: true,
    wer: () => `${ROLLEN_DEMO[rolle()][0]} · ${rolleTr(ROLLEN_DEMO[rolle()][1])}`,
    async laden() {
      const E = VE(), F = g().VVIEWS.F, darf = ROLLEN_DEMO[rolle()][2] as readonly number[];
      const offen: OffeneFreigabe[] = g().VD.P.filter((p: any) => F.dec[p.k]?.kind !== "ok").map((p: any) => {
        const lv = E.level(p), m = E.vergleich(p.k), R = E.bewertung(m), w = m.bid[R[0].i], d = F.dec[p.k];
        return {
          projekt: projekt(), bkp: p.k, bezeichnung: p.n, menge: p.q, kraljic: p.kr, budget: p.b, angebot: p.o, bestellKW: E.bestellKW(p),
          stufe: lv.l, stufeText: E.STUFE[lv.l], wer: tr(["Einkauf", "Einkaufsleitung", "Geschäftsleitung"][lv.l]!), regeln: lv.f.map((f: string) => E.REGELN.find((r: any) => r.id === f).t),
          darf: darf.includes(lv.l), quelle: "simuliert", angebote: m.bid.length,
          bestbieter: { name: w.name, ort: w.b.ort, total: w.total, punkte: R[0].s, bewertung: w.b.rating, praeq: w.b.praeq, auffaelligkeiten: w.flags.length, bonitaet: w.boniAmpel ?? null, performance: w.perf ? { note: w.perf.gesamt, anzahl: w.perf.anzahl } : null },
          verlauf: d && d.kind !== "ok" ? [{ art: d.kind === "neg" ? "verhandeln" : "ablehnen", text: d.txt, begruendung: d.begruendung ?? "", benutzer: d.wer ?? "Demo", erstellt_am: d.zeit ?? new Date().toISOString() }] : []
        } satisfies OffeneFreigabe;
      });
      offen.sort((a, b) => Number(b.darf) - Number(a.darf) || a.bestellKW - b.bestellKW || b.stufe - a.stufe);
      // Freigaben aus dem Cockpit (Live-Ablauf) erscheinen ebenfalls unter „Erledigt“
      const ausCockpit: Erledigt[] = Object.entries(F.dec).filter(([k, d]: [string, any]) => d?.kind === "ok" && !demoErledigt.some(e => e.bkp === k))
        .map(([k, d]: [string, any]) => ({ projekt: projekt(), bkp: k, benutzer: String(d.txt).replace(/<[^>]+>/g, ""), erstellt_am: new Date().toISOString(), bieter: null, betrag: null, stufeText: E.STUFE[E.level(g().VD.P.find((p: any) => p.k === k)).l], bestaetigt: null, quelle: "cockpit" }));
      return { offen, erledigt: [...demoErledigt, ...ausCockpit], bestaetigung: ["passkey"] };
    },
    async entscheiden(x, art, begruendung) {
      const ok = await bestaetigungsFenster({ demo: true, titel: art === "freigabe" ? tr("Freigabe bestätigen") : tr("Entscheid bestätigen"), text: `${tr("BKP {k}", { k: x.bkp })} ${x.bezeichnung}: ${ART_TEXT[art]}`, anforderung: { verfahren: ["passkey"] } });
      if (!ok) return false;
      const E = VE(), F = g().VVIEWS.F, jetzt = new Date(), ts = jetzt.toLocaleString(loc()), wer = this.wer();
      const kind = art === "freigabe" ? "ok" : art === "verhandeln" ? "neg" : "rej";
      const txt = tr("{a} durch {p} (per Handy, Demo)", { a: ART_TEXT[art], p: wer });
      F.dec[x.bkp] = {
        kind, txt: esc(txt), begruendung, wer, zeit: jetzt.toISOString(),
        log: [`${ts} · ${tr("Empfehlung erstellt (Analyse-Agent)")}`, `${ts} · ${tr("Regelprüfung Stufe {s} (Compliance-Agent)", { s: x.stufeText })}`,
          esc(`${ts} · ${txt}, ${tr("bestätigt mit Face ID / Fingerabdruck (Simulation)")}${art === "freigabe" && x.bestbieter ? `: ${x.bestbieter.name}, ${E.chf(x.bestbieter.total)}` : ""}${begruendung ? ` · „${begruendung}“` : ""}`)]
      };
      if (art === "freigabe") demoErledigt.unshift({ projekt: projekt(), bkp: x.bkp, benutzer: wer, erstellt_am: jetzt.toISOString(), bieter: x.bestbieter?.name ?? null, betrag: x.bestbieter?.total ?? null, stufeText: x.stufeText, bestaetigt: "passkey", quelle: "handy" });
      return true;
    }
  };
}

/* ---------- Serverbetrieb: dieselbe Schnittstelle wie das Cockpit ---------- */
function serverQuelle(ich: Ich): Quelle {
  return {
    demo: false,
    wer: () => `${ich.name} · ${tr(ich.rolleText)}`,
    laden: () => api<Daten>("GET", "/api/freigaben"),
    async entscheiden(x, art, begruendung) {
      const url = `/api/projekte/${x.projekt.id}/pakete/${encodeURIComponent(x.bkp)}/entscheide`;
      const e = await mitBestaetigung(best => api<Record<string, unknown>>("POST", url, { art, begruendung, quelle: "handy", ...(best ? { bestaetigung: best } : {}) }),
        art === "freigabe" ? tr("Freigabe bestätigen") : tr("Entscheid bestätigen"), `${tr("BKP {k}", { k: x.bkp })} ${x.bezeichnung}: ${ART_TEXT[art]}`);
      if (!e) return false;
      // Das Cockpit (Live-Ablauf, Protokoll) übernimmt den Entscheid ohne Neuladen
      document.dispatchEvent(new CustomEvent("voss:entscheid", { detail: { ...e, projektId: x.projekt.id } }));
      return true;
    }
  };
}

/* ---------- Ansicht ---------- */
type Filter = "mir" | "alle" | "erledigt";
let quelle: Quelle;
const zustand: { filter: Filter; daten: Daten | null; offen: string | null } = { filter: "mir", daten: null, offen: null };

const schluessel = (x: { projekt: { id: string } | null; bkp: string }) => `${x.projekt?.id ?? ""}:${x.bkp}`;

function karte(x: OffeneFreigabe, E: any) {
  const d = x.bestbieter, abw = d ? (d.total / x.budget - 1) * 100 : 0, kw = x.bestellKW, dringend = kw - HEUTE <= 4;
  const offen = zustand.offen === schluessel(x);
  return `<article class="hb-karte ${offen ? "offen" : ""}" data-key="${esc(schluessel(x))}">
    <div class="hb-kopf"><span class="tag ${x.stufeText}">${tr("Stufe {s}", { s: x.stufeText })}</span><span class="hb-frist ${dringend ? "dringend" : ""}">${tr("Bestellen bis KW {kw}", { kw })}</span></div>
    <button class="hb-titel" data-det aria-expanded="${offen}"><b>${tr("BKP {k}", { k: esc(x.bkp) })} · ${esc(x.bezeichnung)}</b><small>${esc(x.projekt.kurz || x.projekt.name)} · ${esc(x.menge)}</small></button>
    ${d ? `<div class="hb-betrag"><b>${E.chf(d.total)}</b><span class="${abw > 0 ? "dn" : "up"}">${E.pct(abw)} ${tr("zum Budget")}</span></div>
    <p class="hb-bieter">${tr("Empfehlung")}: <b>${esc(d.name)}</b>${d.ort ? `, ${esc(d.ort)}` : ""} · ${tr("{n} Punkte", { n: String(d.punkte.toFixed(2)).replace(".", dez()) })} · ${tr("{n} Angebote", { n: x.angebote })}${x.quelle === "simuliert" ? ` (${tr("simuliert")})` : ""}</p>
    <p class="hb-bieter">${g().VPRUEF ? g().VPRUEF.ampelTag(d.bonitaet ?? undefined) : ""}${d.performance ? ` · ${tr("Performance {g} / 5 aus {n} Aufträgen", { g: d.performance.note.toFixed(1).replace(".", dez()), n: d.performance.anzahl })}` : ""}</p>` : `<p class="hb-bieter">${tr("Noch keine Angebote")}</p>`}
    ${x.verlauf.length ? `<p class="hb-verlauf">${esc(x.verlauf[x.verlauf.length - 1]!.text)} · ${esc(x.verlauf[x.verlauf.length - 1]!.benutzer)}${x.verlauf[x.verlauf.length - 1]!.begruendung ? `: „${esc(x.verlauf[x.verlauf.length - 1]!.begruendung)}“` : ""}</p>` : ""}
    <div class="hb-det">
      <dl><dt>${tr("Budget")}</dt><dd>${E.chf(x.budget)}</dd><dt>${tr("Freigabe durch")}</dt><dd>${esc(tr(x.wer))}</dd><dt>${tr("Beschaffungsart")}</dt><dd>${esc(tr(x.kraljic))}</dd>
      ${d ? `<dt>${tr("Bieter")}</dt><dd>${d.performance ? tr("Performance {g} / 5 aus {n} Aufträgen", { g: d.performance.note.toFixed(1).replace(".", dez()), n: d.performance.anzahl }) : tr("Bewertung") + " " + String(d.bewertung.toFixed(1)).replace(".", dez()) + " / 5"} · ${d.praeq ? tr("präqualifiziert") : tr("nicht präqualifiziert")}${d.auffaelligkeiten ? ` · ${tr("{n} Auffälligkeit(en)", { n: d.auffaelligkeiten })}` : ""}</dd>` : ""}</dl>
      <b class="hb-u">${tr("Warum Stufe {s}?", { s: x.stufeText })}</b><ul class="hb-regeln">${x.regeln.length ? x.regeln.map(r => `<li>${esc(trText(r))}</li>`).join("") : `<li>${tr("Wertgrenze des Regelwerks")}</li>`}</ul>
      ${x.verlauf.length ? `<b class="hb-u">${tr("Verlauf")}</b><ul class="hb-regeln">${x.verlauf.map(v => `<li>${esc(zeit(v.erstellt_am))} · ${esc(v.text)} · ${esc(v.benutzer)}${v.begruendung ? `: „${esc(v.begruendung)}“` : ""}</li>`).join("")}</ul>` : ""}
      ${quelle.demo || x.projekt.id === g().VPROJEKT ? `<button class="btn sm" data-open="${esc(x.bkp)}">${tr("Preisspiegel und Agenten im Cockpit")}</button>` : ""}
    </div>
    ${x.darf ? `<div class="hb-aktion"><button class="btn bad" data-art="ablehnen">✕ ${tr("Ablehnen")}</button><button class="btn ok" data-art="freigabe">✓ ${x.stufe ? tr("Freigeben") : tr("Vergabe bestätigen")}</button></div>`
      : `<p class="hb-recht">${tr(x.stufe < 2 ? (quelle.demo ? "Ihre Demo-Rolle darf hier nicht entscheiden: Stufe {s} gibt {wer} oder höher frei." : "Ihre Rolle darf hier nicht entscheiden: Stufe {s} gibt {wer} oder höher frei.") : (quelle.demo ? "Ihre Demo-Rolle darf hier nicht entscheiden: Stufe {s} gibt {wer} frei." : "Ihre Rolle darf hier nicht entscheiden: Stufe {s} gibt {wer} frei."), { s: x.stufeText, wer: esc(tr(x.wer)) })}</p>`}
  </article>`;
}

function erledigtKarte(e: Erledigt, E: any) {
  const wie = e.bestaetigt === "passkey" ? (quelle.demo ? tr("Face ID / Fingerabdruck (Simulation)") : "Passkey") : e.bestaetigt === "code" ? tr("Code") : "";
  return `<article class="hb-karte erledigt"><div class="hb-kopf"><span class="tag ${esc(e.stufeText)}">${tr("Stufe {s}", { s: esc(e.stufeText) })}</span><span class="hb-frist">${esc(zeit(e.erstellt_am))}</span></div>
    <div class="hb-titel"><b>✓ ${tr("BKP {k} freigegeben", { k: esc(e.bkp) })}</b><small>${esc(e.projekt?.kurz ?? "")}${e.bieter ? ` · ${esc(e.bieter)}, ${E.chf(e.betrag ?? 0)}` : ""}</small></div>
    <p class="hb-verlauf">${esc(e.benutzer)} · ${e.quelle === "handy" ? tr("per Handy") : tr("im Cockpit")}${e.quelle === "handy" || e.bestaetigt ? `, ${wie ? tr("bestätigt mit {m}", { m: wie }) : tr("bestätigt ohne zweiten Faktor")}` : ""}</p></article>`;
}

async function geraetKarte(): Promise<string> {
  if (quelle.demo) {
    const r = g().VSTORE.get("handy.rolle", "geschaeftsleitung");
    return `<section class="card hb-geraet"><h3>${tr("Auf diesem Gerät (Demo)")}</h3>
      <label class="hb-zeile"><span><b>${tr("Ich bin")}</b><small>${tr("Bestimmt, welche Stufen Sie freigeben dürfen")}</small></span>
        <select class="sel" id="hb-rolle">${Object.entries(ROLLEN_DEMO).map(([k, v]) => `<option value="${k}" ${k === r ? "selected" : ""}>${tr(v[1])} (${tr("Stufe {s}", { s: v[2].map(i => "ABC"[i]).join(", ") })})</option>`).join("")}</select></label>
      <div class="hb-zeile"><span><b>${tr("Bestätigung")}</b><small>${tr("Jeder Entscheid mit Face ID oder Fingerabdruck (Passkey). In der Demo simuliert.")}</small></span><span class="tag okk">${tr("aktiv")}</span></div>
      <div class="hb-zeile"><span><b>${tr("Push-Mitteilungen")}</b><small>${tr("Im Serverbetrieb meldet das Handy jede neue Freigabe, die auf Sie wartet.")}</small></span><button class="btn sm" id="hb-pushdemo">${tr("Mitteilung simulieren")}</button></div></section>`;
  }
  const [pk, stand] = await Promise.all([passkeys().catch(() => []), pushStand().catch((): PushStand => "nicht-moeglich")]);
  const v = zustand.daten?.bestaetigung ?? [];
  return `<section class="card hb-geraet"><h3>${tr("Sicherheit und Mitteilungen")}</h3>
    <div class="hb-zeile"><span><b>${tr("Bestätigung von Entscheiden")}</b><small>${v.length ? tr("Aktiv: {v}", { v: v.map(x => (x === "passkey" ? "Passkey" : tr("Code aus der Authenticator-App"))).join(` ${tr("oder")} `) }) : tr("Noch nicht eingerichtet. Mit einem Passkey gilt jede Freigabe erst nach Face ID oder Fingerabdruck.")}</small></span>
      ${passkeysMoeglich() ? `<button class="btn sm ${pk.length ? "" : "pri"}" id="hb-pk">${pk.length ? tr("Weiteren Passkey") : tr("Passkey einrichten")}</button>` : ""}</div>
    ${pk.map(p => `<div class="hb-zeile hb-sub"><span><b>${esc(p.name)}</b><small>${tr("eingerichtet {d}", { d: esc(zeit(p.erstellt_am)) })}${p.zuletzt_am ? ` · ${tr("zuletzt {d}", { d: esc(zeit(p.zuletzt_am)) })}` : ""}</small></span><button class="btn sm" data-pkweg="${esc(p.id)}">${tr("Entfernen")}</button></div>`).join("")}
    <div class="hb-zeile"><span><b>${tr("Push-Mitteilungen")}</b><small id="hb-pushtxt">${esc(tr(PUSH_TEXT[stand]))}</small></span>
      ${stand === "aktiv" ? `<span class="hb-knoepfe"><button class="btn sm" id="hb-pushtest">${tr("Test")}</button><button class="btn sm" id="hb-pushaus">${tr("Ausschalten")}</button></span>` : stand === "aus" ? `<button class="btn sm pri" id="hb-pushan">${tr("Einschalten")}</button>` : ""}</div></section>`;
}

async function zeichne(el: HTMLElement) {
  const E = VE(), d = zustand.daten;
  if (!d) return;
  const mir = d.offen.filter(x => x.darf), liste = zustand.filter === "mir" ? mir : d.offen;
  const kopf = mir.length ? (mir.length === 1 ? tr("1 Freigabe wartet auf Sie") : tr("{n} Freigaben warten auf Sie", { n: mir.length })) : tr("Keine Freigabe wartet auf Sie");
  const inhalt = zustand.filter === "erledigt"
    ? (d.erledigt.length ? d.erledigt.map(e => erledigtKarte(e, E)).join("") : `<p class="hb-leer">${tr("Noch keine Freigaben erteilt.")}</p>`)
    : (liste.length ? liste.map(x => karte(x, E)).join("") : `<p class="hb-leer">${zustand.filter === "mir" ? (quelle.demo ? tr("Alles erledigt. Neue Freigaben erscheinen hier.") : tr("Alles erledigt. Neue Freigaben erscheinen hier und als Mitteilung.")) : tr("Keine offenen Freigaben.")}</p>`);
  el.innerHTML = `<div class="hb-oben"><div><h2>${kopf}</h2><p class="sub">${esc(quelle.wer())}${quelle.demo ? ` · ${tr("Demo mit fiktiven Daten")}` : ""}</p></div>
    <div class="seg hb-filter" role="tablist">${([["mir", tr("Für mich ({n})", { n: mir.length })], ["alle", tr("Alle offenen ({n})", { n: d.offen.length })], ["erledigt", tr("Erledigt")]] as const).map(([k, t]) => `<button role="tab" data-f="${k}" class="${zustand.filter === k ? "on" : ""}" aria-selected="${zustand.filter === k}">${t}</button>`).join("")}</div></div>
    <div class="hb-liste">${inhalt}</div><div id="hb-geraet"></div>`;
  const ger = el.querySelector<HTMLElement>("#hb-geraet")!;
  ger.innerHTML = await geraetKarte();
}

/** Fenster für den Entscheid: Begründung (bei Ablehnung Pflicht), dann Bestätigung */
function entscheidFenster(x: OffeneFreigabe, art: Art): Promise<{ art: Art; begruendung: string } | null> {
  return new Promise(resolve => {
    const E = VE(), box = document.createElement("div");
    box.className = "modal hb-sheet";
    const frei = art === "freigabe";
    box.innerHTML = `<form class="card" role="dialog" aria-modal="true" aria-labelledby="het">
      <h3 id="het">${frei ? (x.stufe ? tr("Freigeben") : tr("Vergabe bestätigen")) : tr("Nicht freigeben")}: ${tr("BKP {k}", { k: esc(x.bkp) })}</h3>
      <p class="sub">${esc(x.bezeichnung)}${x.bestbieter ? ` · ${esc(x.bestbieter.name)}, ${E.chf(x.bestbieter.total)}` : ""} · ${tr("Stufe {s}", { s: x.stufeText })}</p>
      ${frei ? "" : `<div class="hb-wahl" role="radiogroup"><label><input type="radio" name="art" value="ablehnen" checked> ${tr("Ablehnen, neu ausschreiben")}</label><label><input type="radio" name="art" value="verhandeln"> ${tr("Zurück an die Verhandlung")}</label></div>`}
      <label class="hb-code">${frei ? tr("Begründung (freiwillig)") : tr("Begründung (Pflicht)")}<textarea name="b" rows="3" maxlength="2000" ${frei ? "" : "required"} placeholder="${frei ? tr("z. B. Termin gesichert, Preis im Rahmen") : tr("z. B. Preis 12 % über Budget, bitte nachverhandeln")}"></textarea></label>
      <p class="hb-hinweis">${tr("Der Entscheid steht mit Begründung, Zeit und Ihrer Bestätigung im Prüfprotokoll.")}</p>
      <button class="btn ${frei ? "ok" : "bad"} hb-gross">${frei ? "✓ " + tr("Freigeben und bestätigen") : tr("Entscheid bestätigen")}</button>
      <button type="button" class="btn hb-gross hb-ab" data-x>${tr("Abbrechen")}</button></form>`;
    document.body.appendChild(box);
    const zu = (v: { art: Art; begruendung: string } | null) => { box.remove(); resolve(v); };
    box.querySelector("form")!.addEventListener("submit", e => {
      e.preventDefault();
      const a = frei ? "freigabe" : (box.querySelector<HTMLInputElement>("[name=art]:checked")!.value as Art);
      zu({ art: a, begruendung: box.querySelector<HTMLTextAreaElement>("[name=b]")!.value.trim() });
    });
    box.querySelector("[data-x]")!.addEventListener("click", () => zu(null));
    box.addEventListener("keydown", e => { if (e.key === "Escape") zu(null); });
    box.querySelector<HTMLElement>(frei ? "button.ok" : "textarea")!.focus();
  });
}

/** Banner wie eine Push-Mitteilung (Demo und im Vordergrund) */
export function zeigeBanner(titel: string, text: string, ziel?: string) {
  document.querySelector(".hb-push")?.remove();
  const b = document.createElement("button");
  b.className = "hb-push";
  b.innerHTML = `<span class="hb-push-ico">V</span><span><b>${esc(titel)}</b><small>${esc(text)}</small></span>`;
  b.addEventListener("click", () => { b.remove(); if (ziel) { location.hash = ziel; } });
  document.body.appendChild(b);
  setTimeout(() => b.classList.add("weg"), 7000);
  setTimeout(() => b.remove(), 7600);
}

async function simulierePush() {
  const d = zustand.daten, x = d?.offen.find(o => o.darf) ?? d?.offen[0];
  if (!x) { meldung(tr("Keine offene Freigabe für die Simulation")); return; }
  if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission().catch(() => undefined);
  meldung(tr("Mitteilung kommt in 3 Sekunden. Sie können die App auch kurz verlassen."));
  setTimeout(async () => {
    const titel = tr("Freigabe wartet · Stufe {s}", { s: x.stufeText }), text = tr("BKP {k} {n}: Empfehlung liegt vor. Jetzt prüfen und entscheiden.", { k: x.bkp, n: x.bezeichnung }), ziel = `#/freigaben?k=${encodeURIComponent(x.bkp)}`;
    const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration().catch(() => undefined) : undefined;
    if (reg && "Notification" in window && Notification.permission === "granted" && document.visibilityState === "hidden")
      await reg.showNotification(titel, { body: text + ` (${tr("Demo")})`, icon: "icons/icon-192.png", badge: "icons/icon-192.png", tag: "demo", data: { url: ziel } }).catch(() => undefined);
    zeigeBanner(titel + ` (${tr("Demo")})`, text, ziel);
  }, 3000);
}

function ansicht() {
  return {
    title: tr("Freigaben"),
    crumb: quelle.demo ? `${tr("Freigaben per Handy")} · ${tr("Demo")}` : tr("Freigaben per Handy"),
    html: `<div class="hb" id="hb"><p class="hb-leer">${tr("Freigaben werden geladen …")}</p></div>`,
    mount() {
      const el = document.querySelector<HTMLElement>("#hb")!;
      // Aufruf aus einer Mitteilung: #/freigaben?k=281&p=<projekt>
      const q = new URLSearchParams(location.hash.split("?")[1] ?? "");
      const laden = async () => {
        try { zustand.daten = await quelle.laden(); }
        catch (e) { el.innerHTML = `<div class="card"><h3>${tr("Freigaben konnten nicht geladen werden")}</h3><p class="sub">${esc(trText((e as Error).message))}</p></div>`; return; }
        if (q.get("k")) {
          const x = zustand.daten.offen.find(o => o.bkp === q.get("k") && (!q.get("p") || o.projekt.id === q.get("p") || quelle.demo));
          if (x) { zustand.offen = schluessel(x); zustand.filter = x.darf ? "mir" : "alle"; }
          q.delete("k");
        }
        await zeichne(el);
        const k = zustand.offen && el.querySelector(`[data-key="${CSS.escape(zustand.offen)}"]`);
        if (k) k.scrollIntoView({ block: "center", behavior: "smooth" });
      };
      const klick = async (ev: Event) => {
        const t = ev.target as HTMLElement;
        const f = t.closest<HTMLElement>("[data-f]");
        if (f) { zustand.filter = f.dataset.f as Filter; await zeichne(el); return; }
        const k = t.closest<HTMLElement>(".hb-karte[data-key]");
        if (t.closest("[data-det]") && k) { zustand.offen = zustand.offen === k.dataset.key ? null : k.dataset.key!; k.classList.toggle("offen", zustand.offen === k.dataset.key); t.closest("[data-det]")!.setAttribute("aria-expanded", String(zustand.offen === k.dataset.key)); return; }
        const a = t.closest<HTMLButtonElement>("[data-art]");
        if (a && k) {
          const x = zustand.daten!.offen.find(o => schluessel(o) === k.dataset.key)!;
          const w = await entscheidFenster(x, a.dataset.art as Art);
          if (!w) return;
          a.disabled = true;
          try {
            if (!(await quelle.entscheiden(x, w.art, w.begruendung))) return;
            k.classList.add("weg");
            meldung(w.art === "freigabe" ? tr("BKP {k} freigegeben und protokolliert", { k: x.bkp }) : tr("BKP {k}: {a} (protokolliert)", { k: x.bkp, a: ART_TEXT[w.art] }));
            zustand.offen = null;
            setTimeout(laden, 350);
          } catch (x2) { meldung((x2 as Error).message, "fehler"); }
          finally { a.disabled = false; }
          return;
        }
        try {
          if (t.closest("#hb-pushdemo")) { await simulierePush(); return; }
          if (t.closest("#hb-pk")) { if (await passkeyEinrichten()) { meldung(tr("Passkey eingerichtet. Entscheide gelten ab jetzt nur mit Bestätigung.")); await laden(); } return; }
          const weg = t.closest<HTMLElement>("[data-pkweg]");
          if (weg) { if (await passkeyEntfernen(weg.dataset.pkweg!)) { meldung(tr("Passkey entfernt")); await laden(); } return; }
          if (t.closest("#hb-pushan")) { const s = await pushEinschalten(); meldung(tr(PUSH_TEXT[s]), s === "aktiv" ? "ok" : "fehler"); await zeichne(el); return; }
          if (t.closest("#hb-pushaus")) { await pushAusschalten(); await zeichne(el); return; }
          if (t.closest("#hb-pushtest")) { const r = await api<{ gesendet: number }>("POST", "/api/push/test"); meldung(r.gesendet ? tr("Test-Mitteilung gesendet") : tr("Keine Mitteilung zugestellt. Bitte erneut einschalten."), r.gesendet ? "ok" : "fehler"); return; }
        } catch (x2) { meldung((x2 as Error).name === "NotAllowedError" ? tr("Abgebrochen") : trText((x2 as Error).message), "fehler"); }
      };
      const wechsel = async (ev: Event) => {
        if ((ev.target as HTMLElement).id === "hb-rolle") { g().VSTORE.set("handy.rolle", (ev.target as HTMLSelectElement).value); await laden(); }
      };
      el.addEventListener("click", klick);
      el.addEventListener("change", wechsel);
      laden();
    }
  };
}

const ICON = '<path d="M9 2.5h6a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2z"/><path d="M11 18.5h2"/><path d="M9.5 10.5l1.8 1.8 3.4-3.6"/>';

/** Baut die Ansicht „Freigaben“ ein (nach views.js, vor app.js) */
export function installiere(ich?: Ich) {
  const V = g().VVIEWS;
  quelle = ich ? serverQuelle(ich) : demoQuelle();
  V.freigaben = ansicht;
  if (!V.NAV.some((n: string[]) => n[0] === "freigaben")) V.NAV.splice(V.NAV.findIndex((n: string[]) => n[0] === "flow") + 1, 0, ["freigaben", "nav_freigaben"]);
  const ico = V.ico;
  V.ico = (k: string) => (k === "freigaben" ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON}</svg>` : ico(k));
  // Bezeichnung im Menü
  const t = g().I18N.t;
  g().I18N.t = (k: string) => (k === "nav_freigaben" ? tr("Freigaben") : t(k));
  // Eine Mitteilung angetippt, während die App offen ist: zur Freigabe springen
  navigator.serviceWorker?.addEventListener("message", ev => { if (ev.data?.typ === "oeffne" && typeof ev.data.url === "string") location.hash = ev.data.url.replace(/^.*#/, "#"); });
}

/** Als Handy-App gestartet und schmaler Bildschirm: direkt in die Freigaben */
export const startInFreigaben = () => alsAppGestartet() && innerWidth < 760;
