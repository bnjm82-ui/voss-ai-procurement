/**
 * Daten für Nachhaltigkeit und Übergabe: im Firmenbetrieb vom Server (mit Version gegen gleichzeitiges Überschreiben),
 * in der Offline-Demo im Browser (localStorage). Dokumente bleiben in der Offline-Demo nur bis zum Neuladen.
 */
import {
  demoNachhaltigkeit, demoUebergabe, leereUebergabe, standardNachhaltigkeit, startDatum,
  type NachhaltigkeitDaten, type Szenario, type UebergabeDaten
} from "@voss/core";
import { api, type Ich } from "../api";

export interface Dokument { id: string; unterlage: string; dateiname: string; mime: string; groesse: number; sha256: string; erstellt_am: string; benutzer?: string; }
interface Antwort { nachhaltigkeit: { daten: NachhaltigkeitDaten; version: number } | null; uebergabe: { daten: UebergabeDaten; version: number } | null; dokumente: Dokument[]; dokument_max: number; }

const g = () => window as any;
export const ich = (): Ich | null => g().VICH ?? null;
export const projektId = (): string | null => g().VPROJEKT ?? null;
export const VD = (): Szenario => g().VD;
export const server = () => !!(ich() && projektId());
/** Demo-Daten zeigen: Offline-Demo oder Demo-Mandant */
export const demo = () => !server() || !!ich()?.mandant.demo;
export const darf = {
  bearbeiten: () => !server() || !!ich()?.rechte.importieren,
  loeschen: () => !server() || !!ich()?.rechte.projekte,
  /** Schlussabrechnung bis Schwelle B: Einkaufsleitung oder Geschäftsleitung */
  freigeben: (gl: boolean) => !server() || (gl ? ich()?.rolle === "geschaeftsleitung" : ["einkaufsleitung", "geschaeftsleitung"].includes(ich()?.rolle ?? "")),
  uebergeben: () => !server() || ich()?.rolle === "geschaeftsleitung"
};

const LOKAL = "voss.abschluss.v1";
const zustand = {
  geladen: false,
  n: null as NachhaltigkeitDaten | null, nV: 0,
  u: null as UebergabeDaten | null, uV: 0,
  dokumente: [] as Dokument[], max: 3 * 1024 * 1024,
  /** Offline-Demo: Dateien im Speicher */
  dateien: new Map<string, Blob>()
};

const gf = () => VD().projekt.gf || 0;
const start = () => startDatum(String(VD().projekt.start ?? ""));
const nStandard = () => (demo() ? demoNachhaltigkeit(gf()) : standardNachhaltigkeit(gf()));
const uStandard = () => (demo() ? demoUebergabe(VD().P, start()) : leereUebergabe());

function lokal(): { n?: NachhaltigkeitDaten; u?: UebergabeDaten } {
  try { return JSON.parse(localStorage.getItem(LOKAL) || "{}"); } catch { return {}; }
}
function speichereLokal() {
  try { localStorage.setItem(LOKAL, JSON.stringify({ n: zustand.n, u: zustand.u })); } catch { /* Speicher voll oder gesperrt */ }
}

export async function lade(neu = false) {
  if (zustand.geladen && !neu) return zustand;
  if (server()) {
    const r = await api<Antwort>("GET", `/api/projekte/${projektId()}/abschluss`);
    zustand.n = r.nachhaltigkeit?.daten ?? nStandard(); zustand.nV = r.nachhaltigkeit?.version ?? 0;
    zustand.u = r.uebergabe?.daten ?? uStandard(); zustand.uV = r.uebergabe?.version ?? 0;
    zustand.dokumente = r.dokumente; zustand.max = r.dokument_max;
  } else {
    const l = lokal();
    zustand.n = l.n ?? nStandard();
    zustand.u = l.u ?? uStandard();
  }
  // Neue Labels oder fehlende Felder aus älteren Ständen ergänzen
  const std = standardNachhaltigkeit(gf());
  zustand.n = { ...std, ...zustand.n, betrieb: { ...std.betrieb, ...zustand.n.betrieb }, nachweise: { ...std.nachweise, ...zustand.n.nachweise } };
  zustand.geladen = true;
  return zustand;
}
export const nachhaltigkeit = () => zustand.n!;
export const uebergabe = () => zustand.u!;
export const dokumente = () => zustand.dokumente;
export const dokumentMax = () => zustand.max;

