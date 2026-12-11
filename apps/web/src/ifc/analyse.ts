/**
 * Liest aus einem IFC-Modell (web-ifc) die Bauteile und ordnet sie BKP-Paketen zu.
 * Reihenfolge der Zuordnung:
 *   1. Klassifikation nach BKP (IfcClassificationReference, z. B. „BKP SN 506 500“)
 *   2. Merkmal „BKP“ in einem Merkmalssatz (Pset)
 *   3. eigene Zuordnung des Benutzers je Bauteiltyp
 *   4. Regel nach Bauteiltyp (Fenster → 221, Türen → 273 …), als Vorschlag gekennzeichnet
 * Mengen (Fläche, Volumen, Länge) kommen aus den Mengenangaben des Modells (IfcElementQuantity), sonst nur Stückzahl.
 * Läuft im Browser und in Node (Tests); die Datei verlässt das Gerät nicht.
 */
import type { IfcAPI } from "web-ifc";
import * as W from "web-ifc";
import { normEbkp } from "@voss/core";
import { tr } from "../i18n";

export type Herkunft = "klassifikation" | "merkmal" | "eigene" | "regel" | "keine";
export interface Bauteil {
  id: number;
  typ: string;        // z. B. IfcWall
  name: string;
  objektTyp: string;
  globalId: string;
  predefined: string;
  bkp: string | null;
  herkunft: Herkunft;
  flaeche: number;    // m²
  volumen: number;    // m³
  laenge: number;     // m
  /** eBKP-H-Elementgruppe aus Klassifikation oder Merkmal (z. B. „C02“), sonst null */
  ebkp: string | null;
  /** Aussenbauteil laut Merkmal IsExternal; undefined, wenn das Modell nichts sagt */
  extern?: boolean;
}
export interface BkpGruppe { bkp: string; anzahl: number; flaeche: number; volumen: number; laenge: number; herkunft: Herkunft[]; ids: number[]; }

