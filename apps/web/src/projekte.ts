/**
 * Projekte: Auswahl, Anlage, Import der BKP-Pakete per CSV, Export der Vergaben.
 * Die Auswahl wird pro Browser gespeichert.
 */
import { api, type Ich } from "./api";
import { esc, meldung } from "./ui";
import { sprache, tr, trText } from "./i18n";

export interface ProjektKurz { id: string; name: string; kurz: string; ort: string; }
const SCHLUESSEL = "voss.projekt";

export const VORLAGE_DE = "BKP;Bezeichnung;Menge;Vertragsart;Budget;Angebot;Kraljic;Neuer Lieferant;Lieferzeit Wochen;Montage KW;Quelle\n" +
  "211;Baumeisterarbeiten;1 psch;W;850000;;Engpass;nein;6;12;KV 03/2026\n" +
  "271;Gipserarbeiten;2400 m2;W;120000;;Hebel;nein;3;20;KV 03/2026\n";
/** Vorlage in der gewählten Sprache; die Spaltennamen erkennt der Import in allen vier Sprachen */
export const vorlage = () => tr(VORLAGE_DE);

export function waehleProjekt(L: ProjektKurz[]): ProjektKurz {
  const id = localStorage.getItem(SCHLUESSEL);
  return L.find(p => p.id === id) ?? L[0]!;
}
export function oeffneProjekt(id: string) { localStorage.setItem(SCHLUESSEL, id); location.hash = "#/"; location.reload(); }

/** Lädt eine Textdatei (CSV) mit Erkennung von UTF-8 und Windows-1252 (Excel-Export) */
export async function leseText(f: File): Promise<string> {
  const buf = await f.arrayBuffer();
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); }
  catch { return new TextDecoder("windows-1252").decode(buf); }
}

export function ladeHerunter(name: string, inhalt: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + inhalt], { type: "text/csv;charset=utf-8" }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

interface ImportErgebnis { neu: number; aktualisiert: number; uebersprungen: string[]; fehler: { zeile: number; text: string }[]; }
export async function importierePakete(pid: string, f: File): Promise<ImportErgebnis | null> {
  if (f.size > 4 * 1024 * 1024) { meldung(tr("Datei ist grösser als 4 MB"), "fehler"); return null; }
  try {
    const r = await api<ImportErgebnis>("POST", `/api/projekte/${pid}/pakete/import`, { csv: await leseText(f), dateiname: f.name });
    meldung(tr("{a} Pakete neu, {b} aktualisiert", { a: r.neu, b: r.aktualisiert }) + (r.uebersprungen.length ? ", " + tr("{n} bereits vergeben (unverändert)", { n: r.uebersprungen.length }) : "") + (r.fehler.length ? ", " + tr("{n} Zeilen mit Fehlern", { n: r.fehler.length }) : ""), r.fehler.length ? "fehler" : "ok");
    return r;
  } catch (x) { meldung((x as Error).message, "fehler"); return null; }
}

const fehlerListe = (r: ImportErgebnis | null) => r?.fehler.length
  ? `<ul class="importfehler">${r.fehler.slice(0, 30).map(f => `<li>${tr("Zeile {n}", { n: f.zeile })}: ${esc(trText(f.text))}</li>`).join("")}${r.fehler.length > 30 ? `<li>… ${tr("und {n} weitere", { n: r.fehler.length - 30 })}</li>` : ""}</ul>` : "";

const formNeu = () => `<form id="pneu" class="form"><label>${tr("Projektname")}<input name="name" required minlength="2" maxlength="200" placeholder="${tr("z. B. Neubau Schulhaus Gerbe")}"></label>
  <label>${tr("Kurzname")}<input name="kurz" required maxlength="60" placeholder="${tr("z. B. Gerbe")}"></label><label>${tr("Ort")}<input name="ort" maxlength="120"></label>
  <label>${tr("Baustart")}<input name="start" maxlength="40" placeholder="${tr("z. B. KW 14 / 2027")}"></label><button class="btn pri sm">${tr("Projekt anlegen")}</button></form>`;

