/**
 * Projektabwicklung: Nachtragsprüfung, Rechnungsprüfung, Versicherungen und Garantien, Vertragsunterzeichnung.
 * Verträge ergeben sich aus den Bestbietern des Projekts; Nachträge, Rechnungen und Nachweise sind Demo-Daten (fiktiv),
 * bis die Anbindung an Buchhaltung und Dokumentenablage steht. Entscheide gelten nach den Freigabestufen A/B/C.
 * Bonität kommt aus der Bieterprüfung (falls vorhanden), sie wird hier nicht neu berechnet.
 */
import {
  anforderungen, demoAbwicklung, garantiefristen, isoTag, nachweisStatus, plusTage, pruefeNachtrag, pruefeRechnung, rueckbehaltSatz,
  sicherheitBetrag, vertragsreife, NACHWEIS_TEXT,
  type AmpelA, type Befund, type EntscheidStatus, type Nachtrag, type Nachweis, type NachweisTyp, type Rechnung, type Vertrag
} from "@voss/core";
import { esc, frage, meldung } from "../ui";
import { loc, tr } from "../i18n";
import "../styles/abwicklung.css";

const g = () => window as any;
const VE = () => g().VE;
type Tab = "nachtraege" | "rechnungen" | "versicherungen" | "unterzeichnung";
const TABS: [Tab, string][] = [["nachtraege", "Nachträge"], ["rechnungen", "Rechnungen"], ["versicherungen", "Versicherungen und Garantien"], ["unterzeichnung", "Vertragsunterzeichnung"]];

/* ---------- Rollen und Stufen (wie Vergaben) ---------- */
const ROLLE_TEXT: Record<string, string> = { geschaeftsleitung: "Geschäftsleitung", einkaufsleitung: "Einkaufsleitung", einkauf: "Einkauf", admin: "Administration", lesen: "Nur lesen" };
const DARF: Record<string, number[]> = { geschaeftsleitung: [0, 1, 2], einkaufsleitung: [0, 1], einkauf: [0] };
const STUFE = ["A", "B", "C"];
const WER = ["Einkauf", "Einkaufsleitung", "Geschäftsleitung"];
const DEMO_NAMEN: Record<string, string> = { geschaeftsleitung: "Gabriela Leitner", einkaufsleitung: "Elias Lang", einkauf: "Eva Kaufmann" };
const ich = () => {
  const i = g().VICH;
  if (i) return { name: String(i.name), rolle: String(i.rolle), demo: !!i.mandant?.demo };
  const r = g().VSTORE.get("handy.rolle", "geschaeftsleitung");
  return { name: DEMO_NAMEN[r] ?? DEMO_NAMEN.geschaeftsleitung!, rolle: r in DEMO_NAMEN ? r : "geschaeftsleitung", demo: true };
};
const darf = (stufe: number) => (DARF[ich().rolle] ?? []).includes(stufe);

/* ---------- Formatierung ---------- */
const chf = (x: number) => "CHF " + Math.round(x).toLocaleString(loc());
const chf2 = (x: number) => "CHF " + x.toLocaleString(loc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const datum = (d: string | null) => (d ? new Date(d + "T00:00:00").toLocaleDateString(loc()) : "–");
const AMPEL_TXT: Record<AmpelA, string> = { gruen: "in Ordnung", gelb: "beachten", rot: "handeln" };
const ampel = (a: AmpelA, text?: string) => `<span class="aw-amp ${a}" title="${esc(tr(AMPEL_TXT[a]))}"><i></i>${text ? esc(text) : ""}</span>`;
/** Befund übersetzen, Beträge und Daten im Platzhalter formatieren */
const befundText = (b: Befund) => tr(b.text, Object.fromEntries(Object.entries(b.p ?? {}).map(([k, v]) => [k, typeof v === "number" && ["g", "b", "m", "d"].includes(k) && v > 999 ? chf(v) : typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) ? datum(v) : k === "b" && typeof v === "string" ? tr(v) : v])));
const BEFUND_KL: Record<Befund["art"], string> = { ok: "okk", info: "", warn: "warn", bad: "bad" };
const befunde = (B: Befund[]) => `<ul class="aw-bef">${B.map(b => `<li class="${b.art}"><span class="tag ${BEFUND_KL[b.art]}">${tr({ ok: "OK", info: "Hinweis", warn: "Prüfen", bad: "Fehler" }[b.art])}</span> ${esc(befundText(b))}</li>`).join("")}</ul>`;
const STATUS_TAG = (s: EntscheidStatus) => ({ offen: `<span class="tag warn">${tr("offen")}</span>`, freigegeben: `<span class="tag okk">${tr("freigegeben")}</span>`, verhandeln: `<span class="tag">${tr("in Verhandlung")}</span>`, abgelehnt: `<span class="tag bad">${tr("abgelehnt")}</span>` })[s];

/* ---------- Daten ---------- */
interface Entscheid { status: EntscheidStatus; betrag?: number; wer: string; rolle: string; zeit: string; begruendung: string; }
interface Zustand { e: Record<string, Entscheid>; nw: Nachweis[]; unterz: Record<string, { wer: string; zeit: string }>; stand: Record<string, number>; }
const SCHLUESSEL = () => `abwicklung.${g().VPROJEKT ?? "demo"}`;
const laden = (): Zustand => ({ e: {}, nw: [], unterz: {}, stand: {}, ...g().VSTORE.get(SCHLUESSEL(), {}) });
const speichern = (z: Zustand) => g().VSTORE.set(SCHLUESSEL(), z);

