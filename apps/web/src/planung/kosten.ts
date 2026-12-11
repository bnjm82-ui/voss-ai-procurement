/**
 * Reiter „Kostenschätzung eBKP-H“: Kosten nach Elementgruppen direkt aus dem IFC-Modell.
 * Mengen aus dem Modell, Kennwerte und Zuschläge anpassbar, Bandbreite nach Phase (SIA 102),
 * Stände speichern und vergleichen, Export als CSV. Die IFC-Datei bleibt im Browser.
 */
import {
  EBKP_GRUPPE, EBKP_HAUPT, PHASEN, schaetzeKosten, schaetzungCsv, vergleicheSchaetzungen, ZUSCHLAEGE_STANDARD, ZUSCHLAG_TEXT,
  type EbkpBauteil, type EbkpHaupt, type Phase, type SchaetzParameter, type Schaetzung, type Zuschlaege
} from "@voss/core";
import { dez, loc, tr, trText } from "../i18n";
import { esc, meldung } from "../ui";
import { quelle, type PlanDaten } from "./quelle";

const g = () => window as any;
const chf = (v: number) => g().VE.chf(v) as string;
const zahl = (n: number, d = 0) => n.toLocaleString(loc(), { maximumFractionDigits: d, minimumFractionDigits: d });
const PARAM = "planung.parameter";

let bauteile: EbkpBauteil[] | null = null;
let modellName = "";
let vergleich: { name: string; s: Schaetzung } | null = null;
let laedt = "";

const parameter = (): SchaetzParameter => g().VSTORE.get(PARAM, { phase: "schaetzung" });
const setzeParameter = (p: SchaetzParameter) => g().VSTORE.set(PARAM, p);
const aktuell = (): Schaetzung | null => (bauteile ? schaetzeKosten(bauteile, parameter()) : null);
const budgetProjekt = () => ((g().VD?.P ?? []) as { b: number }[]).reduce((s, p) => s + p.b, 0);

async function viewer() { return import("../ifc/viewer"); }

async function lade(fn: () => Promise<{ L: EbkpBauteil[]; name: string }>, neu: () => void, text: string) {
  laedt = text; neu();
  try { const r = await fn(); bauteile = r.L; modellName = r.name; meldung(tr("{n} Bauteile aus dem Modell gelesen", { n: r.L.length })); }
  catch (e) { meldung(tr("Die Datei konnte nicht gelesen werden: {f}", { f: (e as Error).message }), "fehler"); }
  finally { laedt = ""; neu(); }
}

function modellKarte(): string {
  const offen = (g().VIFC_OFFEN as boolean | undefined) ?? false;
  return `<div class="card pl-modell"><div class="hd"><div><h3>${tr("Modell")}</h3><p class="sub">${bauteile
    ? tr("{m}: {n} Bauteile", { m: esc(modellName), n: bauteile.length })
    : tr("Kostenschätzung nach eBKP-H (SN 506 511) direkt aus dem BIM-Modell. IFC-Datei wählen oder das fiktive Beispielmodell laden. Die Datei bleibt auf Ihrem Gerät.")}</p></div></div>
    <div class="pl-modell-knoepfe">
      <label class="btn ${bauteile ? "" : "pri"}">${tr("IFC-Datei öffnen")}<input type="file" accept=".ifc" hidden id="plifc"></label>
      <button class="btn" id="plbeispiel">${tr("Beispielmodell laden")}</button>
      ${offen ? `<button class="btn" id="plviewer">${tr("Modell aus dem Gebäudemodell übernehmen")}</button>` : ""}
      ${laedt ? `<span class="muted">${esc(laedt)}</span>` : ""}
    </div></div>`;
}

function einstellungen(s: Schaetzung): string {
  const p = parameter();
  return `<div class="pl-einst">
    <label class="pl-feld"><span>${tr("Phase")}</span><select class="sel" id="plphase">${(Object.keys(PHASEN) as Phase[]).map(k => `<option value="${k}" ${k === s.phase ? "selected" : ""}>${tr(PHASEN[k].text)} · ±${PHASEN[k].genauigkeit} %</option>`).join("")}</select></label>
    <label class="pl-feld"><span>${tr("Geschossfläche GF (m²)")}</span><input type="number" id="plgf" min="0" step="1" value="${p.gf ?? ""}" placeholder="${zahl(s.gf)} ${tr("aus Modell")}"></label>
    <button class="btn sm" id="plstandard">${tr("Kennwerte zurücksetzen")}</button>
  </div>`;
}

