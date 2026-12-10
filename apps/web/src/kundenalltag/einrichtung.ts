/**
 * Geführte Einrichtung für neue Kunden (#/start): Firma, Team einladen, erstes Projekt mit BKP-Paketen, Rollen prüfen.
 * Läuft auch eigenständig, solange die Firma noch kein Projekt hat (dann sind die Cockpit-Ansichten noch nicht geladen).
 */
import { api, type Ich } from "../api";
import { importierePakete, ladeHerunter, vorlage } from "../projekte";
import { esc, meldung } from "../ui";
import { tr } from "../i18n";
import { starteTour } from "./tour";

export interface Einrichtung {
  firma: { name: string; firma?: string; adresse?: string; plz_ort?: string; uid?: string; kontakt_name?: string; kontakt_email?: string; telefon?: string };
  zahlen: { benutzer: number; projekte: number; pakete: number };
  schritte: { firma: boolean; team: boolean; projekt: boolean; rollen: boolean };
  erledigt: number; gesamt: number;
  darf: { firma: boolean; team: boolean; projekt: boolean; rollen: boolean };
}

const ROLLEN: [string, string, string][] = [
  ["geschaeftsleitung", "Geschäftsleitung", "gibt Stufe C frei, ändert das Regelwerk"],
  ["einkaufsleitung", "Einkaufsleitung", "gibt Stufe B frei, legt Projekte an"],
  ["einkauf", "Einkauf", "importiert Daten, bestätigt Stufe A"],
  ["lesen", "Nur lesen", "z. B. Bauherr, Bank oder Planung"],
  ["admin", "Administration", "verwaltet Benutzer, entscheidet nie über Vergaben"]
];
const PROJEKT = "voss.projekt";
const kein = (wer: string) => `<p class="rechte-hinweis">${tr("Diesen Schritt erledigt {wer}.", { wer: tr(wer) })}</p>`;

function zeigeEinladung(name: string, email: string, pw: string) {
  const text = tr("Guten Tag {name}\n\nSie haben Zugang zu Voss AI Procurement erhalten.\nAdresse: {url}\nAnmeldung mit: {email}\nDas Startpasswort erhalten Sie separat. Bei der ersten Anmeldung legen Sie ein eigenes Passwort fest.\n\nFreundliche Grüsse", { name, url: `${location.origin}/`, email });
  const box = document.createElement("div");
  box.className = "modal";
  box.innerHTML = `<div class="card" role="dialog" aria-modal="true" aria-labelledby="eintitel"><h3 id="eintitel">${tr("{n} ist eingeladen", { n: esc(name) })}</h3>
    <p class="sub">${tr("1. Schicken Sie diesen Text per E-Mail. 2. Geben Sie das Startpasswort getrennt weiter, z. B. per Telefon oder SMS. Es ist nur jetzt sichtbar.")}</p>
    <textarea rows="8" readonly class="eintext">${esc(text)}</textarea>
    <p>${tr("Startpasswort")}: <code class="startpw">${esc(pw)}</code></p>
    <div class="row-end"><button class="btn" data-kopie>${tr("Text kopieren")}</button><button class="btn pri" data-x>${tr("Fertig")}</button></div></div>`;
  document.body.appendChild(box);
  box.querySelector("[data-kopie]")!.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(text); meldung(tr("Einladungstext kopiert")); }
    catch { box.querySelector<HTMLTextAreaElement>("textarea")!.select(); meldung(tr("Bitte den markierten Text kopieren"), "fehler"); }
  });
  box.querySelector<HTMLButtonElement>("[data-x]")!.addEventListener("click", () => box.remove());
  box.querySelector<HTMLButtonElement>("[data-x]")!.focus();
}

function schrittHTML(n: number, id: string, titel: string, fertig: boolean, auf: boolean, inhalt: string) {
  return `<details class="card ein-schritt ${fertig ? "fertig" : ""}" data-schritt="${id}" ${auf ? "open" : ""}>
    <summary><span class="ein-nr">${fertig ? "✓" : n}</span><b>${esc(tr(titel))}</b><span class="tag ${fertig ? "okk" : ""}">${fertig ? tr("erledigt") : tr("offen")}</span></summary><div class="ein-inhalt">${inhalt}</div></details>`;
}