/** Verträge im Demo-Projekt: abgeschlossene, laufende und noch nicht unterzeichnete Vergaben */
const ABGENOMMEN: Record<string, number> = { "112": -660, "13": -400 };
const UNTERZEICHNET = ["112", "13", "211", "221", "224", "222", "242", "271"];
const OFFEN_ZUR_UNTERZEICHNUNG = ["232", "254", "244", "285"];

let cache: { key: string; heute: string; V: Vertrag[]; d: ReturnType<typeof demoAbwicklung> } | null = null;
function daten() {
  const heute = new Date(), E = VE(), VD = g().VD, z = laden();
  const key = `${g().VPROJEKT ?? "demo"}:${VD.P.length}`;
  if (!cache || cache.key !== key || cache.heute !== isoTag(heute)) {
    const ks = [...UNTERZEICHNET, ...OFFEN_ZUR_UNTERZEICHNUNG].filter(k => VD.P.some((p: any) => p.k === k));
    const liste = ks.length >= 4 ? ks : VD.P.slice(0, 8).map((p: any) => p.k);
    const V: Vertrag[] = liste.map((k: string, i: number) => {
      const p = VD.P.find((x: any) => x.k === k), m = E.vergleich(k), R = E.bewertung(m), w = m.bid[R[0].i];
      const pauschal = m.pos.length <= 1 || ["13", "222", "287"].includes(k);
      const signiert = UNTERZEICHNET.includes(k) || (!ks.length && i < 5);
      return {
        bkp: k, bezeichnung: p.n, unternehmer: { id: w.b.id ?? w.name, name: w.name, ort: w.b.ort ?? "" }, summe: Math.round(w.total), art: p.a, preisart: pauschal ? "Pauschal" : "Einheitspreis",
        positionen: m.pos.map((x: any, j: number) => ({ nr: x.nr, t: x.t, u: x.u, ep: Math.round(w.ep[j] * 100) / 100 })),
        unterzeichnet: signiert ? plusTage(heute, -120 + i * 9) : null, abnahme: ABGENOMMEN[k] != null ? plusTage(heute, ABGENOMMEN[k]!) : null
      };
    });
    const d = demoAbwicklung(V.filter(v => v.unterzeichnet), heute);
    const d2 = demoAbwicklung(V.filter(v => !v.unterzeichnet), heute);
    // Bei offenen Verträgen fehlen noch einzelne Nachweise (Beispiele für die Sperre)
    const offen = V.filter(v => !v.unterzeichnet).map(v => v.unternehmer.id);
    d.nachweise.push(...d2.nachweise.filter(n => !(n.unternehmer === offen[0] && (n.typ === "gav" || n.typ === "erfuellung")) && !(n.unternehmer === offen[2] && n.typ === "sozial")));
    cache = { key, heute: isoTag(heute), V, d };
  }
  const { V, d } = cache;
  // Entscheide und Erfassungen aus dem Zustand anwenden
  const V2 = V.map(v => (z.unterz[v.bkp] && !v.unterzeichnet ? { ...v, unterzeichnet: z.unterz[v.bkp]!.zeit.slice(0, 10) } : v));
  const N = d.nachtraege.map(n => { const e = z.e[n.id]; return e ? { ...n, status: e.status, anerkannt: e.betrag } : n; });
  const R = d.rechnungen.map(r => { const e = z.e[r.id]; return e ? { ...r, status: e.status, bezahlt: e.betrag } : r; });
  const NW = [...d.nachweise.filter(n => !z.nw.some(x => x.id === n.id)), ...z.nw];
  const stand = { ...d.leistungsstand, ...z.stand };
  return { heute, V: V2, N, R, NW, stand, z };
}
type Daten = ReturnType<typeof daten>;
const schwellen = () => ({ A: VE().state.A, B: VE().state.B });
const bonitaet = (v: Vertrag): { ampel: AmpelA; ueberLimite?: boolean; score?: number } | null => {
  try {
    const b = VE().pruefung?.()?.bonitaet?.[v.unternehmer.id];
    if (!b) return null;
    const ueberLimite = b.limite_chf != null && v.summe > b.limite_chf;
    return { ampel: b.ampel === "gruen" && ueberLimite ? "gelb" : b.ampel, ueberLimite, score: b.score };
  } catch { return null; }
};
const sicherheitGeleistet = (v: Vertrag, D: Daten) => D.NW.some(n => n.unternehmer === v.unternehmer.id && n.typ === "maengel" && !n.zugesagt && (n.betrag ?? 0) >= sicherheitBetrag(v));
const vertragVon = (D: Daten, bkp: string) => D.V.find(v => v.bkp === bkp)!;

/* ---------- KI-Einschätzung (regelbasiert, nachvollziehbar) ---------- */
function einschaetzungNachtrag(n: Nachtrag, p: ReturnType<typeof pruefeNachtrag>) {
  const k = p.empfohlen < n.betrag ? tr("Anerkennbar sind {e} statt {b} (−{q} %).", { e: chf(p.empfohlen), b: chf(n.betrag), q: Math.round((1 - p.empfohlen / n.betrag) * 100) }) : tr("Der geforderte Betrag ist plausibel.");
  const was = { freigeben: tr("Freigeben."), verhandeln: tr("Nachverhandeln: Vertragspreise ansetzen und fehlende Nachweise verlangen."), ablehnen: tr("Ablehnen: kein Anspruch nach Vertrag.") }[p.empfehlung];
  return `${was} ${k} ${tr("Nachträge in diesem Gewerk: {q} % der Vertragssumme.", { q: (Math.round(p.quoteKumuliert * 1000) / 10).toLocaleString(loc()) })}`;
}