function tabelle(s: Schaetzung): string {
  const H = [...new Set(s.positionen.map(p => p.code[0] as EbkpHaupt))];
  const zeilen = H.map(h => {
    const P = s.positionen.filter(p => p.code[0] === h);
    return `<tr class="pl-haupt"><td><b>${h}</b></td><td colspan="5"><b>${tr(EBKP_HAUPT[h])}</b></td><td class="r nw"><b>${chf(s.haupt[h] ?? 0)}</b></td></tr>` +
      P.map(p => `<tr><td class="muted">${esc(p.code)}</td><td>${tr(EBKP_GRUPPE[p.code] ?? p.code)}<div class="muted" style="font-size:12px">${tr(p.text)}${p.quelle === "klassifikation" ? ` · <span class="tag acc">${tr("Klassifikation im Modell")}</span>` : ""}${p.ohneMenge ? ` · <span class="tag warn" data-tip="${esc(tr("Im Modell fehlt die Menge in dieser Einheit; diese Bauteile sind nicht bewertet."))}">${tr("{n} ohne Menge", { n: p.ohneMenge })}</span>` : ""}</div></td>
        <td class="r nw">${zahl(p.menge, p.einheit === "Stk" ? 0 : 1)}</td><td class="nw">${p.einheit === "Stk" ? tr("Stk") : p.einheit}</td>
        <td class="r"><input class="pl-kw" type="number" min="0" step="5" data-kw="${esc(p.id)}" value="${p.kennwert}" aria-label="${esc(tr("Kennwert CHF je Einheit"))}"></td>
        <td class="r muted">${p.bauteile || ""}</td><td class="r nw">${chf(p.betrag)}</td></tr>`).join("");
  }).join("");
  return `<div class="tbl"><table class="pl-ebkp"><thead><tr><th>eBKP-H</th><th>${tr("Elementgruppe")}</th><th class="r">${tr("Menge")}</th><th>${tr("Einh.")}</th><th class="r">${tr("Kennwert CHF")}</th><th class="r">${tr("Bauteile")}</th><th class="r">${tr("Betrag")}</th></tr></thead>
    <tbody>${zeilen}<tr class="pl-summe"><td>C–J</td><td colspan="5">${tr("Bauwerkskosten")}</td><td class="r">${chf(s.bauwerk)}</td></tr>
    ${s.zuschlaege.map(z => `<tr><td class="muted">${z.code}</td><td>${tr(EBKP_HAUPT[z.code as EbkpHaupt])}<div class="muted" style="font-size:12px">${tr(ZUSCHLAG_TEXT[z.code])}</div></td><td class="r" colspan="2"></td><td class="r"><input class="pl-kw" type="number" min="0" max="100" step="0.1" data-zu="${z.code}" value="${z.prozent}" aria-label="${esc(tr("Prozent"))}"> %</td><td></td><td class="r nw">${chf(z.betrag)}</td></tr>`).join("")}
    <tr class="pl-summe"><td></td><td colspan="5">${tr("Total inkl. MWST")}</td><td class="r">${chf(s.total)}</td></tr></tbody></table></div>`;
}

function hinweise(s: Schaetzung): string {
  const L: string[] = [];
  const ohne = s.positionen.reduce((a, p) => a + p.ohneMenge, 0);
  if (ohne) L.push(tr("{n} Bauteile ohne Menge im Modell: Mengen (Qto) im Export der BIM-Software einschalten.", { n: ohne }));
  if (s.nichtZugeordnet.length) L.push(tr("Nicht geschätzt (keine eBKP-H-Zuordnung): {l}", { l: s.nichtZugeordnet.map(x => `${esc(x.typ.replace(/^IFC/i, "Ifc"))} (${x.anzahl})`).join(", ") }));
  if (!s.gf) L.push(tr("Keine Geschossfläche: Technik (D) ist nicht geschätzt. GF oben eintragen."));
  L.push(tr("Kennwerte sind fiktive Richtwerte für die Demo. Für echte Projekte eigene Kennwerte aus abgerechneten Objekten einsetzen."));
  return `<ul class="pl-hinweise">${L.map(x => `<li>${x}</li>`).join("")}</ul>`;
}

