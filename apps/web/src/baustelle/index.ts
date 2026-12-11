/**
 * Ansicht „Baustelle“ (#/baustelle): Übersicht mit Baufortschritt, Bautagebuch mit Fotos vom Handy,
 * Mängelmanagement (Abnahme, Fristen, Garantie nach SIA 118) und Vertragsfristen mit Warnungen
 * (Konventionalstrafe, Abnahme, Rüge, Bürgschaft). Mit Server gespeichert und protokolliert, offline als Demo.
 */
import {
  baustellenLage, garantie, kw, offen, plusJahre, plusKalendertage, rugePflicht, WETTER,
  type Baustelle, type FotoRef, type Frist, type FristStufe, type Mangel, type MangelSchwere, type Tagebucheintrag, type Werkvertrag, type Wetter
} from "@voss/core";
import type { Ich } from "../api";
import { esc, fmt } from "../cockpit/kennzahlen";
import { loc, tr, trText } from "../i18n";
import { bestaetige, frage, meldung } from "../ui";
import { zeigeBanner } from "../handy";
import { erstelleQuelle, STATUS_TEXT, verkleinere, vorschlagFrist, type Quelle } from "./quelle";

type Reiter = "uebersicht" | "tagebuch" | "maengel" | "fristen";
const REITER: [Reiter, string][] = [["uebersicht", "Übersicht"], ["tagebuch", "Bautagebuch"], ["maengel", "Mängel"], ["fristen", "Fristen & Verträge"]];
const g = () => window as any;

let quelle: Quelle;
const zustand: { reiter: Reiter; b: Baustelle | null; mFilter: "offen" | "alle" | "ueberfaellig"; mBkp: string; offenerEintrag: string | null } =
  { reiter: "uebersicht", b: null, mFilter: "offen", mBkp: "", offenerEintrag: null };