let lauf = 0;
async function zeichne(ziel: HTMLElement, ich: Ich, eigenstaendig: boolean) {
  const nr = ++lauf; // nur die jüngste Darstellung zeichnen (z. B. bei schnellem Ansichtswechsel)
  let e: Einrichtung, rw: { A: number; B: number } | null = null;
  try { [e, rw] = await Promise.all([api<Einrichtung>("GET", "/api/einrichtung"), api<{ A: number; B: number }>("GET", "/api/regelwerk").catch(() => null)]); }
  catch (x) { ziel.innerHTML = `<div class="card"><p class="sub">${esc((x as Error).message)}</p></div>`; return; }
  if (nr !== lauf || !ziel.isConnected) return;
  const s = e.schritte, f = e.firma, erstesOffen = (["firma", "team", "projekt", "rollen"] as const).find(k => !s[k]);
  const chf = (n: number) => "CHF " + Math.round(n).toLocaleString("de-CH");

  const firma = e.darf.firma ? `<form class="form ein-form" id="efirma"><label>${tr("Firmenname")}<input name="firma" required minlength="2" maxlength="200" value="${esc(f.firma ?? f.name)}"></label>
      <label>${tr("Adresse")}<input name="adresse" required maxlength="200" value="${esc(f.adresse ?? "")}" placeholder="${tr("Strasse und Nummer")}"></label>
      <label>${tr("PLZ und Ort")}<input name="plz_ort" maxlength="120" value="${esc(f.plz_ort ?? "")}"></label>
      <label>${tr("UID (optional)")}<input name="uid" maxlength="40" value="${esc(f.uid ?? "")}" placeholder="CHE-123.456.789"></label>
      <label>${tr("Ansprechperson")}<input name="kontakt_name" maxlength="120" value="${esc(f.kontakt_name ?? "")}"></label>
      <label>${tr("E-Mail der Ansprechperson")}<input name="kontakt_email" type="email" maxlength="200" value="${esc(f.kontakt_email ?? "")}"></label>
      <label>${tr("Telefon")}<input name="telefon" maxlength="40" value="${esc(f.telefon ?? "")}"></label><button class="btn pri sm">${tr("Speichern")}</button></form>`
    : kein("die Administration");

  const team = e.darf.team ? `<p class="sub">${tr("Aktive Konten: <b>{n}</b>. Laden Sie mindestens eine weitere Person ein, idealerweise jemanden, der Vergaben freigibt.", { n: e.zahlen.benutzer })}</p>
      <form class="form inline" id="eteam"><input name="name" placeholder="${tr("Vor- und Nachname")}" required maxlength="120"><input name="email" type="email" placeholder="${tr("E-Mail")}" required maxlength="200">
      <select name="rolle" class="sel" aria-label="${tr("Rolle")}">${ROLLEN.map(r => `<option value="${r[0]}">${tr(r[1])}</option>`).join("")}</select><button class="btn pri sm">${tr("Einladen")}</button></form>
      <ul class="ein-rollen">${ROLLEN.map(r => `<li><b>${tr(r[1])}</b>: ${tr(r[2])}</li>`).join("")}</ul>`
    : kein("die Administration");

  // Projekt für den Import: das zuletzt gewählte, sonst das erste der Firma
  let pid: string | null = null;
  if (e.zahlen.projekte && !s.projekt) {
    const L = await api<{ id: string }[]>("GET", "/api/projekte").catch(() => []);
    pid = L.find(p => p.id === localStorage.getItem(PROJEKT))?.id ?? L[0]?.id ?? null;
    if (nr !== lauf || !ziel.isConnected) return;
  }
  const projekt = !e.darf.projekt ? kein("die Einkaufsleitung, Geschäftsleitung oder Administration")
    : s.projekt ? `<p class="sub">${tr("{p} Projekt(e) mit insgesamt {n} BKP-Paketen. Weitere Projekte legen Sie in der Verwaltung an.", { p: e.zahlen.projekte, n: e.zahlen.pakete })}</p>`
    : e.zahlen.projekte && pid ? `<p class="sub">${tr("Laden Sie jetzt die BKP-Pakete mit Budget aus dem Kostenvoranschlag. Pflicht sind die Spalten BKP, Bezeichnung und Budget.")} <a href="#" id="evorlage">${tr("Vorlage herunterladen")}</a> · <a href="#/hilfe?a=import">${tr("Anleitung")}</a></p>
        <label class="btn pri sm">${tr("CSV-Datei wählen")}<input type="file" id="eimport" accept=".csv,.txt" hidden></label><div id="eimpfehler"></div>`
    : `<form class="form ein-form" id="eprojekt"><label>${tr("Projektname")}<input name="name" required minlength="2" maxlength="200" placeholder="${tr("z. B. Neubau Schulhaus Gerbe")}"></label>
        <label>${tr("Kurzname")}<input name="kurz" required maxlength="60" placeholder="${tr("z. B. Gerbe")}"></label><label>${tr("Ort")}<input name="ort" maxlength="120"></label>
        <label>${tr("Baustart")}<input name="start" maxlength="40" placeholder="${tr("z. B. KW 14 / 2027")}"></label><button class="btn pri sm">${tr("Projekt anlegen")}</button></form>`;

  const rollen = `<p class="sub">${tr("Prüfen Sie, ob die Freigabestufen zu Ihren internen Vollmachten passen.")}</p>
      <table><tbody><tr><td><b>${tr("Stufe {s}", { s: "A" })}</b></td><td>${tr("bis {v}: Einkauf bestätigt", { v: rw ? chf(rw.A) : tr("Schwelle A") })}</td></tr><tr><td><b>${tr("Stufe {s}", { s: "B" })}</b></td><td>${tr("bis {v}: Einkaufsleitung", { v: rw ? chf(rw.B) : tr("Schwelle B") })}</td></tr><tr><td><b>${tr("Stufe {s}", { s: "C" })}</b></td><td>${tr("darüber oder bei Eskalation: Geschäftsleitung")}</td></tr></tbody></table>
      <div class="row-end" style="justify-content:flex-start;margin-top:12px">${eigenstaendig ? "" : `<a class="btn sm" href="#/kpi">${tr("Schwellen anpassen")}</a>`}<a class="btn sm" href="#/hilfe?a=stufen">${tr("Mehr zu den Stufen")}</a>
      ${e.darf.rollen && !s.rollen ? `<button class="btn pri sm" id="erollen">${tr("Passt so, geprüft")}</button>` : ""}</div>${e.darf.rollen ? "" : kein("die Geschäftsleitung oder Administration")}`;

  const fertig = e.erledigt === e.gesamt;
  ziel.innerHTML = `<div class="ein">
    <div class="card ein-kopf"><div><h3>${fertig ? tr("Alles eingerichtet") : tr("Willkommen bei Voss AI Procurement, {n}", { n: esc(ich.name.split(" ")[0] ?? "") })}</h3>
      <p class="sub">${fertig ? tr("Ihre Firma ist startklar. Die Tour zeigt die wichtigsten Bereiche.") : tr("Vier Schritte, dann ist Ihre Firma startklar. Die Reihenfolge ist frei, der Stand wird gespeichert.")}</p></div>
      <div class="ein-fortschritt" role="progressbar" aria-valuemin="0" aria-valuemax="${e.gesamt}" aria-valuenow="${e.erledigt}" aria-label="${tr("Einrichtung")}"><b>${tr("{a} von {b}", { a: e.erledigt, b: e.gesamt })}</b><span><i style="width:${(100 * e.erledigt) / e.gesamt}%"></i></span></div></div>
    ${schrittHTML(1, "firma", "Firmendaten erfassen", s.firma, erstesOffen === "firma", firma)}
    ${schrittHTML(2, "team", "Team einladen", s.team, erstesOffen === "team", team)}
    ${schrittHTML(3, "projekt", "Erstes Projekt importieren", s.projekt, erstesOffen === "projekt", projekt)}
    ${schrittHTML(4, "rollen", "Rollen und Freigaben prüfen", s.rollen, erstesOffen === "rollen", rollen)}
    <div class="card ein-ende"><div><h3>${tr("Danach")}</h3><p class="sub">${tr("Lernen Sie die App in einer Minute kennen, oder suchen Sie im Hilfe-Center.")}</p></div>
      <div class="row-end">${eigenstaendig ? (s.projekt ? `<a class="btn pri sm" href="#/home" data-neuladen>${tr("Zum Cockpit")}</a>` : "") : `<button class="btn pri sm" data-tour>${tr("Produkt-Tour starten")}</button><a class="btn sm" href="#/hilfe">${tr("Hilfe-Center")}</a>`}</div></div></div>`;

  const neu = () => zeichne(ziel, ich, eigenstaendig);
  const sende = async (url: string, methode: "PUT" | "POST", form: HTMLFormElement) => {
    const knopf = form.querySelector<HTMLButtonElement>("button"); if (knopf) knopf.disabled = true;
    try { return await api<Record<string, unknown>>(methode, url, Object.fromEntries(new FormData(form))); }
    catch (x) { meldung((x as Error).message, "fehler"); if (knopf) knopf.disabled = false; return null; }
  };
  ziel.querySelector<HTMLFormElement>("#efirma")?.addEventListener("submit", async ev => {
    ev.preventDefault();
    if (await sende("/api/einrichtung/firma", "PUT", ev.target as HTMLFormElement)) { meldung(tr("Firmendaten gespeichert")); neu(); }
  });
  ziel.querySelector<HTMLFormElement>("#eteam")?.addEventListener("submit", async ev => {
    ev.preventDefault();
    const r = await sende("/api/einrichtung/einladen", "POST", ev.target as HTMLFormElement);
    if (r) { zeigeEinladung(String(r.name), String(r.email), String(r.startpasswort)); neu(); }
  });
  ziel.querySelector<HTMLFormElement>("#eprojekt")?.addEventListener("submit", async ev => {
    ev.preventDefault();
    const r = await sende("/api/projekte", "POST", ev.target as HTMLFormElement);
    if (r) { localStorage.setItem(PROJEKT, String(r.id)); meldung(tr("Projekt {p} angelegt", { p: r.name })); neu(); }
  });
  ziel.querySelector("#evorlage")?.addEventListener("click", ev => { ev.preventDefault(); ladeHerunter(tr("BKP-Pakete_Vorlage.csv"), vorlage()); });
  ziel.querySelector<HTMLInputElement>("#eimport")?.addEventListener("change", async ev => {
    const datei = (ev.target as HTMLInputElement).files?.[0]; if (!datei || !pid) return;
    localStorage.setItem(PROJEKT, pid);
    const r = await importierePakete(pid, datei);
    if (r && r.neu + r.aktualisiert > 0 && !r.fehler.length) { location.hash = "#/start"; location.reload(); }
    else if (r?.fehler.length) ziel.querySelector("#eimpfehler")!.innerHTML = `<ul class="importfehler">${r.fehler.slice(0, 30).map(x => `<li>${tr("Zeile {n}", { n: x.zeile })}: ${esc(x.text)}</li>`).join("")}</ul>`;
  });
  ziel.querySelector("#erollen")?.addEventListener("click", async () => {
    try { await api("POST", "/api/einrichtung/rollen-geprueft"); meldung(tr("Rollen und Freigaben als geprüft vermerkt")); neu(); }
    catch (x) { meldung((x as Error).message, "fehler"); }
  });
  ziel.querySelector("[data-tour]")?.addEventListener("click", () => starteTour());
  ziel.querySelector("[data-neuladen]")?.addEventListener("click", ev => { ev.preventDefault(); location.hash = "#/home"; location.reload(); });
}