async function legeAn(form: HTMLFormElement): Promise<ProjektKurz | null> {
  try { return await api<ProjektKurz>("POST", "/api/projekte", Object.fromEntries(new FormData(form))); }
  catch (x) { meldung((x as Error).message, "fehler"); return null; }
}

const formatHinweis = () => `<p class="sub">${tr("CSV mit Semikolon oder Komma, erste Zeile mit Spaltennamen. Pflicht: <b>BKP</b>, <b>Bezeichnung</b>, <b>Budget</b>.")}
  ${tr("Optional: Menge, Vertragsart (L, W, LW), Angebot, Kraljic (Routine, Hebel, Engpass, Strategisch), Neuer Lieferant (ja/nein), Lieferzeit Wochen, Montage KW, Quelle.")}
  ${tr("Vorhandene Pakete werden aktualisiert, bereits vergebene bleiben unverändert.")} <a href="#" id="vorlage">${tr("Vorlage herunterladen")}</a></p>`;

/** Erster Start ohne Projekt: anlegen und Pakete importieren */
export function ersterStart(ich: Ich, projekt?: ProjektKurz, andere: ProjektKurz[] = []) {
  const view = document.querySelector<HTMLElement>("#view")!;
  const wechsel = andere.filter(p => p.id !== projekt?.id);
  const wahl = wechsel.length ? `<p class="sub">${tr("Anderes Projekt öffnen:")} ${wechsel.map(p => `<a href="#" data-oeffne="${esc(p.id)}">${esc(p.name)}</a>`).join(" · ")}</p>` : "";
  const binde = () => view.querySelectorAll<HTMLElement>("[data-oeffne]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); oeffneProjekt(a.dataset.oeffne!); }));
  if (!ich.rechte.projekte) {
    view.innerHTML = `<div class="card" style="max-width:640px"><h3>${projekt ? tr("{p}: noch keine BKP-Pakete", { p: esc(projekt.name) }) : tr("Noch kein Projekt")}</h3><p class="sub">${tr("Projekte und BKP-Pakete legen Einkaufsleitung, Geschäftsleitung oder Administration an.")}</p>${wahl}</div>`;
    binde();
    return;
  }
  let pid = projekt?.id ?? "";
  const zeichne = (r: ImportErgebnis | null = null) => {
    view.innerHTML = `<div class="card erststart" style="max-width:720px"><h3>${pid ? (projekt ? tr("BKP-Pakete importieren in „{p}“", { p: esc(projekt.name) }) : tr("BKP-Pakete importieren")) : tr("Erstes Projekt anlegen")}</h3>
      ${pid ? `${formatHinweis()}<label class="btn pri">${tr("CSV-Datei wählen")}<input type="file" id="pimp" accept=".csv,.txt" hidden></label> ${fehlerListe(r)}`
        : `<p class="sub">${tr("Willkommen bei Voss AI Procurement. Legen Sie das Bauprojekt an, danach importieren Sie die BKP-Pakete mit Budget aus dem Kostenvoranschlag.")}</p>${formNeu()}`}${wahl}</div>`;
    binde();
    view.querySelector("#vorlage")?.addEventListener("click", e => { e.preventDefault(); ladeHerunter(tr("BKP-Pakete_Vorlage.csv"), vorlage()); });
    view.querySelector<HTMLFormElement>("#pneu")?.addEventListener("submit", async e => {
      e.preventDefault();
      const p = await legeAn(e.target as HTMLFormElement);
      if (p) { pid = p.id; localStorage.setItem(SCHLUESSEL, p.id); meldung(tr("Projekt {p} angelegt", { p: p.name })); zeichne(); }
    });
    view.querySelector<HTMLInputElement>("#pimp")?.addEventListener("change", async e => {
      const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
      const r = await importierePakete(pid, f);
      if (r && r.neu + r.aktualisiert > 0 && !r.fehler.length) oeffneProjekt(pid); else zeichne(r);
    });
  };
  zeichne();
}

/** Projektwahl im Benutzerfeld */
export function projektWahl(L: ProjektKurz[], aktuell: string): string {
  if (L.length < 2) return "";
  return `<select class="sel" id="pwahl" title="${tr("Projekt wechseln")}" aria-label="${tr("Projekt")}">${L.map(p => `<option value="${esc(p.id)}" ${p.id === aktuell ? "selected" : ""}>${esc(p.kurz || p.name)}</option>`).join("")}</select>`;
}

/** Karte "Projekte" in der Verwaltung */
export function projektKarte(ich: Ich, L: ProjektKurz[], aktuell: string) {
  const akt = L.find(p => p.id === aktuell);
  const html = `<div class="card" style="margin-bottom:18px" id="projektkarte"><div class="hd"><div><h3>${tr("Projekte")}</h3><p class="sub">${tr("Aktuell:")} <b>${esc(akt?.name ?? "–")}</b></p></div>
      <a class="btn sm" href="/api/projekte/${esc(aktuell)}/export/vergaben.csv?sprache=${sprache()}" download>${tr("Vergaben als CSV")}</a></div>
    <div class="tbl"><table><thead><tr><th>${tr("Projekt")}</th><th>${tr("Kurz")}</th><th>${tr("Ort")}</th><th></th></tr></thead><tbody>
      ${L.map(p => `<tr><td><b>${esc(p.name)}</b></td><td>${esc(p.kurz)}</td><td class="muted">${esc(p.ort)}</td><td>${p.id === aktuell ? `<span class="tag okk">${tr("geöffnet")}</span>` : `<button class="btn sm" data-oeffne="${esc(p.id)}">${tr("Öffnen")}</button>`}</td></tr>`).join("")}</tbody></table></div>
    ${ich.rechte.projekte ? `<div class="grid g2" style="margin-top:14px"><div><h4>${tr("BKP-Pakete in „{p}“ importieren", { p: esc(akt?.kurz ?? "") })}</h4>${formatHinweis()}
      <label class="btn sm pri">${tr("CSV-Datei wählen")}<input type="file" id="pimp" accept=".csv,.txt" hidden></label><div id="pimpfehler"></div></div>
      <div><h4>${tr("Neues Projekt")}</h4>${formNeu()}</div></div>` : ""}</div>`;
  const mount = () => {
    const k = document.querySelector<HTMLElement>("#projektkarte"); if (!k) return;
    k.querySelectorAll<HTMLElement>("[data-oeffne]").forEach(b => b.addEventListener("click", () => oeffneProjekt(b.dataset.oeffne!)));
    k.querySelector("#vorlage")?.addEventListener("click", e => { e.preventDefault(); ladeHerunter(tr("BKP-Pakete_Vorlage.csv"), vorlage()); });
    k.querySelector<HTMLFormElement>("#pneu")?.addEventListener("submit", async e => {
      e.preventDefault();
      const p = await legeAn(e.target as HTMLFormElement);
      if (p) { meldung(tr("Projekt {p} angelegt", { p: p.name })); oeffneProjekt(p.id); }
    });
    k.querySelector<HTMLInputElement>("#pimp")?.addEventListener("change", async e => {
      const inp = e.target as HTMLInputElement, f = inp.files?.[0]; if (!f) return;
      const r = await importierePakete(aktuell, f);
      inp.value = "";
      const box = k.querySelector("#pimpfehler"); if (box) box.innerHTML = fehlerListe(r);
      if (r && r.neu + r.aktualisiert > 0) setTimeout(() => location.reload(), r.fehler.length ? 4000 : 800);
    });
  };
  return { html, mount };
}