function vergleichHtml(s: Schaetzung): string {
  if (!vergleich) return "";
  const v = vergleicheSchaetzungen(vergleich.s, s);
  return `<div class="card"><div class="hd"><div><h3>${tr("Vergleich mit „{n}“", { n: esc(vergleich.name) })}</h3><p class="sub">${tr("Differenz je Elementgruppe, aktueller Stand minus gespeicherter Stand.")}</p></div><button class="btn sm" id="plvergl0">${tr("Schliessen")}</button></div>
    <div class="tbl"><table><thead><tr><th>eBKP-H</th><th>${tr("Elementgruppe")}</th><th class="r">${tr("Gespeichert")}</th><th class="r">${tr("Aktuell")}</th><th class="r">${tr("Differenz")}</th></tr></thead><tbody>
    ${v.gruppen.map(x => `<tr><td>${x.code}</td><td>${tr(EBKP_GRUPPE[x.code] ?? x.code)}</td><td class="r">${chf(x.alt)}</td><td class="r">${chf(x.neu)}</td><td class="r ${x.delta > 0 ? "pl-mehr" : "pl-minder"}">${x.delta > 0 ? "+" : "−"}${chf(Math.abs(x.delta))}</td></tr>`).join("") || `<tr><td colspan="5" class="muted">${tr("Keine Unterschiede je Elementgruppe")}</td></tr>`}
    <tr class="pl-summe"><td colspan="4">${tr("Total inkl. MWST")}</td><td class="r">${v.total >= 0 ? "+" : "−"}${chf(Math.abs(v.total))}</td></tr></tbody></table></div></div>`;
}

function staende(d: PlanDaten): string {
  if (!d.schaetzungen.length) return `<p class="muted">${tr("Noch kein Stand gespeichert.")}</p>`;
  return `<div class="tbl"><table><thead><tr><th>${tr("Stand")}</th><th>${tr("Phase")}</th><th>${tr("Modell")}</th><th class="r">${tr("Total")}</th><th></th></tr></thead><tbody>
    ${d.schaetzungen.map(k => `<tr><td><b>${esc(k.bezeichnung)}</b><div class="muted" style="font-size:12px">${new Date(k.erstellt_am).toLocaleString(loc(), { dateStyle: "short", timeStyle: "short" })}${k.benutzer ? " · " + esc(k.benutzer) : ""}</div></td><td>${tr(PHASEN[k.phase].text)}</td><td class="muted">${esc(k.modell)}</td><td class="r nw">${chf(k.total)}</td><td class="r">${bauteile ? `<button class="btn sm" data-plvergl="${k.id}" data-name="${esc(k.bezeichnung)}">${tr("Vergleichen")}</button>` : ""}</td></tr>`).join("")}
    </tbody></table></div>`;
}

export function kostenHtml(d: PlanDaten): string {
  const s = aktuell();
  if (!s) return `${modellKarte()}<div class="card"><h3>${tr("Gespeicherte Stände")}</h3>${staende(d)}</div>`;
  const bud = budgetProjekt();
  const kpi = (lb: string, v: string, sub: string, tip = "") => `<div class="card kpi" ${tip ? `data-tip="${esc(tip)}"` : ""}><div class="lb">${lb}</div><div class="v">${v}</div><div class="d">${sub}</div></div>`;
  return `${modellKarte()}
  <div class="grid g4">
    ${kpi(tr("Erstellungskosten inkl. MWST"), chf(s.total), tr("Bandbreite {v} bis {b}", { v: g().VE.chfk(s.von), b: g().VE.chfk(s.bis) }), tr("Genauigkeit ±{g} % nach Phase", { g: s.genauigkeit }))}
    ${kpi(tr("Bauwerkskosten C–J"), chf(s.bauwerk), tr("ohne Zuschläge und MWST"))}
    ${kpi(tr("Kennwert"), s.kennwertGf ? `${zahl(s.kennwertGf)} CHF/m²` : "–", s.gf ? tr("Bauwerkskosten je m² GF ({gf} m²)", { gf: zahl(s.gf) }) : tr("ohne Geschossfläche"))}
    ${kpi(tr("Budget Beschaffungspakete"), bud ? chf(bud) : "–", tr("Summe BKP-Budgets im Projekt (Umfang kann abweichen)"), tr("Das Referenzprojekt ist eine Umnutzung; das Beispielmodell ein kleiner Neubau. Der Vergleich zeigt nur die Grössenordnung."))}
  </div>
  <div class="grid g21">
    <div class="card"><div class="hd"><div><h3>${tr("Kostenschätzung nach eBKP-H")}</h3><p class="sub">${tr("Menge aus dem Modell × Kennwert. Kennwerte und Zuschläge lassen sich direkt in der Tabelle anpassen.")}</p></div>
      <div class="pl-knoepfe"><button class="btn sm" id="plcsv">${tr("CSV exportieren")}</button>${quelle().darfErfassen() ? `<button class="btn sm pri" id="plspeichern">${tr("Stand speichern")}</button>` : ""}</div></div>
      ${einstellungen(s)}${tabelle(s)}${hinweise(s)}</div>
    <div class="card"><div class="hd"><div><h3>${tr("Verteilung")}</h3><p class="sub">${tr("Anteil der Hauptgruppen an den Erstellungskosten")}</p></div></div>
      ${(Object.keys(s.haupt) as EbkpHaupt[]).filter(h => h !== "Z").map(h => `<div class="pl-bar"><span><b>${h}</b> ${tr(EBKP_HAUPT[h])}</span><div class="btrack"><i style="width:${((s.haupt[h] ?? 0) / Math.max(1, s.netto)) * 100}%;background:var(--acc)"></i></div><b class="nw">${(((s.haupt[h] ?? 0) / Math.max(1, s.netto)) * 100).toFixed(1).replace(".", dez())} %</b></div>`).join("")}
      <h3 style="margin-top:18px">${tr("Gespeicherte Stände")}</h3>${staende(d)}
    </div>
  </div>
  ${vergleichHtml(s)}`;
}

