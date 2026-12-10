/**
 * Geführte Einrichtung für neue Kunden (#/start): Firma, Team einladen, erstes Projekt mit BKP-Paketen, Rollen prüfen.
 * Läuft auch eigenständig, solange die Firma noch kein Projekt hat (dann sind die Cockpit-Ansichten noch nicht geladen).
 */
import { api, type Ich } from "../api";
import { importierePakete, ladeHerunter, VORLAGE } from "../projekte";
import { esc, meldung } from "../ui";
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
const kein = (wer: string) => `<p class="rechte-hinweis">Diesen Schritt erledigt ${wer}.</p>`;

function zeigeEinladung(name: string, email: string, pw: string) {
  const text = `Guten Tag ${name}\n\nSie haben Zugang zu Voss AI Procurement erhalten.\nAdresse: ${location.origin}/\nAnmeldung mit: ${email}\nDas Startpasswort erhalten Sie separat. Bei der ersten Anmeldung legen Sie ein eigenes Passwort fest.\n\nFreundliche Grüsse`;
  const box = document.createElement("div");
  box.className = "modal";
  box.innerHTML = `<div class="card" role="dialog" aria-modal="true" aria-labelledby="eintitel"><h3 id="eintitel">${esc(name)} ist eingeladen</h3>
    <p class="sub">1. Schicken Sie diesen Text per E-Mail. 2. Geben Sie das Startpasswort getrennt weiter, z. B. per Telefon oder SMS. Es ist nur jetzt sichtbar.</p>
    <textarea rows="8" readonly class="eintext">${esc(text)}</textarea>
    <p>Startpasswort: <code class="startpw">${esc(pw)}</code></p>
    <div class="row-end"><button class="btn" data-kopie>Text kopieren</button><button class="btn pri" data-x>Fertig</button></div></div>`;
  document.body.appendChild(box);
  box.querySelector("[data-kopie]")!.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(text); meldung("Einladungstext kopiert"); }
    catch { box.querySelector<HTMLTextAreaElement>("textarea")!.select(); meldung("Bitte den markierten Text kopieren", "fehler"); }
  });
  box.querySelector<HTMLButtonElement>("[data-x]")!.addEventListener("click", () => box.remove());
  box.querySelector<HTMLButtonElement>("[data-x]")!.focus();
}