/* ---------- Ansicht ---------- */
const zustand: { tab: Tab; offen: string | null; filter: "offen" | "alle" } = { tab: "nachtraege", offen: null, filter: "offen" };

function kopf(D: Daten) {
  const S = schwellen();
  const offeneN = D.N.filter(n => n.status === "offen");
  const nSumme = offeneN.reduce((a, n) => a + n.betrag, 0);
  const nEmpf = offeneN.reduce((a, n) => a + pruefeNachtrag(n, vertragVon(D, n.bkp), D.N, S).empfohlen, 0);
  const offeneR = D.R.filter(r => r.status === "offen");
  const rGef = offeneR.reduce((a, r) => a + r.gefordert, 0);
  const rGep = offeneR.reduce((a, r) => { const v = vertragVon(D, r.bkp); return a + pruefeRechnung(r, v, D.N, D.stand[r.bkp] ?? 0, S, sicherheitGeleistet(v, D)).zahlbar; }, 0);
  const nwAmp = D.V.flatMap(v => anforderungen(v, D.heute).map(a => nachweisStatus(a, D.NW.filter(n => n.unternehmer === v.unternehmer.id), D.heute).ampel));
  const gesperrt = D.V.filter(v => !v.unterzeichnet && !vertragsreife(v, D.NW.filter(n => n.unternehmer === v.unternehmer.id), D.heute, bonitaet(v)).bereit).length;
  const kachel = (lb: string, v: string, d: string, tab: Tab) => `<button class="xk aw-k" data-tab="${tab}"><div class="lb">${lb}</div><div class="v">${v}</div><div class="d">${d}</div></button>`;
  return `<div class="xgrid xk4 aw-kacheln">
    ${kachel(tr("Offene Nachträge"), String(offeneN.length), tr("{b} gefordert, {e} plausibel", { b: chf(nSumme), e: chf(nEmpf) }), "nachtraege")}
    ${kachel(tr("Offene Rechnungen"), String(offeneR.length), tr("{b} gefordert, {e} geprüft", { b: chf(rGef), e: chf(rGep) }), "rechnungen")}
    ${kachel(tr("Nachweise"), `${nwAmp.filter(a => a === "rot").length} <small>${tr("rot")}</small> · ${nwAmp.filter(a => a === "gelb").length} <small>${tr("gelb")}</small>`, tr("Versicherungen, Garantien, Eignung"), "versicherungen")}
    ${kachel(tr("Unterzeichnung gesperrt"), String(gesperrt), tr("von {n} Verträgen zur Unterzeichnung", { n: D.V.filter(v => !v.unterzeichnet).length }), "unterzeichnung")}</div>`;
}

const filterLeiste = () => `<div class="seg aw-filter">${(["offen", "alle"] as const).map(f => `<button data-filter="${f}" class="${zustand.filter === f ? "on" : ""}">${f === "offen" ? tr("Offen") : tr("Alle")}</button>`).join("")}</div>`;
const entscheidZeile = (z: Zustand, id: string) => { const e = z.e[id]; return e ? `<p class="aw-log">${esc(new Date(e.zeit).toLocaleString(loc(), { dateStyle: "short", timeStyle: "short" }))} · ${esc(tr({ offen: "offen", freigegeben: "freigegeben", verhandeln: "in Verhandlung", abgelehnt: "abgelehnt" }[e.status]))} ${tr("durch {p} ({r})", { p: e.wer, r: tr(ROLLE_TEXT[e.rolle] ?? e.rolle) })}${e.betrag != null ? ` · ${esc(chf2(e.betrag))}` : ""}${e.begruendung ? ` · „${esc(e.begruendung)}“` : ""}</p>` : ""; };
const knoepfe = (id: string, stufe: number, status: EntscheidStatus, frei: string, betrag: number) => {
  if (status !== "offen" && status !== "verhandeln") return "";
  const ok = darf(stufe);
  return `<div class="aw-knoepfe">${ok ? `<label class="aw-betrag">${tr("Anerkannt (CHF)")}<input type="number" step="0.05" min="0" value="${Math.round(betrag * 100) / 100}" data-betrag="${esc(id)}"></label>
      <button class="btn ok sm" data-ent="freigegeben" data-id="${esc(id)}">✓ ${frei}</button><button class="btn sm" data-ent="verhandeln" data-id="${esc(id)}">${tr("Zurück an Verhandlung")}</button><button class="btn bad sm" data-ent="abgelehnt" data-id="${esc(id)}">${tr("Ablehnen")}</button>`
    : `<p class="rechte-hinweis">${tr("Stufe {s}: Entscheid nur durch {wer} oder höher", { s: STUFE[stufe], wer: tr(WER[stufe]!) })}</p>`}</div>`;
};