export function bindeKosten(host: HTMLElement, neu: () => void, neuLaden: () => void) {
  const p = parameter;
  host.querySelector<HTMLInputElement>("#plifc")?.addEventListener("change", e => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    if (f.size > 300 * 1024 * 1024) { meldung(tr("Die Datei ist grösser als 300 MB."), "fehler"); return; }
    lade(async () => ({ L: await (await viewer()).liesBauteile(new Uint8Array(await f.arrayBuffer())), name: f.name }), neu, tr("{d} wird gelesen …", { d: f.name }));
  });
  host.querySelector("#plbeispiel")?.addEventListener("click", () => lade(async () => {
    const r = await fetch(new URL("ifc/beispiel.ifc", document.baseURI).toString());
    if (!r.ok) throw new Error(tr("Beispielmodell nicht gefunden ({s})", { s: r.status }));
    return { L: await (await viewer()).liesBauteile(new Uint8Array(await r.arrayBuffer())), name: tr("Beispielmodell (fiktiv)") };
  }, neu, tr("Beispielmodell wird geladen …")));
  host.querySelector("#plviewer")?.addEventListener("click", async () => {
    const m = (await viewer()).offenesModell();
    if (m) { bauteile = m.bauteile; modellName = m.datei; neu(); }
  });
  host.querySelector<HTMLSelectElement>("#plphase")?.addEventListener("change", e => { setzeParameter({ ...p(), phase: (e.target as HTMLSelectElement).value as Phase }); neu(); });
  host.querySelector<HTMLInputElement>("#plgf")?.addEventListener("change", e => {
    const v = (e.target as HTMLInputElement).value, x = { ...p() };
    if (v === "" || !(Number(v) >= 0)) delete x.gf; else x.gf = Number(v);
    setzeParameter(x); neu();
  });
  host.querySelector("#plstandard")?.addEventListener("click", () => { setzeParameter({ phase: p().phase ?? "schaetzung", ...(p().gf != null ? { gf: p().gf } : {}) }); neu(); });
  host.querySelectorAll<HTMLInputElement>("[data-kw]").forEach(i => i.addEventListener("change", () => {
    const v = Number(i.value); if (!(v >= 0)) return;
    setzeParameter({ ...p(), kennwerte: { ...p().kennwerte, [i.dataset.kw!]: v } }); neu();
  }));
  host.querySelectorAll<HTMLInputElement>("[data-zu]").forEach(i => i.addEventListener("change", () => {
    const v = Number(i.value); if (!(v >= 0 && v <= 100)) return;
    setzeParameter({ ...p(), zuschlaege: { ...ZUSCHLAEGE_STANDARD, ...p().zuschlaege, [i.dataset.zu as keyof Zuschlaege]: v } }); neu();
  }));
  host.querySelector("#plcsv")?.addEventListener("click", () => {
    const s = aktuell(); if (!s) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([schaetzungCsv(s, tr)], { type: "text/csv;charset=utf-8" }));
    a.download = `kostenschaetzung-ebkp-h-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  host.querySelector("#plspeichern")?.addEventListener("click", async () => {
    const s = aktuell(); if (!s) return;
    const { frage } = await import("../ui");
    const name = await frage(tr("Stand speichern"), tr("Bezeichnung des Stands, z. B. „Vorprojekt, Stand Januar“."));
    if (!name) return;
    try { await quelle().speichere(s, name.slice(0, 200), modellName); meldung(tr("Stand gespeichert")); neuLaden(); }
    catch (e) { meldung(trText((e as Error).message), "fehler"); }
  });
  host.querySelectorAll<HTMLElement>("[data-plvergl]").forEach(b => b.addEventListener("click", async () => {
    try { vergleich = { name: b.dataset.name!, s: await quelle().schaetzung(b.dataset.plvergl!) }; neu(); }
    catch (e) { meldung(trText((e as Error).message), "fehler"); }
  }));
  host.querySelector("#plvergl0")?.addEventListener("click", () => { vergleich = null; neu(); });
}

/** Nur für Tests */
export const _setzeBauteile = (L: EbkpBauteil[] | null, name = "") => { bauteile = L; modellName = name; };