/** Änderung sofort anzeigen, gespeichert wird kurz danach */
export const merkeNachhaltigkeit = (d: NachhaltigkeitDaten) => { zustand.n = d; };
export const merkeUebergabe = (d: UebergabeDaten) => { zustand.u = d; };
export async function speichereNachhaltigkeit(d: NachhaltigkeitDaten) {
  zustand.n = d;
  if (!server()) return speichereLokal();
  const r = await api<{ daten: NachhaltigkeitDaten; version: number }>("PUT", `/api/projekte/${projektId()}/abschluss/nachhaltigkeit`, { daten: d, version: zustand.nV });
  zustand.n = r.daten; zustand.nV = r.version;
}
export async function speichereUebergabe(d: UebergabeDaten) {
  zustand.u = d;
  if (!server()) return speichereLokal();
  const r = await api<{ daten: UebergabeDaten; version: number }>("PUT", `/api/projekte/${projektId()}/abschluss/uebergabe`, { daten: d, version: zustand.uV });
  zustand.u = r.daten; zustand.uV = r.version;
}
const setzeU = (r: { daten: UebergabeDaten; version: number }) => { zustand.u = r.daten; zustand.uV = r.version; };

export async function gibFrei(bkp: string, wer: string) {
  const d = uebergabe();
  if (!server()) {
    d.abrechnung[bkp] = { ...d.abrechnung[bkp]!, status: "freigegeben", freigabe: { von: wer, am: new Date().toISOString() } };
    return speichereLokal();
  }
  setzeU(await api("POST", `/api/projekte/${projektId()}/schlussabrechnung/${encodeURIComponent(bkp)}/freigabe`));
}
export async function uebergib(empfaenger: string, bemerkung: string, wer: string) {
  if (!server()) {
    uebergabe().uebergeben = { am: new Date().toISOString(), von: wer, empfaenger, bemerkung };
    return speichereLokal();
  }
  setzeU(await api("POST", `/api/projekte/${projektId()}/uebergabe`, { empfaenger, bemerkung }));
}

const base64 = async (b: Blob) => {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

export async function ladeHoch(unterlage: string, datei: File) {
  if (!server()) {
    const id = crypto.randomUUID();
    zustand.dateien.set(id, datei);
    zustand.dokumente.push({ id, unterlage, dateiname: datei.name, mime: datei.type || "application/octet-stream", groesse: datei.size, sha256: "", erstellt_am: new Date().toISOString() });
    uebergabe().unterlagen[unterlage] = { status: "vorhanden", dokument: id };
    return speichereLokal();
  }
  const r = await api<{ dokument: Dokument; daten: UebergabeDaten; version: number }>("POST", `/api/projekte/${projektId()}/dokumente`,
    { unterlage, dateiname: datei.name, mime: datei.type || "application/octet-stream", inhalt: await base64(datei) });
  zustand.dokumente.push(r.dokument); setzeU(r);
}
export async function loescheDokument(id: string) {
  if (!server()) {
    zustand.dateien.delete(id);
    const d = zustand.dokumente.find(x => x.id === id);
    zustand.dokumente = zustand.dokumente.filter(x => x.id !== id);
    if (d && uebergabe().unterlagen[d.unterlage]?.dokument === id) uebergabe().unterlagen[d.unterlage] = { status: "fehlt" };
    return speichereLokal();
  }
  setzeU(await api("DELETE", `/api/projekte/${projektId()}/dokumente/${id}`));
  zustand.dokumente = zustand.dokumente.filter(x => x.id !== id);
}
/** Inhalt eines Dokuments (für Download und Dossier) */
export async function dokumentInhalt(id: string): Promise<Blob | null> {
  if (!server()) return zustand.dateien.get(id) ?? null;
  const r = await fetch(`/api/projekte/${projektId()}/dokumente/${id}`, { credentials: "same-origin" });
  return r.ok ? r.blob() : null;
}

/** Offline-Demo zurücksetzen */
export function zuruecksetzen() {
  try { localStorage.removeItem(LOKAL); } catch { /* egal */ }
  zustand.geladen = false; zustand.dokumente = []; zustand.dateien.clear();
}