function tabNachtraege(D: Daten) {
  const S = schwellen();
  const L = D.N.filter(n => zustand.filter === "alle" || n.status === "offen" || n.status === "verhandeln").sort((a, b) => b.eingereicht.localeCompare(a.eingereicht));
  if (!L.length) return `${filterLeiste()}<p class="muted">${tr("Keine offenen Nachträge.")}</p>`;
  return `${filterLeiste()}<div class="aw-liste">${L.map(n => {
    const v = vertragVon(D, n.bkp), p = pruefeNachtrag(n, v, D.N, S), auf = zustand.offen === n.id;
    return `<div class="card aw-item ${auf ? "auf" : ""}"><button class="aw-zeile" data-auf="${esc(n.id)}" aria-expanded="${auf}">
      ${ampel(p.ampel)}<span class="aw-t"><b>${esc(n.nr)} · ${esc(tr(n.titel))}</b><small>${tr("BKP {k}", { k: esc(n.bkp) })} ${esc(v.bezeichnung)} · ${esc(v.unternehmer.name)} · ${tr(n.grund)} · ${tr("eingereicht {d}", { d: datum(n.eingereicht) })}</small></span>
      <span class="aw-z"><b>${chf(n.betrag)}</b><small>${tr("plausibel {e}", { e: chf(p.empfohlen) })}</small></span><span class="aw-s">${STATUS_TAG(n.status)}<small>${tr("Stufe {s}", { s: STUFE[p.stufe] })}</small></span></button>
      ${auf ? `<div class="aw-det">
        <div class="tbl"><table><thead><tr><th>${tr("Pos.")}</th><th>${tr("Leistung")}</th><th class="r">${tr("Menge")}</th><th class="r">${tr("EP Nachtrag")}</th><th class="r">${tr("EP Vertrag")}</th><th class="r">${tr("Betrag")}</th></tr></thead><tbody>
        ${n.positionen.map(x => { const vp = x.vertragNr ? v.positionen.find(y => y.nr === x.vertragNr) : undefined; return `<tr><td>${esc(x.nr)}${vp ? `<br><small class="muted">${esc(vp.nr)}</small>` : ""}</td><td>${esc(tr(x.t))}</td><td class="r nw">${x.menge.toLocaleString(loc())} ${esc(x.u)}</td><td class="r nw ${vp && x.ep > vp.ep * 1.02 ? "aw-hoch" : ""}">${chf2(x.ep)}</td><td class="r nw">${vp ? chf2(vp.ep) : `<span class="muted">${x.preisanalyse ? tr("neu, mit Preisanalyse") : tr("neu")}</span>`}</td><td class="r nw">${chf2(x.menge * x.ep)}</td></tr>`; }).join("")}
        </tbody><tfoot><tr><td colspan="5">${tr("Summe Positionen")} · ${tr("Vertrag")} ${chf(v.summe)} (${tr(v.preisart)})</td><td class="r nw"><b>${chf2(p.gerechnet)}</b></td></tr></tfoot></table></div>
        <div class="grid g2 aw-g"><div><h4>${tr("Prüfung")}</h4>${befunde(p.befunde)}</div>
        <div class="aw-ki"><h4>${tr("KI-Einschätzung")} <span class="tag">${tr("regelbasiert")}</span></h4><p>${esc(einschaetzungNachtrag(n, p))}</p><p class="muted">${tr("Die Entscheidung trifft ein Mensch. Grundlage: Vertrag, LV-Preise, SIA 118.")}</p></div></div>
        ${entscheidZeile(D.z, n.id)}${knoepfe(n.id, p.stufe, n.status, tr("Nachtrag freigeben"), p.empfohlen)}</div>` : ""}</div>`;
  }).join("")}</div>`;
}

function tabRechnungen(D: Daten) {
  const S = schwellen();
  const L = D.R.filter(r => zustand.filter === "alle" || r.status === "offen" || r.status === "verhandeln").sort((a, b) => b.datum.localeCompare(a.datum));
  if (!L.length) return `${filterLeiste()}<p class="muted">${tr("Keine offenen Rechnungen.")}</p>`;
  return `${filterLeiste()}<div class="aw-liste">${L.map(r => {
    const v = vertragVon(D, r.bkp), sg = sicherheitGeleistet(v, D), st = D.stand[r.bkp] ?? 0, p = pruefeRechnung(r, v, D.N, st, S, sg), auf = zustand.offen === r.id;
    const z = (t: string, w: string, b = false) => `<tr><td>${t}</td><td class="r nw">${b ? `<b>${w}</b>` : w}</td></tr>`;
    return `<div class="card aw-item ${auf ? "auf" : ""}"><button class="aw-zeile" data-auf="${esc(r.id)}" aria-expanded="${auf}">
      ${ampel(p.ampel)}<span class="aw-t"><b>${esc(r.nr)} · ${r.art === "Schluss" ? tr("Schlussrechnung") : tr("Abschlagsrechnung")}</b><small>${tr("BKP {k}", { k: esc(r.bkp) })} ${esc(v.bezeichnung)} · ${esc(v.unternehmer.name)} · ${datum(r.datum)}</small></span>
      <span class="aw-z"><b>${chf2(r.gefordert)}</b><small>${tr("geprüft {e}", { e: chf2(p.zahlbar) })}</small></span><span class="aw-s">${STATUS_TAG(r.status)}<small>${tr("Stufe {s}", { s: STUFE[p.stufe] })}</small></span></button>
      ${auf ? `<div class="aw-det"><div class="grid g2 aw-g"><div>
        <h4>${tr("Prüfrechnung")}</h4><div class="tbl"><table><tbody>
        ${z(tr("Vertragssumme"), chf(v.summe))}${z(tr("Anerkannte Nachträge"), chf(p.vertragswert - v.summe))}${z(tr("Vertragswert"), chf(p.vertragswert), true)}
        ${z(tr("Leistung gefordert (kumuliert)"), chf(r.leistungKumuliert))}${z(tr("Leistung laut Bauleitung ({p} %)", { p: Math.round(st * 100) }), chf(p.leistungBestaetigt))}${z(tr("Leistung geprüft"), chf(p.leistungGeprueft), true)}
        ${z(tr("Rückbehalt {s} % (SIA 118)", { s: Math.round(rueckbehaltSatz(v) * 100) }), "− " + chf(p.rueckbehalt))}${z(tr("Bisher bezahlt"), "− " + chf(r.bisherBezahlt))}
        ${z(tr("Netto"), chf2(p.netto))}${z(tr("MWST 8,1 %"), chf2(p.mwst))}${z(tr("Zur Zahlung"), chf2(p.zahlbar), true)}${p.differenz > 1 ? z(tr("Kürzung"), chf2(p.differenz)) : ""}
        </tbody></table></div>
        ${r.art === "Abschlag" ? `<label class="aw-stand">${tr("Leistungsstand laut Bauleitung")} <input type="range" min="0" max="100" step="5" value="${Math.round(st * 100)}" data-stand="${esc(r.bkp)}"> <b>${Math.round(st * 100)} %</b></label>` : ""}</div>
        <div><h4>${tr("Prüfung")}</h4>${befunde(p.befunde)}
        <div class="aw-ki"><h4>${tr("KI-Einschätzung")} <span class="tag">${tr("regelbasiert")}</span></h4><p>${esc(p.ampel === "gruen" ? tr("Rechnung korrekt. Zahlung von {z} freigeben.", { z: chf2(p.zahlbar) }) : tr("Rechnung korrigieren: zahlbar sind {z} statt {g}. Korrektur mit Begründung an den Unternehmer.", { z: chf2(p.zahlbar), g: chf2(r.gefordert) }))}</p></div></div></div>
        ${entscheidZeile(D.z, r.id)}${knoepfe(r.id, p.stufe, r.status, tr("Zahlung freigeben"), p.zahlbar)}</div>` : ""}</div>`;
  }).join("")}</div>`;
}