/** Ansicht im Cockpit */
export function einrichtungView(ich: Ich) {
  return () => ({ title: tr("Einrichtung"), crumb: ich.mandant.name, html: `<div id="einr"><div class="card"><p class="sub">${tr("Lädt …")}</p></div></div>`, mount: () => { zeichne(document.querySelector("#einr")!, ich, false); } });
}

/** Eigenständig beim ersten Start, solange es noch kein Projekt gibt */
export function einrichtungEigenstaendig(ich: Ich) {
  const t = document.querySelector("#title"); if (t) t.textContent = tr("Einrichtung");
  const c = document.querySelector("#crumb"); if (c) c.textContent = ich.mandant.name;
  // Echte Firma: keine Kennzeichnung als Demo und keine Agenten-Anzeige, solange das Cockpit noch nicht geladen ist
  if (!ich.mandant.demo) {
    document.querySelector(".pill.fk")?.remove();
    const f = document.querySelector(".side .foot"); if (f) f.innerHTML = `<b>${esc(ich.mandant.name)}</b><br><span>${tr("Einrichtung")}</span>`;
  }
  zeichne(document.querySelector<HTMLElement>("#view")!, ich, true);
}

/** Kleiner Fortschrittshinweis in der Seitenleiste, bis alles eingerichtet ist */
export async function einrichtungHinweis(ich: Ich) {
  if (!ich.rechte.benutzer && !ich.rechte.projekte) return;
  let e: Einrichtung;
  try { e = await api<Einrichtung>("GET", "/api/einrichtung"); } catch { return; }
  document.querySelector(".ein-hinweis")?.remove();
  if (e.erledigt >= e.gesamt) return;
  const a = document.createElement("a");
  a.className = "ein-hinweis"; a.href = "#/start";
  a.innerHTML = `<b>${tr("Einrichtung")}</b><small>${tr("{a} von {b} erledigt", { a: e.erledigt, b: e.gesamt })}</small><span><i style="width:${(100 * e.erledigt) / e.gesamt}%"></i></span>`;
  document.querySelector(".side .userbox")?.before(a);
}
