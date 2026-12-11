/**
 * Datenquelle der Baustelle: Server (API) oder Offline-Demo (Referenzszenario, nur im Speicher).
 * Beide liefern dieselbe Struktur (@voss/core Baustelle); die Fristen rechnet die Oberfläche selbst.
 */
import {
  demoBaustelle, plusKalendertage, pruefeTagebuch,
  type Baustelle, type FotoRef, type Mangel, type MangelStatus, type Tagebucheintrag, type Termin, type Werkvertrag
} from "@voss/core";
import { api, type Ich } from "../api";
import { tr } from "../i18n";

export type NeuerEintrag = Omit<Tagebucheintrag, "id" | "verfasser" | "erstellt_am" | "nachtraege">;
export type NeuerMangel = Pick<Mangel, "bkp" | "titel" | "beschreibung" | "ort" | "quelle" | "schwere" | "entdeckt_am" | "frist" | "fotos"> & { geruegt_am?: string };
export type NeuerTermin = Pick<Termin, "titel" | "datum" | "art" | "bkp" | "notiz">;
export interface MangelAenderung { status?: MangelStatus; frist?: string; geruegt_am?: string; notiz?: string }

export interface Quelle {
  demo: boolean;
  /** Darf Tagebuch, Mängel, Fotos und Termine erfassen */
  erfassen: boolean;
  /** Darf Werkverträge, Vollendung, Abnahme und das Abschliessen von Mängeln */
  verwalten: boolean;
  laden(): Promise<Baustelle>;
  fotoUrl(f: FotoRef): string;
  fotoHochladen(blob: Blob, titel: string, bkp?: string): Promise<FotoRef>;
  eintrag(e: NeuerEintrag): Promise<void>;
  nachtrag(id: string, text: string): Promise<void>;
  mangel(m: NeuerMangel): Promise<number>;
  mangelAendern(id: string, x: MangelAenderung): Promise<void>;
  termin(t: NeuerTermin): Promise<void>;
  terminErledigt(id: string, erledigt: boolean): Promise<void>;
  vertrag(bkp: string, v: Omit<Werkvertrag, "bkp" | "vollendungAm" | "abnahmeAm" | "abnahmeNotiz">): Promise<void>;
  vollendung(bkp: string, datum: string): Promise<void>;
  abnahme(bkp: string, datum: string, notiz: string, vorbehaltStrafe: boolean): Promise<void>;
  /** Fristen-Erinnerung sofort auslösen; liefert die Zahl gemeldeter Fristen */
  erinnern(): Promise<{ fristen: number; push: number; mails: number }>;
}

/** Demo-Inhalte (Texte des Referenzszenarios) in die gewählte Sprache; Sätze werden einzeln übersetzt */
const saetze = (s: string) => s.split(/(?<=\.) /).map(x => { const ohne = x.replace(/\.$/, ""); const u = tr(ohne); return u === ohne ? x : u + (x.endsWith(".") ? "." : ""); }).join(" ");
export function uebersetzeDemo(b: Baustelle): Baustelle {
  for (const v of b.vertraege) { v.bezeichnung = tr(v.bezeichnung); if (v.abnahmeNotiz) v.abnahmeNotiz = saetze(v.abnahmeNotiz); }
  for (const e of b.tagebuch) {
    e.arbeiten = saetze(e.arbeiten); e.besonderes = saetze(e.besonderes); e.behinderung = saetze(e.behinderung);
    e.verfasser = e.verfasser.replace("(Bauleitung)", `(${tr("Bauleitung")})`);
    for (const f of e.fotos) f.titel = tr(f.titel);
    for (const n of e.nachtraege) { n.text = saetze(n.text); n.verfasser = n.verfasser.replace("(Bauleitung)", `(${tr("Bauleitung")})`); }
  }
  for (const m of b.maengel) { m.titel = tr(m.titel); m.beschreibung = tr(m.beschreibung); m.ort = tr(m.ort); for (const n of m.verlauf) n.text = saetze(n.text); for (const f of m.fotos) f.titel = tr(f.titel); }
  for (const t of b.termine) { t.titel = tr(t.titel); t.notiz = tr(t.notiz); }
  return b;
}