const TYP_KURZ: Record<NachweisTyp, string> = { eignung: "Eignung", sozial: "AHV, SUVA, Quellensteuer", gav: "GAV, Mindestlohn", haftpflicht: "Haftpflicht", bauwesen: "Bauwesen", erfuellung: "Erfüllungsgarantie", maengel: "Garantie Mängel" };
function tabVersicherungen(D: Daten) {
  // Warnungen: alles Rote und Gelbe, nach Dringlichkeit
  const warn: { v: Vertrag; t: string; a: AmpelA; d: string | null }[] = [];
  const zeilen = D.V.map(v => {
    const NW = D.NW.filter(n => n.unternehmer === v.unternehmer.id);
    const S = anforderungen(v, D.heute).map(a => nachweisStatus(a, NW, D.heute));
    for (const s of S) if (s.ampel !== "gruen") warn.push({ v, t: `${tr(NACHWEIS_TEXT[s.anforderung.typ])}: ${befundText(s.befund)}`, a: s.ampel, d: s.nachweis?.gueltigBis ?? null });
    const gf = v.abnahme ? garantiefristen(v.abnahme, D.heute) : null;
    if (gf && gf.ampel !== "gruen") warn.push({ v, t: gf.phase === "ruegefrist" ? tr("Rügefrist endet {d}: Garantieabnahme planen, Mängel rügen", { d: datum(gf.ruegefristEnde) }) : tr("Verjährung {d}", { d: datum(gf.verjaehrung) }), a: gf.ampel, d: gf.ruegefristEnde });
    const b = bonitaet(v);
    return `<tr><td><b>${esc(v.unternehmer.name)}</b><br><small class="muted">${tr("BKP {k}", { k: esc(v.bkp) })} ${esc(v.bezeichnung)}</small></td>
      ${(["eignung", "sozial", "gav", "haftpflicht", "bauwesen", "erfuellung", "maengel"] as NachweisTyp[]).map(t => { const s = S.find(x => x.anforderung.typ === t); if (!s) return `<td class="muted">–</td>`;
        const n = s.nachweis; return `<td><button class="aw-nw" data-nw="${esc(v.bkp)}|${t}" title="${esc(befundText(s.befund))}">${ampel(s.ampel)}<span>${n ? (n.ueberBauherr ? tr("über Bauherr") : `${n.betrag ? chf(n.betrag) : esc(n.aussteller.split(",")[0])}<small>${tr("bis {d}", { d: datum(n.gueltigBis) })}</small>`) : `<small>${esc(befundText(s.befund))}</small>`}</span></button></td>`; }).join("")}
      <td>${gf ? `${ampel(gf.ampel)} <small>${tr("Rügefrist bis {d}", { d: datum(gf.ruegefristEnde) })}<br>${tr("Verjährung {d}", { d: datum(gf.verjaehrung) })}</small>` : `<small class="muted">${v.unterzeichnet ? tr("ab Abnahme") : tr("Vertrag offen")}</small>`}</td>
      <td>${b ? ampel(b.ampel, b.score != null ? String(b.score) : "") : `<small class="muted">–</small>`}</td></tr>`;
  }).join("");
  warn.sort((a, b) => (a.a === b.a ? (a.d ?? "9").localeCompare(b.d ?? "9") : a.a === "rot" ? -1 : 1));
  return `${warn.length ? `<div class="card aw-warn"><h4>${tr("Handlungsbedarf ({n})", { n: warn.length })}</h4><ul>${warn.slice(0, 12).map(w => `<li>${ampel(w.a)} <b>${esc(w.v.unternehmer.name)}</b> · ${esc(w.t)}</li>`).join("")}</ul>${warn.length > 12 ? `<p class="muted">${tr("und {n} weitere", { n: warn.length - 12 })}</p>` : ""}</div>` : ""}
    <div class="card"><div class="hd"><div><h3>${tr("Nachweise je Nachunternehmer")}</h3><p class="sub">${tr("Vorgaben: Betriebshaftpflicht mind. CHF 5 Mio. je Ereignis, Erfüllungsgarantie 10 % bis zur Abnahme, Sicherheit für die Mängelhaftung nach SIA 118 Art. 181 bis Ende Rügefrist (2 Jahre), Verjährung 5 Jahre ab Abnahme. Gelb: läuft in 60 Tagen ab oder nur zugesagt. Antippen zum Erfassen oder Erneuern.")}</p></div></div>
    <div class="tbl"><table class="aw-nwt"><thead><tr><th>${tr("Nachunternehmer")}</th>${(["eignung", "sozial", "gav", "haftpflicht", "bauwesen", "erfuellung", "maengel"] as NachweisTyp[]).map(t => `<th>${tr(TYP_KURZ[t])}</th>`).join("")}<th>${tr("Gewährleistung")}</th><th>${tr("Bonität")}</th></tr></thead><tbody>${zeilen}</tbody></table></div></div>`;
}