/* ---------- Formate ---------- */
const datum = (d?: string) => (d ? new Date(d + "T00:00:00Z").toLocaleDateString(loc(), { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" }) : "–");
const tagLang = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString(loc(), { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
const zeit = (z: string) => new Date(z).toLocaleString(loc(), { dateStyle: "short", timeStyle: "short" });
const chf = (v: number) => fmt.chf(v);
const pct = (v: number) => `${fmt.n(v, v % 1 ? 1 : 0)} %`;
const bkpText = (k: string) => tr("BKP {k}", { k });

const WETTER_TEXT: Record<Wetter, string> = { sonnig: "Sonnig", bewoelkt: "Bewölkt", regen: "Regen", schnee: "Schnee", frost: "Frost", sturm: "Sturm" };
const WETTER_ICO: Record<Wetter, string> = {
  sonnig: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  bewoelkt: '<path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18z"/>',
  regen: '<path d="M7 14h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 14z"/><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/>',
  schnee: '<path d="M7 14h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 14z"/><path d="M8 18h.01M12 20h.01M16 18h.01"/>',
  frost: '<path d="M12 2v20M4 6l16 12M20 6L4 18"/>',
  sturm: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/>'
};
const svg = (p: string, k = "") => `<svg class="${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const STUFE_TEXT: Record<FristStufe, string> = { ueberfaellig: "Überfällig", dringend: "Diese Woche", bald: "Demnächst", spaeter: "Später" };
const SCHWERE_TEXT: Record<MangelSchwere, string> = { gering: "Gering", erheblich: "Erheblich", wesentlich: "Wesentlich" };
const QUELLE_TEXT = { abnahme: "Abnahme", begehung: "Begehung", garantie: "Garantiezeit" } as const;
const ART_TEXT: Record<Frist["art"], string> = {
  fertigstellung: "Fertigstellung", konventionalstrafe: "Konventionalstrafe", abnahme: "Abnahme", mangel: "Mangel", ruege: "Mängelrüge",
  garantie: "Garantie", buergschaft: "Bürgschaft", verjaehrung: "Verjährung", termin: "Termin"
};

/** Hinweistext einer Frist mit formatierten Werten (Beträge, Daten) */
function fristHinweis(f: Frist): string {
  const w: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(f.werte)) w[k] = k === "b" ? chf(Number(v)) : ["v", "a", "e"].includes(k) && typeof v === "string" ? datum(v) : k === "t" && f.art === "mangel" ? String(v) : v;
  return tr(f.hinweis, w);
}
const wannText = (f: Frist) => (f.tage < 0 ? tr("seit {n} Tagen", { n: -f.tage }) : f.tage === 0 ? tr("heute") : f.tage === 1 ? tr("morgen") : tr("in {n} Tagen", { n: f.tage }));

/* ---------- Übersicht ---------- */
function kurve(b: Baustelle, verlauf: ReturnType<typeof baustellenLage>["fortschritt"]["verlauf"]): string {
  if (verlauf.length < 2) return `<p class="sub">${tr("Noch keine Werkverträge erfasst.")}</p>`;
  const W = 640, H = 220, L = 34, R = 10, T = 10, B = 26, n = verlauf.length - 1;
  const x = (i: number) => L + (i / n) * (W - L - R), y = (v: number) => T + (1 - v / 100) * (H - T - B);
  const linie = (k: "soll" | "ist") => verlauf.map((p, i) => (p[k] == null ? null : `${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`)).filter(Boolean).join(" ");
  const heute = verlauf.findIndex(p => p.datum >= b.stichtag);
  const schritt = Math.max(1, Math.round(n / 8));
  const ticks = verlauf.map((p, i) => (i % schritt === 0 && i <= n - schritt / 2 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${tr("KW {kw}", { kw: p.kw })}</text>` : "")).join("");
  const ist = verlauf.filter(p => p.ist != null), letzt = ist.at(-1);
  return `<svg class="bs-kurve" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(tr("Baufortschritt Soll und Ist"))}">
    ${[0, 25, 50, 75, 100].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join("")}
    ${heute > 0 ? `<line x1="${x(heute)}" x2="${x(heute)}" y1="${T}" y2="${H - B}" class="heute"/><text x="${x(heute) + 4}" y="${T + 10}" class="heute-t">${tr("Stichtag")}</text>` : ""}
    <polyline points="${linie("soll")}" class="soll"/><polyline points="${linie("ist")}" class="ist"/>
    ${letzt ? `<circle cx="${x(ist.length - 1)}" cy="${y(letzt.ist)}" r="4" class="ist-p"/>` : ""}
    <g class="ax">${ticks}</g></svg>
    <div class="legend"><span><i class="l-soll"></i>${tr("Soll (Terminprogramm)")}</span><span><i class="l-ist"></i>${tr("Ist (Bautagebuch)")}</span><span class="sub">${tr("in % der Werksumme")}</span></div>`;
}

function uebersicht(b: Baustelle): string {
  const L = baustellenLage(b), F = L.fortschritt, M = L.maengel;
  const kachel = (lb: string, v: string, d: string, k = "") => `<div class="card kpi ${k}"><div class="lb">${lb}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;
  const ampel = (a: string) => `<span class="bs-ampel ${a}" title="${esc(tr(a === "rot" ? "Verzug" : a === "gelb" ? "Beobachten" : "Im Plan"))}"></span>`;
  const warn = L.warnungen.slice(0, 6);
  return `<div class="grid g4 bs-kpis">
    ${kachel(tr("Baufortschritt"), pct(F.ist), tr("Soll {s} · {a}", { s: pct(F.soll), a: `<b class="${F.abweichung < 0 ? "dn" : "up"}">${F.abweichung > 0 ? "+" : ""}${fmt.n(F.abweichung, 1)} ${tr("Pkt.")}</b>` }))}
    ${kachel(tr("Leistung erbracht"), fmt.chfk(F.wertErbracht), tr("von {t} Werksumme", { t: fmt.chfk(F.werkpreisTotal) }))}
    ${kachel(tr("Offene Mängel"), String(M.offen), M.ueberfaellig ? `<b class="dn">${tr("{n} überfällig", { n: M.ueberfaellig })}</b> · ${tr("{n} wesentlich", { n: M.wesentlich })}` : tr("{n} wesentlich", { n: M.wesentlich }), M.ueberfaellig ? "warnk" : "")}
    ${kachel(tr("Fristen diese Woche"), String(L.warnungen.length), L.konventionalstrafen ? tr("Konventionalstrafen im Risiko: {b}", { b: `<b class="dn">${fmt.chfk(L.konventionalstrafen)}</b>` }) : tr("keine Konventionalstrafe im Risiko"), L.warnungen.some(f => f.stufe === "ueberfaellig") ? "warnk" : "")}
  </div>
  <div class="grid g21">
    <div class="card"><div class="hd"><div><h3>${tr("Baufortschritt Soll und Ist")}</h3><p class="sub">${tr("Stand {d} · KW {kw} · letzter Tagebucheintrag {l}", { d: datum(b.stichtag), kw: kw(b.stichtag), l: datum(F.letzterEintrag) })}</p></div></div>${kurve(b, F.verlauf)}
      ${F.behinderungsTage ? `<p class="sub bs-beh">${svg('<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>')} ${tr("{n} Tage mit Behinderung im Bautagebuch: Grundlage für Fristerstreckungen (SIA 118 Art. 96).", { n: F.behinderungsTage })}</p>` : ""}</div>
    <div class="card"><div class="hd"><div><h3>${tr("Handlungsbedarf")}</h3><p class="sub">${tr("Überfällig oder in den nächsten 7 Tagen")}</p></div></div>
      ${warn.length ? `<ul class="bs-warn">${warn.map(f => `<li class="${f.stufe}"><span class="dot"></span><div><b>${f.bkp ? bkpText(f.bkp) + " · " : ""}${esc(tr(f.titel))}</b><small>${esc(f.unternehmer ?? "")}${f.unternehmer ? " · " : ""}${datum(f.datum)} (${wannText(f)})${f.betrag ? ` · ${chf(f.betrag)}` : ""}</small></div></li>`).join("")}</ul>
        ${L.warnungen.length > warn.length ? `<p class="sub">${tr("und {n} weitere", { n: L.warnungen.length - warn.length })}</p>` : ""}<button class="btn sm" data-bs-reiter="fristen">${tr("Alle Fristen")}</button>`
        : `<p class="sub">${tr("Keine dringenden Fristen.")}</p>`}
    </div>
  </div>
  <div class="card"><div class="hd"><div><h3>${tr("Gewerke")}</h3><p class="sub">${tr("Leistungsstand je Werkvertrag, Strich = Soll laut Terminprogramm")}</p></div></div>
    <div class="tbl"><table class="bs-tab"><thead><tr><th>${tr("BKP")}</th><th>${tr("Unternehmer")}</th><th class="r">${tr("Werkpreis")}</th><th>${tr("Leistungsstand")}</th><th>${tr("Vertragstermin")}</th><th>${tr("Prognose")}</th><th>${tr("Status")}</th></tr></thead>
    <tbody>${F.pakete.map(p => `<tr><td><b>${esc(p.bkp)}</b> ${esc(p.bezeichnung)}</td><td>${esc(p.unternehmer)}</td><td class="r num">${fmt.chfk(p.werkpreis)}</td>
      <td><div class="bs-bar" title="${esc(tr("Ist {i} · Soll {s}", { i: pct(p.ist), s: pct(p.soll) }))}"><i style="width:${p.ist}%" class="${p.ampel}"></i><u style="left:${p.soll}%"></u></div><small class="num">${pct(p.ist)} / ${pct(p.soll)}</small></td>
      <td class="num">${datum(p.ende)}</td><td class="num">${p.verzugTage ? `<b class="dn">${tr("+{n} Tage", { n: p.verzugTage })}</b>` : p.status === "geplant" ? tr("ab {d}", { d: datum(p.beginn) }) : tr("im Plan")}</td>
      <td>${ampel(p.ampel)} ${tr({ geplant: "Geplant", laufend: "In Arbeit", fertig: "Fertig, Abnahme offen", abgenommen: "Abgenommen" }[p.status])}</td></tr>`).join("")}</tbody></table></div>
  </div>
  ${L.garantien.length ? `<div class="card"><div class="hd"><div><h3>${tr("Garantien")}</h3><p class="sub">${tr("Ab Abnahme: 2 Jahre Rügefrist (SIA 118 Art. 172), 5 Jahre Verjährung (Art. 180)")}</p></div></div>
    <div class="tbl"><table class="bs-tab"><thead><tr><th>${tr("BKP")}</th><th>${tr("Unternehmer")}</th><th>${tr("Abnahme")}</th><th>${tr("Garantie bis")}</th><th>${tr("Verjährung")}</th><th class="r">${tr("Bürgschaft")}</th><th>${tr("Offene Mängel")}</th></tr></thead>
    <tbody>${L.garantien.map(x => `<tr><td><b>${esc(x.bkp)}</b></td><td>${esc(x.unternehmer)}</td><td class="num">${datum(x.abnahmeAm)}</td><td class="num">${datum(x.ruegefristBis)}</td><td class="num">${datum(x.verjaehrungBis)}</td><td class="r num">${x.buergschaftBetrag ? chf(x.buergschaftBetrag) : "–"}</td><td>${x.offeneMaengel ? `<a href="#/baustelle?tab=maengel&bkp=${encodeURIComponent(x.bkp)}" class="tag warn">${x.offeneMaengel}</a>` : `<span class="tag okk">0</span>`}</td></tr>`).join("")}</tbody></table></div></div>` : ""}`;
}

/* ---------- Bautagebuch ---------- */
const fotoHtml = (f: FotoRef) => `<button class="bs-foto" data-foto="${esc(quelle.fotoUrl(f))}" data-titel="${esc(f.titel)}"><img src="${esc(quelle.fotoUrl(f))}" alt="${esc(f.titel)}" loading="lazy"><span>${esc(f.titel)}</span></button>`;

function eintragHtml(e: Tagebucheintrag, b: Baustelle): string {
  const leute = e.personal.reduce((a, p) => a + p.anzahl, 0);
  const auf = zustand.offenerEintrag === e.id;
  return `<article class="bs-eintrag ${e.behinderung ? "beh" : ""} ${auf ? "auf" : ""}" data-eintrag="${esc(e.id)}">
    <button class="bs-ekopf" data-e-auf aria-expanded="${auf}"><span class="bs-wetter" title="${esc(tr(WETTER_TEXT[e.wetter]))}">${svg(WETTER_ICO[e.wetter])}</span>
      <span><b>${esc(tagLang(e.datum))}</b><small>${tr(WETTER_TEXT[e.wetter])} ${e.tmin}° / ${e.tmax}° · ${tr("{n} Personen", { n: leute })}${e.fotos.length ? ` · ${tr("{n} Fotos", { n: e.fotos.length })}` : ""}${e.fortschritt.length ? ` · ${tr("Leistungsstand gemeldet")}` : ""}</small></span>
      ${e.behinderung ? `<span class="tag warn">${tr("Behinderung")}</span>` : ""}</button>
    <p class="bs-arb">${esc(e.arbeiten)}</p>
    ${e.besonderes ? `<p class="bs-bes"><b>${tr("Besonderes")}:</b> ${esc(e.besonderes)}</p>` : ""}
    ${e.behinderung ? `<p class="bs-bes warn"><b>${tr("Behinderung")}:</b> ${esc(e.behinderung)}</p>` : ""}
    ${e.fotos.length ? `<div class="bs-fotos">${e.fotos.map(fotoHtml).join("")}</div>` : ""}
    <div class="bs-edet">
      ${e.personal.length ? `<h4>${tr("Personal auf der Baustelle")}</h4><ul class="bs-pers">${e.personal.map(p => `<li><span>${esc(p.firma)}${p.bkp ? ` <small>${bkpText(p.bkp)}</small>` : ""}</span><b class="num">${p.anzahl}</b></li>`).join("")}</ul>` : ""}
      ${e.fortschritt.length ? `<h4>${tr("Gemeldeter Leistungsstand")}</h4><div class="bs-chips">${e.fortschritt.map(f => `<span class="chip">${esc(f.bkp)} ${esc(b.vertraege.find(v => v.bkp === f.bkp)?.bezeichnung ?? "")}: <b>${pct(f.prozent)}</b></span>`).join("")}</div>` : ""}
      ${e.nachtraege.length ? `<h4>${tr("Nachträge")}</h4><ul class="bs-verlauf">${e.nachtraege.map(n => `<li>${esc(n.text)}<small>${esc(n.verfasser)} · ${zeit(n.zeit)}</small></li>`).join("")}</ul>` : ""}
      <p class="sub">${tr("Erfasst von {v} am {z}. Einträge sind unveränderbar; Ergänzungen als Nachtrag.", { v: esc(e.verfasser), z: zeit(e.erstellt_am) })}</p>
      ${quelle.erfassen ? `<button class="btn sm" data-nachtrag="${esc(e.id)}">${tr("Nachtrag erfassen")}</button>` : ""}
    </div></article>`;
}

function tagebuch(b: Baustelle): string {
  const liste = [...b.tagebuch].sort((x, y) => y.datum.localeCompare(x.datum));
  const heuteDa = b.tagebuch.some(e => e.datum === b.stichtag);
  return `<div class="bs-spalte">
    <div class="bs-kopf"><div><h2>${tr("Bautagebuch")}</h2><p class="sub">${tr("Ein Eintrag je Tag mit Wetter, Personal, Arbeiten, Fotos und Leistungsstand. Der Leistungsstand speist den Baufortschritt.")}</p></div>
    ${quelle.erfassen ? `<button class="btn pri" data-neu-eintrag>${svg('<path d="M12 5v14M5 12h14"/>')}${heuteDa ? tr("Eintrag für anderen Tag") : tr("Eintrag für heute")}</button>` : ""}</div>
    <div class="bs-liste">${liste.map(e => eintragHtml(e, b)).join("") || `<p class="hb-leer">${tr("Noch keine Einträge.")}</p>`}</div></div>`;
}

function eintragFormular(b: Baustelle): Promise<boolean> {
  const aktiv = b.vertraege.filter(v => v.beginn <= b.stichtag && !v.abnahmeAm);
  const letzt = (bkp: string) => { for (const e of [...b.tagebuch].sort((x, y) => y.datum.localeCompare(x.datum))) { const f = e.fortschritt.find(x => x.bkp === bkp); if (f) return f.prozent; } return 0; };
  const frei = [...Array(14).keys()].map(i => plusKalendertage(b.stichtag, -i)).find(d => !b.tagebuch.some(e => e.datum === d)) ?? b.stichtag;
  const fotos: { blob: Blob; url: string; titel: string; bkp: string }[] = [];
  return new Promise(resolve => {
    const box = document.createElement("div");
    box.className = "modal bs-modal";
    box.innerHTML = `<form class="card" role="dialog" aria-modal="true" aria-labelledby="bs-et"><h3 id="bs-et">${tr("Tagebucheintrag")}</h3>
      <div class="bs-f2"><label>${tr("Datum")}<input type="date" name="datum" value="${frei}" max="${b.stichtag}" required></label>
      <label>${tr("Temperatur (min / max °C)")}<span class="bs-temp"><input type="number" name="tmin" value="12" min="-40" max="50" required><input type="number" name="tmax" value="20" min="-40" max="50" required></span></label></div>
      <fieldset class="bs-wahl"><legend>${tr("Wetter")}</legend>${WETTER.map((w, i) => `<label><input type="radio" name="wetter" value="${w}" ${i === 0 ? "checked" : ""}>${svg(WETTER_ICO[w])}<span>${tr(WETTER_TEXT[w])}</span></label>`).join("")}</fieldset>
      <label>${tr("Ausgeführte Arbeiten")}<textarea name="arbeiten" rows="3" maxlength="5000" required placeholder="${esc(tr("z. B. Fenster 2. OG versetzt, Steigzone 3 betoniert"))}"></textarea></label>
      <fieldset><legend>${tr("Fotos")}</legend><div class="bs-fotowahl" id="bs-fw"></div>
        <label class="btn sm bs-kamera">${svg('<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>')}${tr("Foto aufnehmen oder wählen")}<input type="file" accept="image/*" capture="environment" multiple hidden id="bs-datei"></label></fieldset>
      ${aktiv.length ? `<fieldset><legend>${tr("Personal und Leistungsstand je Gewerk")}</legend><div class="bs-gew">${aktiv.map(v => `<div class="bs-gz"><span><b>${esc(v.bkp)}</b> ${esc(v.bezeichnung)}<small>${esc(v.unternehmer)}</small></span>
        <label class="bs-anz">${tr("Personen")}<input type="number" name="p-${esc(v.bkp)}" min="0" max="999" value="0"></label>
        <label class="bs-pz">${tr("Stand %")}<input type="number" name="f-${esc(v.bkp)}" min="0" max="100" step="1" value="${letzt(v.bkp)}" data-alt="${letzt(v.bkp)}"></label></div>`).join("")}</div></fieldset>` : ""}
      <label>${tr("Besondere Vorkommnisse, Anordnungen, Lieferungen")}<textarea name="besonderes" rows="2" maxlength="5000"></textarea></label>
      <label>${tr("Behinderung oder Unterbruch (leer = keine)")}<textarea name="behinderung" rows="2" maxlength="2000" placeholder="${esc(tr("z. B. Sturm, Lieferverzug, fehlende Pläne"))}"></textarea></label>
      <p class="sub">${tr("Nach dem Speichern ist der Eintrag unveränderbar (Beweissicherung). Ergänzungen als Nachtrag.")}</p>
      <div class="row-end"><button type="button" class="btn" data-x>${tr("Abbrechen")}</button><button class="btn pri">${tr("Eintrag speichern")}</button></div></form>`;
    document.body.appendChild(box);
    const form = box.querySelector("form")!, fw = box.querySelector<HTMLElement>("#bs-fw")!;
    const zeichneFotos = () => { fw.innerHTML = fotos.map((f, i) => `<div class="bs-fv"><img src="${f.url}" alt=""><input value="${esc(f.titel)}" data-ft="${i}" maxlength="200" aria-label="${esc(tr("Bildtitel"))}"><button type="button" class="btn ghost sm" data-fweg="${i}" aria-label="${esc(tr("Foto entfernen"))}">×</button></div>`).join(""); };
    const zu = (v: boolean) => { fotos.forEach(f => URL.revokeObjectURL(f.url)); box.remove(); resolve(v); };
    box.querySelector<HTMLInputElement>("#bs-datei")!.addEventListener("change", async ev => {
      const el = ev.target as HTMLInputElement;
      for (const d of [...(el.files ?? [])].slice(0, 10)) {
        try { const blob = await verkleinere(d); fotos.push({ blob, url: URL.createObjectURL(blob), titel: d.name.replace(/\.[^.]+$/, "").slice(0, 80), bkp: "" }); }
        catch (e) { meldung((e as Error).message, "fehler"); }
      }
      el.value = ""; zeichneFotos();
    });
    fw.addEventListener("input", ev => { const t = ev.target as HTMLInputElement; if (t.dataset.ft) fotos[+t.dataset.ft]!.titel = t.value; });
    fw.addEventListener("click", ev => { const t = (ev.target as HTMLElement).closest<HTMLElement>("[data-fweg]"); if (t) { URL.revokeObjectURL(fotos[+t.dataset.fweg!]!.url); fotos.splice(+t.dataset.fweg!, 1); zeichneFotos(); } });
    box.querySelector("[data-x]")!.addEventListener("click", () => zu(false));
    box.addEventListener("keydown", e => { if (e.key === "Escape") zu(false); });
    form.addEventListener("submit", async ev => {
      ev.preventDefault();
      const fd = new FormData(form), knopf = form.querySelector<HTMLButtonElement>("button.pri")!;
      knopf.disabled = true;
      try {
        const refs: FotoRef[] = [];
        for (const f of fotos) refs.push(await quelle.fotoHochladen(f.blob, f.titel.trim() || tr("Foto"), f.bkp || undefined));
        await quelle.eintrag({
          datum: String(fd.get("datum")), wetter: String(fd.get("wetter")) as Wetter, tmin: Number(fd.get("tmin")), tmax: Number(fd.get("tmax")),
          arbeiten: String(fd.get("arbeiten")).trim(), besonderes: String(fd.get("besonderes")).trim(), behinderung: String(fd.get("behinderung")).trim(),
          personal: aktiv.map(v => ({ firma: v.unternehmer, bkp: v.bkp, anzahl: Number(fd.get(`p-${v.bkp}`)) || 0 })).filter(p => p.anzahl > 0),
          fortschritt: aktiv.map(v => ({ bkp: v.bkp, prozent: Number(fd.get(`f-${v.bkp}`)), alt: letzt(v.bkp) })).filter(x => x.prozent !== x.alt).map(({ bkp, prozent }) => ({ bkp, prozent })),
          fotos: refs
        });
        meldung(tr("Tagebucheintrag gespeichert"));
        zu(true);
      } catch (e) { meldung(trText((e as Error).message), "fehler"); knopf.disabled = false; }
    });
    form.querySelector<HTMLTextAreaElement>("textarea")!.focus();
  });
}

/* ---------- Mängel ---------- */
function mangelHtml(m: Mangel, b: Baustelle): string {
  const v = b.vertraege.find(x => x.bkp === m.bkp), gar = v && garantie(v, b.maengel, b.stichtag);
  const ue = offen(m) && m.frist < b.stichtag, rest = Math.round((Date.parse(m.frist) - Date.parse(b.stichtag)) / 864e5);
  const ruege = rugePflicht(m, v);
  return `<article class="bs-mangel ${m.status} ${ue ? "ue" : ""}" data-mangel="${esc(m.id)}">
    <div class="bs-mkopf"><span class="tag ${m.schwere === "wesentlich" ? "bad" : m.schwere === "erheblich" ? "warn" : ""}">${tr(SCHWERE_TEXT[m.schwere])}</span><span class="tag ${m.status === "erledigt" ? "okk" : m.status === "behoben" ? "acc" : m.status === "bestritten" ? "warn" : ""}">${tr(STATUS_TEXT[m.status])}</span>
      <span class="sp"></span><span class="bs-mfrist ${ue ? "dn" : rest <= 3 && offen(m) ? "warn" : ""}">${offen(m) ? (ue ? tr("Frist {d} überschritten", { d: datum(m.frist) }) : tr("Frist {d}", { d: datum(m.frist) })) : m.erledigt_am ? tr("Erledigt am {d}", { d: datum(m.erledigt_am) }) : tr("Behoben am {d}", { d: datum(m.behoben_am) })}</span></div>
    <b class="bs-mtitel">${tr("Nr. {n}", { n: m.nr })} · ${esc(m.titel)}</b>
    <small class="sub">${bkpText(m.bkp)}${v ? ` · ${esc(v.unternehmer)}` : ""}${m.ort ? ` · ${esc(m.ort)}` : ""} · ${tr(QUELLE_TEXT[m.quelle])} ${datum(m.entdeckt_am)}</small>
    ${m.beschreibung ? `<p>${esc(m.beschreibung)}</p>` : ""}
    ${m.fotos.length ? `<div class="bs-fotos">${m.fotos.map(fotoHtml).join("")}</div>` : ""}
    <p class="bs-mgar">${gar ? `${svg('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>')} ${tr("Garantie bis {d} (Abnahme {a})", { d: datum(gar.ruegefristBis), a: datum(gar.abnahmeAm) })}${gar.buergschaftBetrag ? ` · ${tr("Bürgschaft {b}", { b: chf(gar.buergschaftBetrag) })}` : ""}` : tr("Vor der Abnahme: Behebung im Rahmen des Werkvertrags")}
      ${m.geruegt_am ? ` · ${tr("gerügt am {d}", { d: datum(m.geruegt_am) })}` : ruege ? ` · <b class="dn">${tr("Rüge bis {d} (60 Tage, OR 367)", { d: datum(plusKalendertage(m.entdeckt_am, 60)) })}</b>` : ""}</p>
    ${m.verlauf.length ? `<details><summary>${tr("Verlauf ({n})", { n: m.verlauf.length })}</summary><ul class="bs-verlauf">${m.verlauf.map(n => `<li>${esc(n.text)}<small>${esc(n.verfasser)} · ${zeit(n.zeit)}</small></li>`).join("")}</ul></details>` : ""}
    ${quelle.erfassen && m.status !== "erledigt" ? `<div class="bs-maktion">
      ${m.status === "offen" || m.status === "bestritten" ? `<button class="btn sm" data-m="behoben">${tr("Behoben melden")}</button>` : ""}
      ${m.status === "behoben" && quelle.verwalten ? `<button class="btn sm ok" data-m="erledigt">${tr("Geprüft, erledigt")}</button><button class="btn sm" data-m="offen">${tr("Nicht behoben")}</button>` : ""}
      ${offen(m) ? `<button class="btn sm" data-m="frist">${tr("Frist verlängern")}</button>` : ""}
      ${ruege ? `<button class="btn sm" data-m="ruege">${tr("Rüge verschickt")}</button>` : ""}
      ${m.status === "offen" ? `<button class="btn sm ghost" data-m="bestritten">${tr("Bestritten")}</button>` : ""}</div>` : ""}
  </article>`;
}

function maengel(b: Baustelle): string {
  const L = baustellenLage(b).maengel;
  const liste = b.maengel.filter(m => (!zustand.mBkp || m.bkp === zustand.mBkp) && (zustand.mFilter === "alle" || (zustand.mFilter === "offen" ? offen(m) || m.status === "behoben" : offen(m) && m.frist < b.stichtag)))
    .sort((x, y) => Number(offen(y)) - Number(offen(x)) || x.frist.localeCompare(y.frist) || y.nr - x.nr);
  return `<div class="bs-spalte">
    <div class="bs-kopf"><div><h2>${tr("Mängel")}</h2><p class="sub">${tr("{o} offen, davon {u} überfällig · {b} behoben gemeldet · {e} erledigt", { o: L.offen, u: L.ueberfaellig, b: L.behoben, e: L.erledigt })}</p></div>
      ${quelle.erfassen ? `<button class="btn pri" data-neu-mangel>${svg('<path d="M12 5v14M5 12h14"/>')}${tr("Mangel erfassen")}</button>` : ""}</div>
    <div class="bs-filter"><div class="seg">${(["offen", "ueberfaellig", "alle"] as const).map(f => `<button data-mf="${f}" class="${zustand.mFilter === f ? "on" : ""}">${tr({ offen: "Offen", ueberfaellig: "Überfällig", alle: "Alle" }[f])}</button>`).join("")}</div>
      <select id="bs-mbkp" aria-label="${esc(tr("Gewerk"))}"><option value="">${tr("Alle Gewerke")}</option>${L.jeUnternehmer.map(u => `<option value="${esc(u.bkp)}" ${zustand.mBkp === u.bkp ? "selected" : ""}>${esc(u.bkp)} · ${esc(u.unternehmer)} (${u.offen})</option>`).join("")}</select></div>
    <div class="bs-liste">${liste.map(m => mangelHtml(m, b)).join("") || `<p class="hb-leer">${tr("Keine Mängel in dieser Auswahl.")}</p>`}</div>
    <div class="card"><h3>${tr("Mängel je Unternehmer")}</h3><div class="tbl"><table class="bs-tab"><thead><tr><th>${tr("BKP")}</th><th>${tr("Unternehmer")}</th><th class="r">${tr("Offen")}</th><th class="r">${tr("Überfällig")}</th><th class="r">${tr("Total")}</th></tr></thead>
      <tbody>${L.jeUnternehmer.map(u => `<tr><td>${esc(u.bkp)}</td><td>${esc(u.unternehmer)}</td><td class="r num">${u.offen}</td><td class="r num ${u.ueberfaellig ? "dn" : ""}">${u.ueberfaellig}</td><td class="r num">${u.total}</td></tr>`).join("")}</tbody></table></div>
      <p class="sub">${tr("Fliesst in die Bieter-Performance ein (Mängel je Abnahme).")}</p></div></div>`;
}

function mangelFormular(b: Baustelle): Promise<boolean> {
  let foto: { blob: Blob; url: string } | null = null;
  return new Promise(resolve => {
    const box = document.createElement("div");
    box.className = "modal bs-modal";
    box.innerHTML = `<form class="card" role="dialog" aria-modal="true" aria-labelledby="bs-mt"><h3 id="bs-mt">${tr("Mangel erfassen")}</h3>
      <label>${tr("Gewerk")}<select name="bkp" required>${b.vertraege.map(v => `<option value="${esc(v.bkp)}">${esc(v.bkp)} ${esc(v.bezeichnung)} · ${esc(v.unternehmer)}</option>`).join("")}</select></label>
      <label>${tr("Kurzbeschrieb")}<input name="titel" required minlength="2" maxlength="200" placeholder="${esc(tr("z. B. Silikonfuge fehlt"))}"></label>
      <label>${tr("Ort")}<input name="ort" maxlength="200" placeholder="${esc(tr("z. B. 2. OG, Whg 2.04, Bad"))}"></label>
      <label>${tr("Beschreibung")}<textarea name="beschreibung" rows="2" maxlength="3000"></textarea></label>
      <div class="bs-f2"><label>${tr("Erfasst bei")}<select name="quelle"><option value="begehung">${tr("Begehung")}</option><option value="abnahme">${tr("Abnahme")}</option><option value="garantie">${tr("Garantiezeit")}</option></select></label>
      <label>${tr("Schwere")}<select name="schwere"><option value="gering">${tr("Gering")}</option><option value="erheblich" selected>${tr("Erheblich")}</option><option value="wesentlich">${tr("Wesentlich")}</option></select></label></div>
      <div class="bs-f2"><label>${tr("Entdeckt am")}<input type="date" name="entdeckt_am" value="${b.stichtag}" max="${b.stichtag}" required></label>
      <label>${tr("Frist zur Behebung")}<input type="date" name="frist" value="${vorschlagFrist(b.stichtag)}" required></label></div>
      <label class="chk"><input type="checkbox" name="geruegt" checked> ${tr("Unternehmer heute informiert (Mängelrüge)")}</label>
      <div class="bs-fotowahl" id="bs-mf"></div>
      <label class="btn sm bs-kamera">${svg('<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>')}${tr("Foto aufnehmen oder wählen")}<input type="file" accept="image/*" capture="environment" hidden id="bs-mdatei"></label>
      <p class="sub">${tr("Wesentliche Mängel berechtigen, die Abnahme zurückzustellen (SIA 118 Art. 161). Nach der Abnahme entdeckte Mängel innert 60 Tagen rügen (OR Art. 367 Abs. 1bis).")}</p>
      <div class="row-end"><button type="button" class="btn" data-x>${tr("Abbrechen")}</button><button class="btn pri">${tr("Mangel speichern")}</button></div></form>`;
    document.body.appendChild(box);
    const form = box.querySelector("form")!;
    const zu = (v: boolean) => { if (foto) URL.revokeObjectURL(foto.url); box.remove(); resolve(v); };
    if (zustand.mBkp) form.querySelector<HTMLSelectElement>("select[name=bkp]")!.value = zustand.mBkp;
    box.querySelector<HTMLInputElement>("#bs-mdatei")!.addEventListener("change", async ev => {
      const d = (ev.target as HTMLInputElement).files?.[0]; if (!d) return;
      try { const blob = await verkleinere(d); if (foto) URL.revokeObjectURL(foto.url); foto = { blob, url: URL.createObjectURL(blob) }; box.querySelector("#bs-mf")!.innerHTML = `<div class="bs-fv"><img src="${foto.url}" alt=""></div>`; }
      catch (e) { meldung((e as Error).message, "fehler"); }
    });
    box.querySelector("[data-x]")!.addEventListener("click", () => zu(false));
    box.addEventListener("keydown", e => { if (e.key === "Escape") zu(false); });
    form.addEventListener("submit", async ev => {
      ev.preventDefault();
      const fd = new FormData(form), knopf = form.querySelector<HTMLButtonElement>("button.pri")!, s = (k: string) => String(fd.get(k) ?? "").trim();
      if (s("frist") < s("entdeckt_am")) { meldung(tr("Frist liegt vor der Entdeckung"), "fehler"); return; }
      knopf.disabled = true;
      try {
        const fotos = foto ? [await quelle.fotoHochladen(foto.blob, s("titel"), s("bkp"))] : [];
        const nr = await quelle.mangel({ bkp: s("bkp"), titel: s("titel"), ort: s("ort"), beschreibung: s("beschreibung"), quelle: s("quelle") as Mangel["quelle"], schwere: s("schwere") as MangelSchwere, entdeckt_am: s("entdeckt_am"), frist: s("frist"), fotos, ...(fd.get("geruegt") ? { geruegt_am: b.stichtag } : {}) });
        meldung(tr("Mangel Nr. {n} erfasst", { n: nr }));
        zu(true);
      } catch (e) { meldung(trText((e as Error).message), "fehler"); knopf.disabled = false; }
    });
    form.querySelector<HTMLInputElement>("input[name=titel]")!.focus();
  });
}

/* ---------- Fristen & Verträge ---------- */
function fristenAnsicht(b: Baustelle): string {
  const F = baustellenLage(b).fristen;
  const gruppe = (s: FristStufe) => { const L = F.filter(f => f.stufe === s); return L.length ? `<h3 class="bs-gruppe ${s}">${tr(STUFE_TEXT[s])} <span>${L.length}</span></h3><ul class="bs-fristen">${L.map(f => `<li class="${f.stufe}">
      <div class="bs-fd"><b class="num">${datum(f.datum)}</b><small>${wannText(f)}</small></div>
      <div class="bs-fi"><span class="tag">${tr(ART_TEXT[f.art])}</span> <b>${f.bkp ? bkpText(f.bkp) + " · " : ""}${esc(trText(tr(f.titel)))}</b>${f.unternehmer ? ` <small>${esc(f.unternehmer)}</small>` : ""}
        ${f.hinweis ? `<p>${esc(f.art === "termin" ? f.hinweis : fristHinweis(f))}</p>` : ""}${f.grundlage ? `<small class="bs-grund">${esc(f.grundlage)}</small>` : ""}</div>
      ${f.betrag ? `<div class="bs-fb num">${chf(f.betrag)}</div>` : "<div></div>"}
      ${f.art === "termin" && f.ref && quelle.erfassen ? `<button class="btn sm" data-termin-ok="${esc(f.ref)}">${tr("Erledigt")}</button>` : f.art === "abnahme" && quelle.verwalten ? `<button class="btn sm" data-abnahme="${esc(f.bkp!)}">${tr("Abnahme erfassen")}</button>` : f.ref && (f.art === "mangel" || f.art === "ruege") ? `<button class="btn sm ghost" data-zu-mangel="${esc(f.bkp ?? "")}">${tr("Zum Mangel")}</button>` : "<span></span>"}</li>`).join("")}</ul>` : ""; };
  const vt = (v: Werkvertrag) => {
    const gar = garantie(v, b.maengel, b.stichtag);
    return `<tr><td><b>${esc(v.bkp)}</b> ${esc(v.bezeichnung)}</td><td>${esc(v.unternehmer)}</td><td class="r num">${chf(v.werkpreis)}</td><td class="num">${datum(v.beginn)} – ${datum(v.ende)}</td>
      <td class="num">${v.strafeProTag ? `${chf(v.strafeProTag)}/${tr("Tag")}${v.strafeMaxProzent ? `, max. ${fmt.n(v.strafeMaxProzent)} %` : ""}` : "–"}</td>
      <td class="num">${v.abnahmeAm ? `<span class="tag okk">${datum(v.abnahmeAm)}</span>` : v.vollendungAm ? `${tr("Vollendet {d}", { d: datum(v.vollendungAm) })}` : "–"}</td>
      <td class="num">${gar ? datum(gar.ruegefristBis) : "–"}</td>
      <td>${quelle.verwalten ? `<div class="bs-va">${!v.abnahmeAm && !v.vollendungAm ? `<button class="btn sm ghost" data-vollendung="${esc(v.bkp)}">${tr("Vollendung")}</button>` : ""}${!v.abnahmeAm ? `<button class="btn sm ghost" data-abnahme="${esc(v.bkp)}">${tr("Abnahme")}</button>` : ""}<button class="btn sm ghost" data-vertrag="${esc(v.bkp)}">${tr("Bearbeiten")}</button></div>` : ""}</td></tr>`;
  };
  return `<div class="bs-spalte breit">
    <div class="bs-kopf"><div><h2>${tr("Fristen & Verträge")}</h2><p class="sub">${tr("Aus Werkverträgen, Abnahmen, Mängeln und Terminen berechnet. Geschäftsleitung und Einkaufsleitung erhalten überfällige und in 7 Tagen fällige Fristen per Push und E-Mail.")}</p></div>
      <div class="bs-knoepfe">${quelle.erfassen ? `<button class="btn" data-neu-termin>${tr("Termin erfassen")}</button>` : ""}${quelle.verwalten ? `<button class="btn" data-erinnern>${tr("Erinnerung jetzt senden")}</button>` : ""}</div></div>
    <div class="card">${(["ueberfaellig", "dringend", "bald", "spaeter"] as FristStufe[]).map(gruppe).join("") || `<p class="sub">${tr("Keine Fristen.")}</p>`}</div>
    <div class="card"><div class="hd"><div><h3>${tr("Werkverträge")}</h3><p class="sub">${tr("Vertragstermine, Konventionalstrafe (SIA 118 Art. 98), Abnahme und Garantie")}</p></div>${quelle.verwalten ? `<button class="btn sm" data-vertrag="">${tr("Werkvertrag erfassen")}</button>` : ""}</div>
      <div class="tbl"><table class="bs-tab"><thead><tr><th>${tr("BKP")}</th><th>${tr("Unternehmer")}</th><th class="r">${tr("Werkpreis")}</th><th>${tr("Ausführung")}</th><th>${tr("Konventionalstrafe")}</th><th>${tr("Abnahme")}</th><th>${tr("Garantie bis")}</th><th></th></tr></thead><tbody>${b.vertraege.map(vt).join("")}</tbody></table></div>
      <p class="sub">${tr("Hilfe für die Fristenkontrolle, keine Rechtsberatung. Massgebend sind Werkvertrag und SIA 118 in der vereinbarten Fassung.")}</p></div></div>`;
}

/** Kleines Formular mit Feldern; liefert die Werte oder null */
function formular(titel: string, hinweis: string, felder: { n: string; l: string; typ?: string; wert?: string | number; pflicht?: boolean; optionen?: [string, string][]; max?: string }[], knopf: string): Promise<Record<string, string> | null> {
  return new Promise(resolve => {
    const box = document.createElement("div");
    box.className = "modal bs-modal";
    box.innerHTML = `<form class="card" role="dialog" aria-modal="true" aria-labelledby="bs-ft"><h3 id="bs-ft">${esc(titel)}</h3>${hinweis ? `<p class="sub">${esc(hinweis)}</p>` : ""}
      ${felder.map(f => f.typ === "checkbox" ? `<label class="chk"><input type="checkbox" name="${f.n}" ${f.wert ? "checked" : ""}> ${esc(f.l)}</label>`
        : f.optionen ? `<label>${esc(f.l)}<select name="${f.n}">${f.optionen.map(([v, t]) => `<option value="${esc(v)}" ${String(f.wert) === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`
        : `<label>${esc(f.l)}<input name="${f.n}" type="${f.typ ?? "text"}" value="${esc(f.wert ?? "")}" ${f.pflicht ? "required" : ""} ${f.max ? `max="${f.max}"` : ""} ${f.typ === "number" ? 'step="any" min="0"' : 'maxlength="300"'}></label>`).join("")}
      <div class="row-end"><button type="button" class="btn" data-x>${tr("Abbrechen")}</button><button class="btn pri">${esc(knopf)}</button></div></form>`;
    document.body.appendChild(box);
    const form = box.querySelector("form")!;
    const zu = (v: Record<string, string> | null) => { box.remove(); resolve(v); };
    form.addEventListener("submit", e => { e.preventDefault(); const fd = new FormData(form); zu(Object.fromEntries(felder.map(f => [f.n, f.typ === "checkbox" ? (fd.get(f.n) ? "1" : "") : String(fd.get(f.n) ?? "").trim()]))); });
    box.querySelector("[data-x]")!.addEventListener("click", () => zu(null));
    box.addEventListener("keydown", e => { if (e.key === "Escape") zu(null); });
    form.querySelector<HTMLInputElement>("input,select")?.focus();
  });
}

function fotoGross(url: string, titel: string) {
  const box = document.createElement("div");
  box.className = "modal bs-bild";
  box.innerHTML = `<figure role="dialog" aria-modal="true" aria-label="${esc(titel)}"><img src="${esc(url)}" alt="${esc(titel)}"><figcaption>${esc(titel)}</figcaption><button class="btn" data-x>${tr("Schliessen")}</button></figure>`;
  document.body.appendChild(box);
  const zu = () => box.remove();
  box.addEventListener("click", e => { if (e.target === box || (e.target as HTMLElement).closest("[data-x]")) zu(); });
  box.addEventListener("keydown", e => { if (e.key === "Escape") zu(); });
  box.querySelector<HTMLButtonElement>("[data-x]")!.focus();
}

/* ---------- Ansicht ---------- */
async function zeichne(el: HTMLElement) {
  const b = zustand.b!;
  const inhalt = zustand.reiter === "tagebuch" ? tagebuch(b) : zustand.reiter === "maengel" ? maengel(b) : zustand.reiter === "fristen" ? fristenAnsicht(b) : uebersicht(b);
  const L = baustellenLage(b);
  el.innerHTML = `<div class="bs-oben"><div class="seg bs-reiter" role="tablist">${REITER.map(([k, t]) => `<button role="tab" aria-selected="${zustand.reiter === k}" data-bs-reiter="${k}" class="${zustand.reiter === k ? "on" : ""}">${tr(t)}${k === "maengel" && L.maengel.ueberfaellig ? ` <span class="bs-zahl">${L.maengel.ueberfaellig}</span>` : k === "fristen" && L.warnungen.length ? ` <span class="bs-zahl">${L.warnungen.length}</span>` : ""}</button>`).join("")}</div>
    <span class="sub">${tr("Stand {d}", { d: datum(b.stichtag) })}${quelle.demo ? ` · ${tr("Demo, Änderungen nur in diesem Fenster")}` : ""}</span></div>${inhalt}`;
}

async function neuLaden(el: HTMLElement) { zustand.b = await quelle.laden(); await zeichne(el); }

async function aktion(el: HTMLElement, t: HTMLElement): Promise<boolean> {
  const b = zustand.b!;
  const r = t.closest<HTMLElement>("[data-bs-reiter]");
  if (r) { zustand.reiter = r.dataset.bsReiter as Reiter; history.replaceState(null, "", `#/baustelle?tab=${zustand.reiter}`); await zeichne(el); return true; }
  const f = t.closest<HTMLElement>("[data-foto]");
  if (f) { fotoGross(f.dataset.foto!, f.dataset.titel ?? ""); return true; }
  const mf = t.closest<HTMLElement>("[data-mf]");
  if (mf) { zustand.mFilter = mf.dataset.mf as typeof zustand.mFilter; await zeichne(el); return true; }
  const auf = t.closest<HTMLElement>("[data-e-auf]");
  if (auf) { const e = auf.closest<HTMLElement>("[data-eintrag]")!; zustand.offenerEintrag = zustand.offenerEintrag === e.dataset.eintrag ? null : e.dataset.eintrag!; e.classList.toggle("auf", zustand.offenerEintrag === e.dataset.eintrag); auf.setAttribute("aria-expanded", String(zustand.offenerEintrag === e.dataset.eintrag)); return true; }
  const zm = t.closest<HTMLElement>("[data-zu-mangel]");
  if (zm) { zustand.reiter = "maengel"; zustand.mBkp = zm.dataset.zuMangel!; zustand.mFilter = "offen"; await zeichne(el); return true; }
  if (t.closest("[data-neu-eintrag]")) { if (await eintragFormular(b)) await neuLaden(el); return true; }
  if (t.closest("[data-neu-mangel]")) { if (await mangelFormular(b)) await neuLaden(el); return true; }
  const n = t.closest<HTMLElement>("[data-nachtrag]");
  if (n) { const x = await frage(tr("Nachtrag erfassen"), tr("Der Nachtrag wird mit Name und Zeit angehängt. Der ursprüngliche Eintrag bleibt unverändert.")); if (x) { await quelle.nachtrag(n.dataset.nachtrag!, x); meldung(tr("Nachtrag gespeichert")); await neuLaden(el); } return true; }
  const ma = t.closest<HTMLElement>("[data-m]");
  if (ma) {
    const id = ma.closest<HTMLElement>("[data-mangel]")!.dataset.mangel!, m = b.maengel.find(x => x.id === id)!, art = ma.dataset.m!;
    if (art === "frist") {
      const w = await formular(tr("Frist verlängern"), tr("Nachfrist setzen (SIA 118 Art. 169). Der Unternehmer sollte die neue Frist schriftlich erhalten."), [{ n: "frist", l: tr("Neue Frist"), typ: "date", wert: plusKalendertage(m.frist < b.stichtag ? b.stichtag : m.frist, 10), pflicht: true }, { n: "notiz", l: tr("Begründung") }], tr("Speichern"));
      if (!w) return true;
      await quelle.mangelAendern(id, { frist: w.frist, notiz: w.notiz });
    } else if (art === "ruege") {
      await quelle.mangelAendern(id, { geruegt_am: b.stichtag, notiz: tr("Mängelrüge schriftlich verschickt") });
    } else {
      const notiz = art === "bestritten" ? await frage(tr("Mangel bestritten"), tr("Was sagt der Unternehmer? Die Frist läuft weiter, bis der Fall geklärt ist.")) : art === "offen" ? await frage(tr("Nicht behoben"), tr("Was fehlt noch? Der Mangel ist wieder offen.")) : "";
      if (notiz === null) return true;
      await quelle.mangelAendern(id, { status: art as Mangel["status"], notiz: notiz || undefined });
    }
    meldung(tr("Mangel Nr. {n} aktualisiert", { n: m.nr }));
    await neuLaden(el); return true;
  }
  if (t.closest("[data-neu-termin]")) {
    const w = await formular(tr("Termin erfassen"), "", [
      { n: "titel", l: tr("Titel"), pflicht: true }, { n: "datum", l: tr("Datum"), typ: "date", wert: plusKalendertage(b.stichtag, 7), pflicht: true },
      { n: "art", l: tr("Art"), wert: "termin", optionen: [["termin", tr("Termin")], ["frist", tr("Frist")], ["abnahme", tr("Abnahme")], ["sitzung", tr("Sitzung")]] },
      { n: "bkp", l: tr("Gewerk (optional)"), wert: "", optionen: [["", "–"], ...b.vertraege.map(v => [v.bkp, `${v.bkp} ${v.bezeichnung}`] as [string, string])] }, { n: "notiz", l: tr("Notiz") }], tr("Speichern"));
    if (!w) return true;
    await quelle.termin({ titel: w.titel!, datum: w.datum!, art: w.art as never, bkp: w.bkp || undefined, notiz: w.notiz ?? "" });
    meldung(tr("Termin gespeichert")); await neuLaden(el); return true;
  }
  const to = t.closest<HTMLElement>("[data-termin-ok]");
  if (to) { await quelle.terminErledigt(to.dataset.terminOk!, true); await neuLaden(el); return true; }
  const vo = t.closest<HTMLElement>("[data-vollendung]");
  if (vo) {
    const w = await formular(tr("Vollendung angezeigt"), tr("Der Unternehmer meldet das Werk als vollendet (SIA 118 Art. 158). Danach innert eines Monats gemeinsam prüfen."), [{ n: "datum", l: tr("Datum der Anzeige"), typ: "date", wert: b.stichtag, max: b.stichtag, pflicht: true }], tr("Speichern"));
    if (!w) return true;
    await quelle.vollendung(vo.dataset.vollendung!, w.datum!); meldung(tr("Vollendung erfasst")); await neuLaden(el); return true;
  }
  const ab = t.closest<HTMLElement>("[data-abnahme]");
  if (ab) {
    const v = b.vertraege.find(x => x.bkp === ab.dataset.abnahme)!, spaet = !!v.strafeProTag && (v.vollendungAm ?? b.stichtag) > v.ende;
    const w = await formular(tr("Abnahme erfassen: BKP {k}", { k: v.bkp }), tr("Mit der Abnahme beginnt die Garantiefrist von 2 Jahren. Mängel aus der Abnahme anschliessend unter „Mängel“ erfassen."), [
      { n: "datum", l: tr("Datum der Abnahme"), typ: "date", wert: b.stichtag, max: b.stichtag, pflicht: true }, { n: "notiz", l: tr("Protokollnotiz") },
      { n: "vorbehalt", l: tr("Konventionalstrafe vorbehalten (sonst entfällt sie, OR Art. 160 Abs. 2)"), typ: "checkbox", wert: spaet ? 1 : 0 }], tr("Abnahme speichern"));
    if (!w) return true;
    if (!(await bestaetige(tr("Abnahme bestätigen"), tr("BKP {k} · {u}: Abnahme am {d}. Die Garantiefrist läuft bis {g}.", { k: v.bkp, u: v.unternehmer, d: datum(w.datum), g: datum(plusJahre(w.datum!, 2)) }), tr("Abnahme speichern")))) return true;
    await quelle.abnahme(v.bkp, w.datum!, w.notiz ?? "", !!w.vorbehalt);
    meldung(tr("Abnahme gespeichert. Garantiefrist läuft.")); await neuLaden(el); return true;
  }
  const vt = t.closest<HTMLElement>("[data-vertrag]");
  if (vt) {
    const v = b.vertraege.find(x => x.bkp === vt.dataset.vertrag), P: any[] = g().VD?.P ?? [];
    const w = await formular(v ? tr("Werkvertrag BKP {k}", { k: v.bkp }) : tr("Werkvertrag erfassen"), "", [
      ...(v ? [] : [{ n: "bkp", l: tr("BKP"), pflicht: true, optionen: P.filter(p => !b.vertraege.some(x => x.bkp === p.k)).map(p => [p.k, `${p.k} ${p.n}`] as [string, string]) }]),
      { n: "unternehmer", l: tr("Unternehmer"), wert: v?.unternehmer ?? "", pflicht: true }, { n: "werkpreis", l: tr("Werkpreis (CHF)"), typ: "number", wert: v?.werkpreis ?? "", pflicht: true },
      { n: "beginn", l: tr("Beginn"), typ: "date", wert: v?.beginn ?? b.stichtag, pflicht: true }, { n: "ende", l: tr("Vertragstermin (Fertigstellung)"), typ: "date", wert: v?.ende ?? plusKalendertage(b.stichtag, 60), pflicht: true },
      { n: "strafe", l: tr("Konventionalstrafe CHF je Tag (leer = keine)"), typ: "number", wert: v?.strafeProTag ?? "" }, { n: "strafeMax", l: tr("Obergrenze in % des Werkpreises"), typ: "number", wert: v?.strafeMaxProzent ?? 10 },
      { n: "buergschaft", l: tr("Solidarbürgschaft CHF (leer = keine)"), typ: "number", wert: v?.buergschaftBetrag ?? "" }, { n: "buergschaftBis", l: tr("Bürgschaft gültig bis (leer = 2 Jahre ab Abnahme)"), typ: "date", wert: v?.buergschaftBis ?? "" }], tr("Speichern"));
    if (!w) return true;
    const bkp = v?.bkp ?? w.bkp!, p = P.find(x => x.k === bkp), zahl = (s?: string) => (s ? Number(s) : null);
    if (w.ende! < w.beginn!) { meldung(tr("Vertragstermin liegt vor dem Beginn"), "fehler"); return true; }
    await quelle.vertrag(bkp, { bezeichnung: v?.bezeichnung ?? p?.n ?? bkp, unternehmer: w.unternehmer!, werkpreis: Number(w.werkpreis), beginn: w.beginn!, ende: w.ende!,
      strafeProTag: zahl(w.strafe) ?? undefined, strafeMaxProzent: zahl(w.strafeMax) ?? undefined, buergschaftBetrag: zahl(w.buergschaft) ?? undefined, buergschaftBis: w.buergschaftBis || undefined });
    meldung(tr("Werkvertrag gespeichert")); await neuLaden(el); return true;
  }
  if (t.closest("[data-erinnern]")) {
    if (quelle.demo) {
      const w = baustellenLage(b).warnungen;
      zeigeBanner(tr("{n} Fristen diese Woche · {p}", { n: w.length, p: g().VD?.projekt?.kurz ?? "" }) + ` (${tr("Demo")})`, w[0] ? `${w[0].bkp ? bkpText(w[0].bkp) + " · " : ""}${tr(w[0].titel)}` : tr("Keine dringenden Fristen."), "#/baustelle?tab=fristen");
      return true;
    }
    const r = await quelle.erinnern();
    meldung(r.fristen ? tr("{f} Fristen gemeldet: {p} Push, {m} E-Mails", { f: r.fristen, p: r.push, m: r.mails }) : tr("Heute schon gemeldet, keine neuen Fristen."));
    return true;
  }
  return false;
}

function ansicht() {
  return {
    title: tr("Baustelle"),
    crumb: `${tr("Bautagebuch, Mängel und Fristen")}${quelle.demo ? ` · ${tr("Demo")}` : ""}`,
    html: `<div class="bs" id="bs"><p class="hb-leer">${tr("Baustelle wird geladen …")}</p></div>`,
    mount() {
      const el = document.querySelector<HTMLElement>("#bs")!;
      const q = new URLSearchParams(location.hash.split("?")[1] ?? "");
      if (REITER.some(([k]) => k === q.get("tab"))) zustand.reiter = q.get("tab") as Reiter;
      if (q.get("bkp")) { zustand.mBkp = q.get("bkp")!; zustand.mFilter = "alle"; }
      const klick = async (ev: Event) => {
        try { if (await aktion(el, ev.target as HTMLElement)) ev.preventDefault(); }
        catch (e) { meldung(trText((e as Error).message), "fehler"); }
      };
      const wechsel = async (ev: Event) => { const t = ev.target as HTMLSelectElement; if (t.id === "bs-mbkp") { zustand.mBkp = t.value; await zeichne(el); } };
      el.addEventListener("click", klick);
      el.addEventListener("change", wechsel);
      neuLaden(el).catch(e => { el.innerHTML = `<div class="card"><h3>${tr("Baustelle konnte nicht geladen werden")}</h3><p class="sub">${esc(trText((e as Error).message))}</p></div>`; });
      return () => { el.removeEventListener("click", klick); el.removeEventListener("change", wechsel); document.querySelectorAll(".bs-modal, .bs-bild").forEach(m => m.remove()); };
    }
  };
}

const ICON = '<path d="M3 21h18"/><path d="M5 21V10l7-5 7 5v11"/><path d="M9 21v-6h6v6"/><path d="M2 10.5l10-7 10 7"/>';

/** Baut die Ansicht „Baustelle“ ein (nach views.js, vor app.js) */
export function installiere(ich?: Ich, projektId?: string) {
  const V = g().VVIEWS;
  quelle = erstelleQuelle(ich, projektId);
  V.baustelle = ansicht;
  if (!V.NAV.some((n: string[]) => n[0] === "baustelle")) V.NAV.splice(V.NAV.findIndex((n: string[]) => n[0] === "sep"), 0, ["baustelle", "nav_baustelle"]);
  const ico = V.ico;
  V.ico = (k: string) => (k === "baustelle" ? svg(ICON) : ico(k));
  const t = g().I18N.t;
  g().I18N.t = (k: string) => (k === "nav_baustelle" ? tr("Baustelle") : t(k));
  // Für Berichte (Banken, Investoren) und andere Ansichten: fertig gerechnete Lage
  g().VBAUSTELLE = { lage: async () => baustellenLage(await quelle.laden()), daten: () => quelle.laden() };
}