/* ---------- Offline-Demo ---------- */
let demoDaten: Baustelle | null = null;
const demoFotos = new Map<string, string>();
const id = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`);

/** Platzhalterbild für Demo-Fotos (gezeichnet, keine echten Aufnahmen) */
export function demoFotoSvg(titel: string, bkp = ""): string {
  let h = 0; for (const c of titel + bkp) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const farben = [["#8aa1b8", "#d9cbb4"], ["#7d8f7a", "#cfd6c4"], ["#9b8f84", "#e6ddd1"], ["#6f8ca8", "#c9d6e2"], ["#a08a6c", "#e8dcc6"]][h % 5]!;
  const x = 60 + (h % 120), w = 90 + (h % 70);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${farben[1]}"/><stop offset="1" stop-color="${farben[0]}"/></linearGradient></defs>
<rect width="400" height="300" fill="url(#g)"/><rect x="0" y="210" width="400" height="90" fill="#00000022"/>
<rect x="${x}" y="70" width="${w}" height="150" fill="#ffffff55" stroke="#ffffff99" stroke-width="3"/><path d="M${x} 145h${w}M${x + w / 2} 70v150" stroke="#ffffff99" stroke-width="3"/>
<path d="M300 40v170M300 40h80M300 40l-60 0" stroke="#33333388" stroke-width="5"/><path d="M370 40v60" stroke="#33333366" stroke-width="2"/>
<rect x="12" y="258" width="${Math.min(376, 22 + titel.length * 9)}" height="30" rx="6" fill="#000000aa"/><text x="22" y="279" font-family="Inter,Arial,sans-serif" font-size="15" fill="#fff">${titel.replace(/[<&>]/g, "")}</text></svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

function demoQuelle(): Quelle {
  const d = () => (demoDaten ??= uebersetzeDemo(demoBaustelle()));
  return {
    demo: true, erfassen: true, verwalten: true,
    laden: async () => structuredClone(d()),
    fotoUrl: f => demoFotos.get(f.id) ?? demoFotoSvg(f.titel, f.bkp),
    async fotoHochladen(blob, titel, bkp) { const f = { id: id(), titel, bkp }; demoFotos.set(f.id, URL.createObjectURL(blob)); return f; },
    async eintrag(e) {
      const b = d(), f = pruefeTagebuch(e, b.stichtag);
      if (f.length) throw new Error(tr(f[0]!));
      if (b.tagebuch.some(x => x.datum === e.datum)) throw new Error(tr("Für diesen Tag gibt es schon einen Eintrag. Bitte als Nachtrag ergänzen."));
      b.tagebuch.push({ ...e, id: id(), verfasser: tr("Sie (Demo)"), erstellt_am: new Date().toISOString(), nachtraege: [] });
    },
    async nachtrag(eid, text) { d().tagebuch.find(x => x.id === eid)?.nachtraege.push({ text, verfasser: tr("Sie (Demo)"), zeit: new Date().toISOString() }); },
    async mangel(m) {
      const b = d(), nr = Math.max(0, ...b.maengel.map(x => x.nr)) + 1;
      b.maengel.push({ ...m, id: id(), nr, status: "offen", verlauf: [{ text: tr("Erfasst"), verfasser: tr("Sie (Demo)"), zeit: new Date().toISOString() }] });
      return nr;
    },
    async mangelAendern(mid, x) {
      const b = d(), m = b.maengel.find(y => y.id === mid); if (!m) return;
      if (x.status) { m.status = x.status; if (x.status === "behoben") m.behoben_am = b.stichtag; if (x.status === "erledigt") m.erledigt_am = b.stichtag; if (x.status === "offen") m.behoben_am = undefined; }
      if (x.frist) m.frist = x.frist;
      if (x.geruegt_am) m.geruegt_am = x.geruegt_am;
      m.verlauf.push({ text: [x.status && tr(STATUS_TEXT[x.status]), x.frist && tr("Neue Frist: {d}", { d: x.frist.split("-").reverse().join(".") }), x.geruegt_am && tr("Gerügt"), x.notiz].filter(Boolean).join(" · "), verfasser: tr("Sie (Demo)"), zeit: new Date().toISOString() });
    },
    async termin(t) { d().termine.push({ ...t, id: id(), erledigt: false }); },
    async terminErledigt(tid, erledigt) { const t = d().termine.find(x => x.id === tid); if (t) t.erledigt = erledigt; },
    async vertrag(bkp, v) { const b = d(), alt = b.vertraege.find(x => x.bkp === bkp); if (alt) Object.assign(alt, v); else b.vertraege.push({ ...v, bkp }); },
    async vollendung(bkp, datum) { const v = d().vertraege.find(x => x.bkp === bkp); if (v) v.vollendungAm = datum; },
    async abnahme(bkp, datum, notiz, vorbehalt) { const v = d().vertraege.find(x => x.bkp === bkp); if (v) { v.abnahmeAm = datum; v.vollendungAm ??= datum; v.abnahmeNotiz = vorbehalt ? `${notiz}${notiz ? " · " : ""}${tr("Vorbehalt Konventionalstrafe angebracht.")}` : notiz; } },
    async erinnern() { return { fristen: 0, push: 0, mails: 0 }; }
  };
}

export const STATUS_TEXT: Record<MangelStatus, string> = { offen: "Offen", behoben: "Behoben gemeldet", erledigt: "Erledigt", bestritten: "Bestritten" };

/* ---------- Server ---------- */
function serverQuelle(ich: Ich, pid: string): Quelle {
  const u = (p = "") => `/api/projekte/${pid}/baustelle${p}`;
  return {
    demo: false, erfassen: ich.rechte.importieren, verwalten: ich.rechte.projekte,
    async laden() { const b = await api<Baustelle>("GET", u()); return ich.mandant.demo ? uebersetzeDemo(b) : b; },
    fotoUrl: f => (/^[0-9a-f-]{36}$/.test(f.id) ? u(`/fotos/${f.id}`) : demoFotoSvg(f.titel, f.bkp)),
    async fotoHochladen(blob, titel, bkp) {
      const daten = await new Promise<string>((ok, nein) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => nein(r.error); r.readAsDataURL(blob); });
      return api<FotoRef>("POST", u("/fotos"), { titel, bkp, mime: blob.type, daten });
    },
    async eintrag(e) { await api("POST", u("/tagebuch"), e); },
    async nachtrag(id, text) { await api("POST", u(`/tagebuch/${id}/nachtrag`), { text }); },
    async mangel(m) { return (await api<{ nr: number }>("POST", u("/maengel"), m)).nr; },
    async mangelAendern(id, x) { await api("PATCH", u(`/maengel/${id}`), x); },
    async termin(t) { await api("POST", u("/termine"), t); },
    async terminErledigt(id, erledigt) { await api("PATCH", u(`/termine/${id}`), { erledigt }); },
    async vertrag(bkp, v) { await api("PUT", u(`/vertraege/${encodeURIComponent(bkp)}`), v); },
    async vollendung(bkp, datum) { await api("POST", u(`/vertraege/${encodeURIComponent(bkp)}/vollendung`), { datum }); },
    async abnahme(bkp, datum, notiz, vorbehaltStrafe) { await api("POST", u(`/vertraege/${encodeURIComponent(bkp)}/abnahme`), { datum, notiz, vorbehaltStrafe }); },
    erinnern: () => api("POST", u("/fristen/erinnern"))
  };
}

export function erstelleQuelle(ich?: Ich, pid?: string): Quelle {
  return ich && pid ? serverQuelle(ich, pid) : demoQuelle();
}

/** Foto vom Handy verkleinern (längste Seite 1600 px, JPEG): spart Datenvolumen auf der Baustelle */
export async function verkleinere(datei: File, max = 1600): Promise<Blob> {
  const bild = await createImageBitmap(datei).catch(() => null);
  if (!bild) throw new Error(tr("Datei ist kein gültiges Bild"));
  const f = Math.min(1, max / Math.max(bild.width, bild.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bild.width * f); c.height = Math.round(bild.height * f);
  c.getContext("2d")!.drawImage(bild, 0, 0, c.width, c.height);
  bild.close?.();
  return new Promise((ok, nein) => c.toBlob(b => (b ? ok(b) : nein(new Error(tr("Foto konnte nicht verarbeitet werden")))), "image/jpeg", 0.82));
}

export const vorschlagFrist = (von: string, tage = 14) => plusKalendertage(von, tage);