function tabUnterzeichnung(D: Daten) {
  const L = [...D.V].sort((a, b) => Number(!!a.unterzeichnet) - Number(!!b.unterzeichnet));
  return `<p class="sub aw-intro">${tr("Vor der Unterzeichnung von Werkvertrag oder Schlussverhandlungsprotokoll muss der Nachunternehmer belegen, dass er Versicherung, Garantien und Eignung erbringen kann. Fehlt ein Pflichtnachweis oder ist die Bonität kritisch, bleibt die Unterzeichnung gesperrt.")}</p>
  <div class="aw-liste">${L.map(v => {
    const NW = D.NW.filter(n => n.unternehmer === v.unternehmer.id), b = bonitaet(v), r = vertragsreife(v, NW, D.heute, b);
    const zu = D.z.unterz[v.bkp];
    return `<div class="card aw-uz"><div class="aw-uzk">${ampel(v.unterzeichnet ? "gruen" : r.ampel)}<span class="aw-t"><b>${esc(v.unternehmer.name)}</b><small>${tr("BKP {k}", { k: esc(v.bkp) })} ${esc(v.bezeichnung)} · ${chf(v.summe)} · ${tr(v.preisart)}</small></span>
      <span>${v.unterzeichnet ? `<span class="tag okk">${tr("unterzeichnet {d}", { d: datum(v.unterzeichnet) })}</span>` : r.bereit ? `<span class="tag okk">${tr("bereit zur Unterzeichnung")}</span>` : `<span class="tag bad">${tr("Unterzeichnung gesperrt")}</span>`}</span></div>
      <ul class="aw-check">${r.status.map(s => `<li>${ampel(s.ampel)} ${tr(NACHWEIS_TEXT[s.anforderung.typ])}${s.anforderung.min ? ` (${tr("mind. {b}", { b: chf(s.anforderung.min) })})` : ""}: ${esc(befundText(s.befund))}${s.anforderung.vorUnterzeichnung ? "" : ` <small class="muted">${tr("(nicht Voraussetzung für die Unterzeichnung)")}</small>`}</li>`).join("")}
        <li>${b ? ampel(b.ampel) : ampel("gelb")} ${tr("Bonität")}: ${b ? (b.ampel === "rot" ? tr("kritisch") : b.ampel === "gelb" ? (b.ueberLimite ? tr("Auftragswert über der Kreditlimite") : tr("eingeschränkt")) : tr("gut")) + (b.score != null ? ` (${tr("Index {s}", { s: b.score })})` : "") : tr("keine Auskunft, in der Bieterprüfung einholen")}</li></ul>
      ${zu ? `<p class="aw-log">${tr("Als unterzeichnet erfasst durch {p}", { p: esc(zu.wer) })} · ${esc(new Date(zu.zeit).toLocaleString(loc(), { dateStyle: "short", timeStyle: "short" }))}</p>` : ""}
      ${v.unterzeichnet ? "" : `<div class="aw-knoepfe">${r.bereit ? `<button class="btn ok sm" data-unterz="${esc(v.bkp)}">✓ ${tr("Als unterzeichnet erfassen")}</button>` : `<button class="btn sm" disabled title="${esc(r.gruende.map(befundText).join(" · "))}">${tr("Gesperrt")}</button>`}
        <a class="btn sm" href="${esc(anforderungsMail(v, r.status.filter(s => s.ampel !== "gruen").map(s => tr(NACHWEIS_TEXT[s.anforderung.typ]) + ": " + befundText(s.befund))))}">${tr("Nachweise anfordern")}</a></div>`}</div>`;
  }).join("")}</div>`;
}

/** E-Mail-Entwurf im eigenen Mailprogramm (es wird nichts automatisch versendet) */
function anforderungsMail(v: Vertrag, fehlt: string[]) {
  const betreff = tr("Nachweise vor Vertragsunterzeichnung BKP {k}", { k: v.bkp });
  const text = `${tr("Guten Tag")}\n\n${tr("Für die Unterzeichnung des Werkvertrags BKP {k} {n} benötigen wir folgende Nachweise:", { k: v.bkp, n: v.bezeichnung })}\n\n${(fehlt.length ? fehlt : [tr("aktuelle Versicherungsbestätigungen")]).map(x => "- " + x).join("\n")}\n\n${tr("Freundliche Grüsse")}\n${ich().name}`;
  return `mailto:?subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(text)}`;
}