/** ISO 10303-21-Texte dekodieren (\X2\00E4\X0\ → ä, \S\ für Latin-1) */
export function dekodiere(s: string): string {
  return s
    .replace(/\\X2\\([0-9A-F]+)\\X0\\/gi, (_, hex: string) => String.fromCodePoint(...(hex.match(/.{4}/g) ?? []).map(h => parseInt(h, 16))))
    .replace(/\\X\\([0-9A-F]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\S\\(.)/g, (_, c: string) => String.fromCharCode(c.charCodeAt(0) + 128));
}
const wert = (v: unknown): string => {
  if (v == null) return "";
  if (typeof v === "object" && "value" in (v as object)) return wert((v as { value: unknown }).value);
  return dekodiere(String(v));
};
const BKP_CODE = /^\d{1,3}(\.\d{1,3})?$/;
const normBkp = (s: string) => { const c = s.trim().replace(/^BKP\s*/i, ""); return BKP_CODE.test(c) ? c : null; };

/** Regel nach Bauteiltyp. Name und Typ helfen bei Wänden (Leichtbau → Gipser 271). */
export function regelBkp(typ: string, predefined: string, text: string): string | null {
  const t = typ.toUpperCase(), p = predefined.toUpperCase(), x = text.toLowerCase();
  if (t === "IFCWALL" || t === "IFCWALLSTANDARDCASE") return /gips|leichtbau|trockenbau|ständer|staender|partition/.test(x) || p === "PARTITIONING" ? "271" : "211";
  if (t === "IFCSLAB") return p === "ROOF" ? "224" : "211";
  if (["IFCCOLUMN", "IFCBEAM", "IFCFOOTING", "IFCPILE", "IFCMEMBER"].includes(t)) return "211";
  if (t === "IFCROOF") return "224";
  if (t === "IFCWINDOW" || t === "IFCCURTAINWALL") return "221";
  if (t === "IFCDOOR") return "273";
  if (t === "IFCCOVERING") return p === "CEILING" ? "283" : p === "CLADDING" ? "226" : p === "ROOFING" ? "224" : "281";
  if (t === "IFCSTAIR" || t === "IFCSTAIRFLIGHT" || t === "IFCRAILING") return "272";
  if (t === "IFCSHADINGDEVICE") return "228";
  if (t === "IFCSANITARYTERMINAL" || t === "IFCWASTETERMINAL") return "251";
  if (["IFCPIPESEGMENT", "IFCPIPEFITTING", "IFCVALVE"].includes(t)) return "254";
  if (["IFCDUCTSEGMENT", "IFCDUCTFITTING", "IFCAIRTERMINAL"].includes(t)) return "244";
  if (["IFCLIGHTFIXTURE", "IFCLAMP"].includes(t)) return "233";
  if (["IFCCABLESEGMENT", "IFCCABLECARRIERSEGMENT", "IFCOUTLET", "IFCSWITCHINGDEVICE"].includes(t)) return "232";
  if (["IFCFURNITURE", "IFCFURNISHINGELEMENT", "IFCSYSTEMFURNITUREELEMENT"].includes(t)) return "90";
  if (t === "IFCTRANSPORTELEMENT") return "261";
  return null;
}

/** Schöner Typname: IFCWALL → IfcWall */
const TYPNAMEN: Record<string, string> = { IFCWALL: "Wand", IFCWALLSTANDARDCASE: "Wand", IFCSLAB: "Decke / Platte", IFCWINDOW: "Fenster", IFCDOOR: "Tür", IFCCOVERING: "Belag / Bekleidung", IFCSANITARYTERMINAL: "Sanitärapparat", IFCFURNITURE: "Möbel", IFCFURNISHINGELEMENT: "Ausstattung", IFCCOLUMN: "Stütze", IFCBEAM: "Träger", IFCROOF: "Dach", IFCSTAIR: "Treppe", IFCRAILING: "Geländer", IFCCURTAINWALL: "Vorhangfassade", IFCMEMBER: "Stab", IFCFOOTING: "Fundament", IFCBUILDINGELEMENTPROXY: "Sonstiges Bauteil", IFCSHADINGDEVICE: "Sonnenschutz", IFCPIPESEGMENT: "Rohr", IFCDUCTSEGMENT: "Lüftungskanal", IFCLIGHTFIXTURE: "Leuchte", IFCOPENINGELEMENT: "Öffnung" };
export const typText = (typ: string) => { const n = TYPNAMEN[typ.toUpperCase()]; return n ? tr(n) : typ.replace(/^IFC/i, "Ifc"); };

export function analysiere(api: IfcAPI, modell: number, eigene: Record<string, string> = {}): Bauteil[] {
  const ids = (typ: number, erben = false) => { const v = api.GetLineIDsWithType(modell, typ, erben); const r: number[] = []; for (let i = 0; i < v.size(); i++) r.push(v.get(i)); return r; };
  const zeile = (id: number) => api.GetLine(modell, id, false) as Record<string, any>;
  const bezugIds = (x: unknown): number[] => (Array.isArray(x) ? x.map(o => Number((o as { value: number }).value)) : []);

  // 1. Klassifikationen
  const klass = new Map<number, string>();
  const ebkpKlass = new Map<number, string>();
  for (const r of ids(W.IFCRELASSOCIATESCLASSIFICATION)) {
    const rel = zeile(r), refId = rel.RelatingClassification?.value;
    if (!refId) continue;
    const ref = zeile(refId);
    let quelle = "";
    try { const q = ref.ReferencedSource?.value; if (q) quelle = wert(zeile(q).Name); } catch { /* ohne Quelle */ }
    const roh = wert(ref.Identification ?? ref.ItemReference);
    // eBKP-H (SN 506 511): für die Kostenschätzung nach Elementen
    if (/ebkp|506\s*511|elementbasiert/i.test(quelle) || (!quelle && !normBkp(roh) && normEbkp(roh))) {
      const e = normEbkp(roh);
      if (e) for (const o of bezugIds(rel.RelatedObjects)) ebkpKlass.set(o, e);
      continue;
    }
    if (quelle && !/bkp|506\s*500|baukostenplan/i.test(quelle)) continue; // z. B. Uniclass: nicht verwenden
    const code = normBkp(roh);
    if (code) for (const o of bezugIds(rel.RelatedObjects)) klass.set(o, code);
  }
  // 2. Merkmale und Mengen
  const merkmal = new Map<number, string>();
  const ebkpMerkmal = new Map<number, string>();
  const extern = new Map<number, boolean>();
  const mengen = new Map<number, { flaeche: number; volumen: number; laenge: number }>();
  for (const r of ids(W.IFCRELDEFINESBYPROPERTIES)) {
    const rel = zeile(r), defId = rel.RelatingPropertyDefinition?.value;
    if (!defId) continue;
    const def = zeile(defId), objekte = bezugIds(rel.RelatedObjects);
    if (def.type === W.IFCPROPERTYSET) {
      for (const pid of bezugIds(def.HasProperties)) {
        const p = zeile(pid), pn = wert(p.Name);
        if (/^isexternal$/i.test(pn)) { const v = wert(p.NominalValue).replace(/\./g, "").toUpperCase(); if (v === "T" || v === "TRUE" || v === "F" || v === "FALSE") objekte.forEach(o => extern.set(o, v[0] === "T")); continue; }
        if (/^ebkp(-?h)?([-_ ]?(nr|code))?$/i.test(pn)) { const e = normEbkp(wert(p.NominalValue)); if (e) objekte.forEach(o => ebkpMerkmal.set(o, e)); continue; }
        if (!/^(bkp|bkp[-_ ]?(nr|code|nummer))$/i.test(pn)) continue;
        const code = normBkp(wert(p.NominalValue));
        if (code) objekte.forEach(o => merkmal.set(o, code));
      }
    } else if (def.type === W.IFCELEMENTQUANTITY) {
      let fl = 0, vol = 0, len = 0, flNetto = 0, volNetto = 0;
      for (const qid of bezugIds(def.Quantities)) {
        const q = zeile(qid), nm = wert(q.Name);
        if (q.type === W.IFCQUANTITYAREA) { const v = Number(wert(q.AreaValue)) || 0; if (/^net/i.test(nm)) flNetto = Math.max(flNetto, v); else fl = Math.max(fl, v); }
        else if (q.type === W.IFCQUANTITYVOLUME) { const v = Number(wert(q.VolumeValue)) || 0; if (/^net/i.test(nm)) volNetto = Math.max(volNetto, v); else vol = Math.max(vol, v); }
        else if (q.type === W.IFCQUANTITYLENGTH && /^length$/i.test(nm)) len = Math.max(len, Number(wert(q.LengthValue)) || 0);
      }
      for (const o of objekte) {
        const m = mengen.get(o) ?? { flaeche: 0, volumen: 0, laenge: 0 };
        m.flaeche = Math.max(m.flaeche, flNetto || fl); m.volumen = Math.max(m.volumen, volNetto || vol); m.laenge = Math.max(m.laenge, len);
        mengen.set(o, m);
      }
    }
  }
  // 3. Bauteile
  const out: Bauteil[] = [];
  for (const id of ids(W.IFCELEMENT, true)) {
    const e = zeile(id);
    const typ = api.GetNameFromTypeCode(e.type).toUpperCase();
    if (["IFCOPENINGELEMENT", "IFCVIRTUALELEMENT", "IFCFEATUREELEMENTSUBTRACTION", "IFCSPACE"].includes(typ)) continue;
    const name = wert(e.Name), objektTyp = wert(e.ObjectType), predefined = wert(e.PredefinedType);
    let bkp: string | null = null, herkunft: Herkunft = "keine";
    if (klass.has(id)) { bkp = klass.get(id)!; herkunft = "klassifikation"; }
    else if (merkmal.has(id)) { bkp = merkmal.get(id)!; herkunft = "merkmal"; }
    else if (eigene[typ]) { bkp = eigene[typ]!; herkunft = "eigene"; }
    else { bkp = regelBkp(typ, predefined, `${name} ${objektTyp}`); herkunft = bkp ? "regel" : "keine"; }
    const m = mengen.get(id) ?? { flaeche: 0, volumen: 0, laenge: 0 };
    const ex = extern.get(id);
    out.push({ id, typ, name, objektTyp, globalId: wert(e.GlobalId), predefined, bkp, herkunft, ...m, ebkp: ebkpKlass.get(id) ?? ebkpMerkmal.get(id) ?? null, ...(ex === undefined ? {} : { extern: ex }) });
  }
  return out;
}

/** Fasst die Bauteile je BKP zusammen (ohne Zuordnung unter „–“) */
export function jeBkp(L: Bauteil[]): BkpGruppe[] {
  const g = new Map<string, BkpGruppe>();
  for (const b of L) {
    const k = b.bkp ?? "–";
    const x = g.get(k) ?? { bkp: k, anzahl: 0, flaeche: 0, volumen: 0, laenge: 0, herkunft: [], ids: [] };
    x.anzahl++; x.flaeche += b.flaeche; x.volumen += b.volumen; x.laenge += b.laenge; x.ids.push(b.id);
    if (!x.herkunft.includes(b.herkunft)) x.herkunft.push(b.herkunft);
    g.set(k, x);
  }
  const num = (s: string) => (s === "–" ? 1e9 : parseFloat(s));
  return [...g.values()].sort((a, b) => num(a.bkp) - num(b.bkp));
}