function schrittHTML(n: number, id: string, titel: string, fertig: boolean, auf: boolean, inhalt: string) {
  return `<details class="card ein-schritt ${fertig ? "fertig" : ""}" data-schritt="${id}" ${auf ? "open" : ""}>
    <summary><span class="ein-nr">${fertig ? "✓" : n}</span><b>${esc(titel)}</b><span class="tag ${fertig ? "okk" : ""}">${fertig ? "erledigt" : "offen"}</span></summary><div class="ein-inhalt">${inhalt}</div></details>`;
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

  const firma = e.darf.firma ? `<form class="form ein-form" id="efirma"><label>Firmenname<input name="firma" required minlength="2" maxlength="200" value="${esc(f.firma ?? f.name)}"></label>
      <label>Adresse<input name="adresse" required maxlength="200" value="${esc(f.adresse ?? "")}" placeholder="Strasse und Nummer"></label>
      <label>PLZ und Ort<input name="plz_ort" maxlength="120" value="${esc(f.plz_ort ?? "")}"></label>
      <label>UID (optional)<input name="uid" maxlength="40" value="${esc(f.uid ?? "")}" placeholder="CHE-123.456.789"></label>
      <label>Ansprechperson<input name="kontakt_name" maxlength="120" value="${esc(f.kontakt_name ?? "")}"></label>
      <label>E-Mail der Ansprechperson<input name="kontakt_email" type="email" maxlength="200" value="${esc(f.kontakt_email ?? "")}"></label>
      <label>Telefon<input name="telefon" maxlength="40" value="${esc(f.telefon ?? "")}"></label><button class="btn pri sm">Speichern</button></form>`
    : kein("die Administration");

  const team = e.darf.team ? `<p class="sub">Aktive Konten: <b>${e.zahlen.benutzer}</b>. Laden Sie mindestens eine weitere Person ein, idealerweise jemanden, der Vergaben freigibt.</p>
      <form class="form inline" id="eteam"><input name="name" placeholder="Vor- und Nachname" required maxlength="120"><input name="email" type="email" placeholder="E-Mail" required maxlength="200">
      <select name="rolle" class="sel" aria-label="Rolle">${ROLLEN.map(r => `<option value="${r[0]}">${r[1]}</option>`).join("")}</select><button class="btn pri sm">Einladen</button></form>
      <ul class="ein-rollen">${ROLLEN.map(r => `<li><b>${r[1]}</b>: ${r[2]}</li>`).join("")}</ul>`
    : kein("die Administration");

  // Projekt für den Import: das zuletzt gewählte, sonst das erste der Firma
  let pid: string | null = null;
  if (e.zahlen.projekte && !s.projekt) {
    const L = await api<{ id: string }[]>("GET", "/api/projekte").catch(() => []);
    pid = L.find(p => p.id === localStorage.getItem(PROJEKT))?.id ?? L[0]?.id ?? null;
    if (nr !== lauf || !ziel.isConnected) return;
  }
  const projekt = !e.darf.projekt ? kein("die Einkaufsleitung, Geschäftsleitung oder Administration")
    : s.projekt ? `<p class="sub">${e.zahlen.projekte} Projekt(e) mit insgesamt ${e.zahlen.pakete} BKP-Paketen. Weitere Projekte legen Sie in der Verwaltung an.</p>`
    : e.zahlen.projekte && pid ? `<p class="sub">Laden Sie jetzt die BKP-Pakete mit Budget aus dem Kostenvoranschlag. Pflicht sind die Spalten BKP, Bezeichnung und Budget. <a href="#" id="evorlage">Vorlage herunterladen</a> · <a href="#/hilfe?a=import">Anleitung</a></p>
        <label class="btn pri sm">CSV-Datei wählen<input type="file" id="eimport" accept=".csv,.txt" hidden></label><div id="eimpfehler"></div>`
    : `<form class="form ein-form" id="eprojekt"><label>Projektname<input name="name" required minlength="2" maxlength="200" placeholder="z. B. Neubau Schulhaus Gerbe"></label>
        <label>Kurzname<input name="kurz" required maxlength="60" placeholder="z. B. Gerbe"></label><label>Ort<input name="ort" maxlength="120"></label>
        <label>Baustart<input name="start" maxlength="40" placeholder="z. B. KW 14 / 2027"></label><button class="btn pri sm">Projekt anlegen</button></form>`;

  const rollen = `<p class="sub">Prüfen Sie, ob die Freigabestufen zu Ihren internen Vollmachten passen.</p>
      <table><tbody><tr><td><b>Stufe A</b></td><td>bis ${rw ? chf(rw.A) : "Schwelle A"}: Einkauf bestätigt</td></tr><tr><td><b>Stufe B</b></td><td>bis ${rw ? chf(rw.B) : "Schwelle B"}: Einkaufsleitung</td></tr><tr><td><b>Stufe C</b></td><td>darüber oder bei Eskalation: Geschäftsleitung</td></tr></tbody></table>
      <div class="row-end" style="justify-content:flex-start;margin-top:12px">${eigenstaendig ? "" : '<a class="btn sm" href="#/kpi">Schwellen anpassen</a>'}<a class="btn sm" href="#/hilfe?a=stufen">Mehr zu den Stufen</a>
      ${e.darf.rollen && !s.rollen ? '<button class="btn pri sm" id="erollen">Passt so, geprüft</button>' : ""}</div>${e.darf.rollen ? "" : kein("die Geschäftsleitung oder Administration")}`;

  const fertig = e.erledigt === e.gesamt;
  ziel.innerHTML = `<div class="ein">
    <div class="card ein-kopf"><div><h3>${fertig ? "Alles eingerichtet" : `Willkommen bei Voss AI Procurement, ${esc(ich.name.split(" ")[0] ?? "")}`}</h3>
      <p class="sub">${fertig ? "Ihre Firma ist startklar. Die Tour zeigt die wichtigsten Bereiche." : "Vier Schritte, dann ist Ihre Firma startklar. Die Reihenfolge ist frei, der Stand wird gespeichert."}</p></div>
      <div class="ein-fortschritt" role="progressbar" aria-valuemin="0" aria-valuemax="${e.gesamt}" aria-valuenow="${e.erledigt}" aria-label="Einrichtung"><b>${e.erledigt} von ${e.gesamt}</b><span><i style="width:${(100 * e.erledigt) / e.gesamt}%"></i></span></div></div>
    ${schrittHTML(1, "firma", "Firmendaten erfassen", s.firma, erstesOffen === "firma", firma)}
    ${schrittHTML(2, "team", "Team einladen", s.team, erstesOffen === "team", team)}
    ${schrittHTML(3, "projekt", "Erstes Projekt importieren", s.projekt, erstesOffen === "projekt", projekt)}
    ${schrittHTML(4, "rollen", "Rollen und Freigaben prüfen", s.rollen, erstesOffen === "rollen", rollen)}
    <div class="card ein-ende"><div><h3>Danach</h3><p class="sub">Lernen Sie die App in einer Minute kennen, oder suchen Sie im Hilfe-Center.</p></div>
      <div class="row-end">${eigenstaendig ? (s.projekt ? '<a class="btn pri sm" href="#/home" data-neuladen>Zum Cockpit</a>' : "") : '<button class="btn pri sm" data-tour>Produkt-Tour starten</button><a class="btn sm" href="#/hilfe">Hilfe-Center</a>'}</div></div></div>`;

  const neu = () => zeichne(ziel, ich, eigenstaendig);
  const sende = async (url: string, methode: "PUT" | "POST", form: HTMLFormElement) => {
    const knopf = form.querySelector<HTMLButtonElement>("button"); if (knopf) knopf.disabled = true;
    try { return await api<Record<string, unknown>>(methode, url, Object.fromEntries(new FormData(form))); }
    catch (x) { meldung((x as Error).message, "fehler"); if (knopf) knopf.disabled = false; return null; }
  };
  ziel.querySelector<HTMLFormElement>("#efirma")?.addEventListener("submit", async ev => {
    ev.preventDefault();
    if (await sende("/api/einrichtung/firma", "PUT", ev.target as HTMLFormElement)) { meldung("Firmendaten gespeichert"); neu(); }
  });
  ziel.querySelector<HTMLFormElement>("#eteam")?.addEventListener("submit", async ev => {
    ev.preventDefault();
    const r = await sende("/api/einrichtung/einladen", "POST", ev.target as HTMLFormElement);
    if (r) { zeigeEinladung(String(r.name), String(r.email), String(r.startpasswort)); neu(); }
  });
  ziel.querySelector<HTMLFormElement>("#eprojekt")?.addEventListener("submit", async ev => {
    ev.preventDefault();
    const r = await sende("/api/projekte", "POST", ev.target as HTMLFormElement);
    if (r) { localStorage.setItem(PROJEKT, String(r.id)); meldung(`Projekt ${r.name} angelegt`); neu(); }
  });
  ziel.querySelector("#evorlage")?.addEventListener("click", ev => { ev.preventDefault(); ladeHerunter("BKP-Pakete_Vorlage.csv", VORLAGE); });
  ziel.querySelector<HTMLInputElement>("#eimport")?.addEventListener("change", async ev => {
    const datei = (ev.target as HTMLInputElement).files?.[0]; if (!datei || !pid) return;
    localStorage.setItem(PROJEKT, pid);
    const r = await importierePakete(pid, datei);
    if (r && r.neu + r.aktualisiert > 0 && !r.fehler.length) { location.hash = "#/start"; location.reload(); }
    else if (r?.fehler.length) ziel.querySelector("#eimpfehler")!.innerHTML = `<ul class="importfehler">${r.fehler.slice(0, 30).map(x => `<li>Zeile ${x.zeile}: ${esc(x.text)}</li>`).join("")}</ul>`;
  });
  ziel.querySelector("#erollen")?.addEventListener("click", async () => {
    try { await api("POST", "/api/einrichtung/rollen-geprueft"); meldung("Rollen und Freigaben als geprüft vermerkt"); neu(); }
    catch (x) { meldung((x as Error).message, "fehler"); }
  });
  ziel.querySelector("[data-tour]")?.addEventListener("click", () => starteTour());
  ziel.querySelector("[data-neuladen]")?.addEventListener("click", ev => { ev.preventDefault(); location.hash = "#/home"; location.reload(); });
}