/** Fenster: Nachweis erfassen oder erneuern */
function nachweisFenster(v: Vertrag, typ: NachweisTyp, alt: Nachweis | null): Promise<Nachweis | null> {
  return new Promise(resolve => {
    const box = document.createElement("div");
    box.className = "modal";
    const a = anforderungen(v, new Date()).find(x => x.typ === typ);
    box.innerHTML = `<form class="card form aw-form" role="dialog" aria-modal="true" aria-labelledby="awnt"><h3 id="awnt">${tr(NACHWEIS_TEXT[typ])}</h3>
      <p class="sub">${esc(v.unternehmer.name)} · ${tr("BKP {k}", { k: esc(v.bkp) })}${a ? ` · ${esc(tr(a.grund))}` : ""}</p>
      <label>${typ === "erfuellung" || typ === "maengel" ? tr("Bank oder Versicherung") : tr("Versicherer bzw. ausstellende Stelle")}<input name="aussteller" required maxlength="120" value="${esc(alt?.aussteller ?? "")}"></label>
      <label>${tr("Police- bzw. Urkundennummer")}<input name="nummer" maxlength="60" value="${esc(alt?.nummer ?? "")}"></label>
      ${typ === "eignung" ? "" : `<label>${typ === "haftpflicht" ? tr("Deckungssumme je Ereignis (CHF)") : tr("Betrag (CHF)")}<input name="betrag" type="number" min="0" step="1000" value="${alt?.betrag ?? a?.min ?? ""}"></label>`}
      <label>${tr("Gültig bis")}<input name="bis" type="date" required value="${esc(alt?.gueltigBis ?? a?.bis ?? "")}"></label>
      ${typ === "erfuellung" || typ === "maengel" ? `<label class="nw"><input type="checkbox" name="zugesagt" ${alt?.zugesagt ? "checked" : ""}> ${tr("Nur zugesagt, Urkunde folgt")}</label>` : ""}
      <p class="muted">${tr("Das Dokument selbst bleibt in Ihrer Ablage. Erfasst werden die Angaben für Fristen und Warnungen.")}</p>
      <div class="row-end"><button type="button" class="btn" data-x>${tr("Abbrechen")}</button><button class="btn pri">${tr("Speichern")}</button></div></form>`;
    document.body.appendChild(box);
    const zu = (x: Nachweis | null) => { box.remove(); resolve(x); };
    box.querySelector("form")!.addEventListener("submit", e => {
      e.preventDefault();
      const fd = new FormData(e.target as HTMLFormElement), s = (k: string) => String(fd.get(k) ?? "").trim();
      zu({ id: `${v.unternehmer.id}-${typ}-${Date.now()}`, unternehmer: v.unternehmer.id, typ, aussteller: s("aussteller"), nummer: s("nummer"), betrag: s("betrag") ? Number(s("betrag")) : null, gueltigBis: s("bis") || null, zugesagt: fd.get("zugesagt") === "on" });
    });
    box.querySelector("[data-x]")!.addEventListener("click", () => zu(null));
    box.addEventListener("keydown", e => { if (e.key === "Escape") zu(null); });
    box.querySelector<HTMLInputElement>("input")!.focus();
  });
}

function zeichne(el: HTMLElement) {
  const D = daten(), i = ich();
  const inhalt = { nachtraege: tabNachtraege, rechnungen: tabRechnungen, versicherungen: tabVersicherungen, unterzeichnung: tabUnterzeichnung }[zustand.tab](D);
  el.innerHTML = `${kopf(D)}
    <div class="aw-leiste"><div class="seg aw-tabs" role="tablist">${TABS.map(([k, t]) => `<button role="tab" data-tab="${k}" class="${zustand.tab === k ? "on" : ""}" aria-selected="${zustand.tab === k}">${tr(t)}</button>`).join("")}</div>
    <span class="aw-wer">${esc(i.name)} · ${esc(tr(ROLLE_TEXT[i.rolle] ?? i.rolle))}${g().VICH ? "" : ` <select id="aw-rolle" class="sel" aria-label="${tr("Rolle")}">${Object.keys(DEMO_NAMEN).map(r => `<option value="${r}" ${r === i.rolle ? "selected" : ""}>${tr(ROLLE_TEXT[r]!)}</option>`).join("")}</select>`}</span></div>
    ${i.demo ? `<p class="aw-demo"><span class="tag">${tr("Demo, fiktiv")}</span> ${tr("Nachträge, Rechnungen und Nachweise sind Beispieldaten. Entscheide werden auf diesem Gerät gespeichert.")}</p>` : `<p class="aw-demo"><span class="tag">${tr("Vorschau")}</span> ${tr("Nachträge, Rechnungen und Nachweise sind Beispieldaten, bis die Anbindung an Buchhaltung und Ablage eingerichtet ist.")}</p>`}
    <div class="aw-inhalt">${inhalt}</div>`;
}

async function entscheide(el: HTMLElement, id: string, status: EntscheidStatus) {
  const z = laden(), i = ich();
  const inp = el.querySelector<HTMLInputElement>(`[data-betrag="${CSS.escape(id)}"]`);
  const betrag = inp ? Number(inp.value) : undefined;
  let begruendung = "";
  if (status !== "freigegeben") {
    const b = await frage(status === "abgelehnt" ? tr("Ablehnen") : tr("Zurück an die Verhandlung"), tr("Bitte kurz begründen. Die Begründung geht an den Unternehmer und steht im Protokoll."));
    if (b === null) return;
    begruendung = b;
  }
  z.e[id] = { status, betrag: status === "freigegeben" ? betrag : undefined, wer: i.name, rolle: i.rolle, zeit: new Date().toISOString(), begruendung };
  speichern(z);
  meldung(status === "freigegeben" ? tr("Freigegeben und protokolliert") : status === "abgelehnt" ? tr("Abgelehnt und protokolliert") : tr("Zurück an Verhandlung (protokolliert)"));
  zeichne(el);
}

