/**
 * Start der App. Mit Server: Anmeldung, Projektdaten aus der API, Freigaben und Regelwerk werden gespeichert.
 * Ohne Server (z. B. statische Vorführung): Offline-Demo mit dem fiktiven Referenzszenario wie in Cockpit 2.0.
 */
import * as THREE from "three";
import { REFERENZSZENARIO, type EingelesenesAngebot, type Szenario } from "@voss/core";
import { api, ApiFehler, type Ich } from "./api";
import { createEngine } from "./bridge/engine";
import { createServerStore, type ServerPruefung } from "./bridge/server-store";
import { createStore } from "./bridge/store";
import { desktopStart, istDesktop } from "./desktop";
import { pflichtSchritte } from "./konto";
import { anmelden } from "./login";
import { verbinde, type EntscheidServer } from "./integration";
import type { AngebotServer, AnalyseServer } from "./angebote";
import { ico } from "./cockpit/icons";
import { installiere as installiereAbwicklung } from "./abwicklung";
import { ersterStart, waehleProjekt, type ProjektKurz } from "./projekte";
import { uebersetzeSzenario } from "./i18n/szenario";
import { installiereIfc } from "./ifc";
import { einrichtungEigenstaendig } from "./kundenalltag/einrichtung";
import { installiere as installierePruefung } from "./bieterpruefung";

const w = window as unknown as Record<string, unknown>;

async function ladeAnsichten(ich?: Ich) {
  // Reihenfolge wie in Cockpit 2.0; die Ansichten lesen beim Laden die globalen Objekte
  await import("./legacy/bim.js");
  installiereIfc();
  await import("./legacy/i18n.js");
  installierePruefung(ich);
  await import("./legacy/views.js");
  (await import("./cockpit")).installiere();
  (await import("./planung")).installiere(ich);
  const handy = await import("./handy");
  handy.installiere(ich);
  installiereAbwicklung();
  (await import("./abschluss")).installiere();
  // Als Handy-App gestartet: direkt in die Freigaben
  if (handy.startInFreigaben()) w.VSTART = "freigaben";
  await import("./legacy/app.js");
}

async function serverErreichbar(): Promise<boolean> {
  try { const r = await fetch("/api/health", { credentials: "same-origin" }); return r.ok && (await r.json()).ok === true; }
  catch { return false; }
}

export async function starte() {
  w.THREE = THREE;
  w.VICO = ico;
  // Desktop-App: Startseite mit Serverwahl; mit Server lädt das Fenster die gehostete App direkt
  if (istDesktop() && !desktopStart()) return;
  if (istDesktop() || !(await serverErreichbar())) {
    const VD = uebersetzeSzenario(structuredClone(REFERENZSZENARIO)), store = createStore();
    Object.assign(w, { VD, VSTORE: store, VE: createEngine(VD, store) });
    document.body.classList.add("offline");
    // Öffentliche Vorschau ohne Server: ohne Adresse startet die Landingpage; die Desktop-App öffnet direkt das Cockpit
    // Als Handy-App vom Home-Bildschirm gestartet: wie die Desktop-App direkt ins Cockpit
    const alsApp = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    if (!istDesktop() && !alsApp) w.VSTART = "landing";
    await ladeAnsichten();
    return;
  }

  let ich: Ich;
  try { ich = await api<Ich>("GET", "/api/auth/me"); }
  catch (e) {
    if (!(e instanceof ApiFehler) || e.status !== 401) throw e;
    await anmelden();
    ich = await api<Ich>("GET", "/api/auth/me");
  }
  if (!pflichtSchritte(ich)) return;
  const projekte = await api<ProjektKurz[]>("GET", "/api/projekte");
  // Neue Firma ohne Projekt: die Administration startet mit der geführten Einrichtung
  if (!projekte.length) { if (ich.rechte.benutzer) einrichtungEigenstaendig(ich); else ersterStart(ich); return; }
  const projekt = waehleProjekt(projekte), pid = projekt.id;
  const d = await api<{ projekt: Szenario["projekt"] & { id: string }; regelwerk: { A: number; B: number; regeln: Record<string, boolean> }; P: Szenario["P"]; LV: Szenario["LV"]; BIETER: Szenario["BIETER"]; entscheide: EntscheidServer[]; angebote: AngebotServer[]; analysen: AnalyseServer[]; ki: { aktiv: boolean }; pruefung?: ServerPruefung }>("GET", `/api/projekte/${pid}/cockpit`);
  if (!d.P.length) { ersterStart(ich, projekt, projekte); return; }
  const VD: Szenario = { projekt: { ...d.projekt, fiktiv: ich.mandant.demo }, schwellen: { ...REFERENZSZENARIO.schwellen }, P: d.P, LV: d.LV, BIETER: d.BIETER };
  const angebote: Record<string, EingelesenesAngebot[]> = {};
  for (const a of d.angebote) (angebote[a.bkp] ??= []).push({ ...a.daten, id: a.id, bieter: a.bieter_name });
  const store = createServerStore(VD, ich, pid, angebote, d.pruefung);
  w.VICH = ich;
  const VE = createEngine(VD, store);
  Object.assign(VE.state, { A: d.regelwerk.A, B: d.regelwerk.B });
  Object.assign(VE.state.regeln, d.regelwerk.regeln);
  Object.assign(w, { VD, VSTORE: store, VE, VPROJEKT: pid });
  await ladeAnsichten(ich);
  verbinde({ ich, projekte, projektId: pid, entscheide: d.entscheide, angebote: d.angebote, analysen: d.analysen, kiAktiv: d.ki.aktiv });
}