/** Ansicht im Cockpit */
export function einrichtungView(ich: Ich) {
  return () => ({ title: "Einrichtung", crumb: ich.mandant.name, html: `<div id="einr"><div class="card"><p class="sub">Lädt …</p></div></div>`, mount: () => { zeichne(document.querySelector("#einr")!, ich, false); } });
}

/** Eigenständig beim ersten Start, solange es noch kein Projekt gibt */
export function einrichtungEigenstaendig(ich: Ich) {
  const t = document.querySelector("#title"); if (t) t.textContent = "Einrichtung";
  const c = document.querySelector("#crumb"); if (c) c.textContent = ich.mandant.name;
  // Echte Firma: keine Kennzeichnung als Demo und keine Agenten-Anzeige, solange das Cockpit noch nicht geladen ist
  if (!ich.mandant.demo) {
    document.querySelector(".pill.fk")?.remove();
    const f = document.querySelector(".side .foot"); if (f) f.innerHTML = `<b>${esc(ich.mandant.name)}</b><br><span>Einrichtung</span>`;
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
  a.innerHTML = `<b>Einrichtung</b><small>${e.erledigt} von ${e.gesamt} erledigt</small><span><i style="width:${(100 * e.erledigt) / e.gesamt}%"></i></span>`;
  document.querySelector(".side .userbox")?.before(a);
}