function ansicht() {
  return {
    title: tr("Projektabwicklung"),
    crumb: tr("Nachträge, Rechnungen, Versicherungen"),
    html: `<div class="aw" id="aw"></div>`,
    mount() {
      const el = document.querySelector<HTMLElement>("#aw")!;
      const q = new URLSearchParams(location.hash.split("?")[1] ?? "");
      const t = q.get("tab") as Tab | null;
      if (t && TABS.some(x => x[0] === t)) zustand.tab = t;
      if (q.get("id")) zustand.offen = q.get("id");
      zeichne(el);
      el.addEventListener("click", async ev => {
        const x = ev.target as HTMLElement;
        const tab = x.closest<HTMLElement>("[data-tab]");
        if (tab) { zustand.tab = tab.dataset.tab as Tab; zustand.offen = null; zeichne(el); return; }
        const f = x.closest<HTMLElement>("[data-filter]");
        if (f) { zustand.filter = f.dataset.filter as "offen" | "alle"; zeichne(el); return; }
        const auf = x.closest<HTMLElement>("[data-auf]");
        if (auf) { zustand.offen = zustand.offen === auf.dataset.auf ? null : auf.dataset.auf!; zeichne(el); return; }
        const ent = x.closest<HTMLElement>("[data-ent]");
        if (ent) { await entscheide(el, ent.dataset.id!, ent.dataset.ent as EntscheidStatus); return; }
        const nw = x.closest<HTMLElement>("[data-nw]");
        if (nw) {
          const [bkp, typ] = nw.dataset.nw!.split("|") as [string, NachweisTyp];
          const D = daten(), v = vertragVon(D, bkp);
          if (typ === "bauwesen" && D.NW.some(n => n.unternehmer === v.unternehmer.id && n.typ === "bauwesen" && n.ueberBauherr)) { meldung(tr("Über die Bauwesenversicherung des Bauherrn gedeckt")); return; }
          const alt = D.NW.filter(n => n.unternehmer === v.unternehmer.id && n.typ === typ).sort((a, b) => (b.gueltigBis ?? "").localeCompare(a.gueltigBis ?? ""))[0] ?? null;
          const neu = await nachweisFenster(v, typ, alt);
          if (!neu) return;
          const z = laden(); z.nw.push(neu); speichern(z);
          meldung(tr("Nachweis gespeichert")); zeichne(el); return;
        }
        const uz = x.closest<HTMLElement>("[data-unterz]");
        if (uz) { const z = laden(); z.unterz[uz.dataset.unterz!] = { wer: ich().name, zeit: new Date().toISOString() }; speichern(z); meldung(tr("Vertrag als unterzeichnet erfasst")); zeichne(el); }
      });
      el.addEventListener("change", ev => {
        const x = ev.target as HTMLInputElement;
        if (x.id === "aw-rolle") { g().VSTORE.set("handy.rolle", x.value); zeichne(el); return; }
        if (x.dataset.stand) { const z = laden(); z.stand[x.dataset.stand] = Number(x.value) / 100; speichern(z); zeichne(el); }
      });
    }
  };
}

const ICON = '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/><circle cx="17.5" cy="17.5" r="0"/>';

/** Baut die Ansicht „Projektabwicklung“ ein (nach views.js, vor app.js) */
export function installiere() {
  const V = g().VVIEWS;
  V.abwicklung = ansicht;
  if (!V.NAV.some((n: string[]) => n[0] === "abwicklung")) {
    const i = V.NAV.findIndex((n: string[]) => n[0] === "port");
    V.NAV.splice(i >= 0 ? i + 1 : V.NAV.length - 1, 0, ["abwicklung", "nav_abwicklung"]);
  }
  const ico = V.ico;
  V.ico = (k: string) => (k === "abwicklung" ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON}</svg>` : ico(k));
  const t = g().I18N.t;
  g().I18N.t = (k: string) => (k === "nav_abwicklung" ? tr("Abwicklung") : t(k));
  // Für Prognose und Bankenreporting: Nachträge und Rechnungen (beim Zugriff berechnet, immer aktuell)
  const sicher = <T>(f: () => T, d: T) => { try { return f(); } catch { return d; } };
  Object.defineProperty(window, "VNACHTRAEGE", { configurable: true, get: () => sicher(() => daten().N.map(n => ({ bkp: n.bkp, nr: n.nr, titel: n.titel, betrag: n.status === "freigegeben" ? (n.anerkannt ?? n.betrag) : n.betrag, status: n.status === "freigegeben" ? "genehmigt" : n.status === "abgelehnt" ? "abgelehnt" : "offen" })), []) });
  Object.defineProperty(window, "VRECHNUNGEN", { configurable: true, get: () => sicher(() => { const D = daten(); return D.R.map(r => ({ bkp: r.bkp, nr: r.nr, betrag: r.bezahlt ?? r.gefordert, datum: r.datum, status: r.status === "freigegeben" ? (D.z.e[r.id] ? "geprueft" : "bezahlt") : "offen" })); }, []) });
}
