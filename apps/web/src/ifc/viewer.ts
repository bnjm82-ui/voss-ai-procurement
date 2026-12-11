/**
 * IFC-Viewer im Gebäudemodell: lädt eine eigene IFC-Datei (oder das Beispielmodell), zeigt sie in 3D
 * und verknüpft die Bauteile mit den BKP-Paketen des Projekts. Die Datei wird nur im Browser gelesen
 * und nie hochgeladen.
 */
import * as THREE from "three";
import { IfcAPI } from "web-ifc";
import wasmUrl from "web-ifc/web-ifc.wasm?url";
import { esc } from "../ui";
import { loc, tr } from "../i18n";
import { analysiere, jeBkp, typText, type Bauteil, type BkpGruppe, type Herkunft } from "./analyse";

interface Paket { k: string; n: string; q: string; }
const pakete = (): Paket[] => ((window as any).VD?.P ?? []) as Paket[];
const ZUORDNUNG = "voss.ifc.zuordnung";
const ladeZuordnung = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(ZUORDNUNG) ?? "{}"); } catch { return {}; } };
const HERKUNFT_DE: Record<Herkunft, [string, string]> = {
  klassifikation: ["Klassifikation", "BKP-Klassifikation im Modell"], merkmal: ["Merkmal", "Merkmal „BKP“ im Modell"],
  eigene: ["eigene Zuordnung", "von Ihnen je Bauteiltyp zugeordnet"], regel: ["Vorschlag", "aus dem Bauteiltyp abgeleitet, bitte prüfen"], keine: ["offen", "keine Zuordnung"]
};
const HERKUNFT = new Proxy(HERKUNFT_DE, { get: (o, k) => { const v = o[k as Herkunft]; return v ? [tr(v[0]), tr(v[1])] : v; } }) as Record<Herkunft, [string, string]>;
const FARBEN = ["#ff6a13", "#2f6fde", "#0b7a75", "#8a5a2b", "#7a3e9d", "#c0392b", "#5b7894", "#b58a00", "#2e8b57", "#d9468f", "#4b5563", "#00838f"];
const farbe = (bkp: string | null) => { if (!bkp) return "#9ca3af"; let h = 0; for (const c of bkp) h = (h * 31 + c.charCodeAt(0)) >>> 0; return FARBEN[h % FARBEN.length]!; };
const zahl = (n: number, d = 0) => n.toLocaleString(loc(), { maximumFractionDigits: d, minimumFractionDigits: d });

/* ---------- Zustand (bleibt beim Wechsel der Ansicht erhalten) ---------- */
let api: IfcAPI | null = null;
let modell = -1;
let datei = "";
let bauteile: Bauteil[] = [];
let gruppen: BkpGruppe[] = [];
let gewaehlt: string | null = null;     // hervorgehobenes BKP
let auswahl: number | null = null;      // angeklicktes Bauteil
let bkpFarben = true;
const netze = new Map<number, THREE.Mesh[]>();
const original = new Map<THREE.Mesh, { c: THREE.Color; o: number }>();
let R: { ren: THREE.WebGLRenderer; sc: THREE.Scene; cam: THREE.PerspectiveCamera; wurzel: THREE.Group; host: HTMLElement; yaw: number; pitch: number; dist: number; mitte: THREE.Vector3 } | null = null;
let host3d: HTMLElement | null = null, seite: HTMLElement | null = null;

async function ifcApi(): Promise<IfcAPI> {
  if (api) return api;
  const a = new IfcAPI();
  // Einzelner Thread: braucht keine besonderen Server-Header (SharedArrayBuffer)
  await a.Init(() => wasmUrl, true);
  return (api = a);
}

export async function oeffne(daten: Uint8Array, name: string) {
  const a = await ifcApi();
  if (modell >= 0) { a.CloseModel(modell); modell = -1; }
  modell = a.OpenModel(daten, { COORDINATE_TO_ORIGIN: true });
  datei = name; gewaehlt = null; auswahl = null;
  (window as any).VIFC_OFFEN = true; // Kostenschätzung kann das Modell übernehmen
  baueSzene(a);
  neuAnalysieren();
}

function neuAnalysieren() {
  if (!api || modell < 0) return;
  bauteile = analysiere(api, modell, ladeZuordnung());
  gruppen = jeBkp(bauteile);
  faerbe(); zeichneSeite();
}

function baueSzene(a: IfcAPI) {
  if (!host3d) return;
  netze.clear(); original.clear();
  if (!R) baueSzeneLeer();
  const R0 = R!;
  const W = R0.wurzel;
  while (W.children.length) { const c = W.children.pop() as THREE.Mesh; c.geometry?.dispose(); (c.material as THREE.Material)?.dispose?.(); }
  a.StreamAllMeshes(modell, m => {
    const liste: THREE.Mesh[] = [];
    for (let i = 0; i < m.geometries.size(); i++) {
      const pg = m.geometries.get(i);
      const g = a.GetGeometry(modell, pg.geometryExpressID);
      const v = a.GetVertexArray(g.GetVertexData(), g.GetVertexDataSize());
      const idx = a.GetIndexArray(g.GetIndexData(), g.GetIndexDataSize());
      g.delete();
      if (!idx.length) continue;
      const pos = new Float32Array(v.length / 2), nor = new Float32Array(v.length / 2);
      for (let k = 0, j = 0; k < v.length; k += 6, j += 3) { pos[j] = v[k]!; pos[j + 1] = v[k + 1]!; pos[j + 2] = v[k + 2]!; nor[j] = v[k + 3]!; nor[j + 1] = v[k + 4]!; nor[j + 2] = v[k + 5]!; }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
      geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
      const c = new THREE.Color(pg.color.x, pg.color.y, pg.color.z), o = pg.color.w;
      const mat = new THREE.MeshLambertMaterial({ color: c.clone(), transparent: o < 1, opacity: o, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.fromArray(pg.flatTransformation);
      mesh.userData.id = m.expressID;
      original.set(mesh, { c, o });
      W.add(mesh); liste.push(mesh);
    }
    netze.set(m.expressID, liste);
  });
  W.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(W), gr = box.getSize(new THREE.Vector3());
  R0.mitte = box.getCenter(new THREE.Vector3());
  R0.dist = Math.max(gr.x, gr.y, gr.z, 5) * 2.2;
  zeichne();
}

function faerbe() {
  for (const [id, L] of netze) {
    const b = bauteile.find(x => x.id === id);
    const an = !gewaehlt || (b?.bkp ?? "–") === gewaehlt;
    for (const m of L) {
      const mat = m.material as THREE.MeshLambertMaterial, o = original.get(m)!;
      mat.color.set(bkpFarben ? farbe(b?.bkp ?? null) : o.c);
      if (auswahl === id) mat.color.set("#ffd400");
      const op = an ? (bkpFarben ? Math.max(o.o, 0.85) : o.o) : 0.08;
      mat.opacity = op; mat.transparent = op < 1; mat.depthWrite = op >= 0.5; mat.needsUpdate = true;
    }
  }
  zeichne();
}

function zeichne() {
  if (!R || !host3d || !host3d.isConnected) return;
  const w = host3d.clientWidth, h = host3d.clientHeight; if (!w) return;
  R.ren.setSize(w, h, false); R.ren.domElement.style.width = "100%"; R.ren.domElement.style.height = "100%";
  R.cam.aspect = w / h; R.cam.updateProjectionMatrix();
  const c = R.mitte;
  R.cam.position.set(c.x + R.dist * Math.cos(R.pitch) * Math.sin(R.yaw), c.y + R.dist * Math.sin(R.pitch), c.z + R.dist * Math.cos(R.pitch) * Math.cos(R.yaw));
  R.cam.lookAt(c);
  R.ren.render(R.sc, R.cam);
}

function bedienung(dom: HTMLCanvasElement) {
  let zug: [number, number] | null = null, bewegt = 0;
  dom.addEventListener("pointerdown", e => { zug = [e.clientX, e.clientY]; bewegt = 0; dom.setPointerCapture(e.pointerId); });
  dom.addEventListener("pointermove", e => {
    if (!zug || !R) return;
    bewegt += Math.abs(e.clientX - zug[0]) + Math.abs(e.clientY - zug[1]);
    R.yaw -= (e.clientX - zug[0]) * 0.008; R.pitch = Math.max(-0.2, Math.min(1.5, R.pitch + (e.clientY - zug[1]) * 0.006)); zug = [e.clientX, e.clientY]; zeichne();
  });
  dom.addEventListener("pointerup", e => {
    zug = null;
    if (bewegt > 4 || !R) return;
    // Klick ohne Ziehen: Bauteil wählen
    const r = dom.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), R.cam);
    const treffer = ray.intersectObjects(R.wurzel.children, false).find(t => ((t.object as THREE.Mesh).material as THREE.Material).opacity > 0.3);
    auswahl = treffer ? (treffer.object.userData.id as number) : null;
    faerbe(); zeichneSeite();
  });
  dom.addEventListener("wheel", e => { e.preventDefault(); if (!R) return; R.dist = Math.max(2, Math.min(2000, R.dist * (e.deltaY > 0 ? 1.08 : 0.93))); zeichne(); }, { passive: false });
}

/* ---------- Seitenleiste ---------- */
function zeichneSeite() {
  if (!seite || !seite.isConnected) return;
  const P = pakete(), paket = (k: string) => P.find(p => p.k === k);
  if (!bauteile.length) {
    seite.innerHTML = `<h3>${tr("Eigenes IFC-Modell")}</h3><p class="sub">${tr("IFC 2x3 oder IFC 4 aus Revit, ArchiCAD, Allplan, Vectorworks usw.")}</p>
      <p>${tr("Die Bauteile werden den BKP-Paketen zugeordnet: zuerst über eine BKP-Klassifikation im Modell, dann über ein Merkmal „BKP“, sonst als Vorschlag nach Bauteiltyp.")}</p>
      <p class="muted">${tr("Die Datei wird nur in diesem Browser gelesen und nicht hochgeladen.")}</p>`;
    return;
  }
  const b = auswahl != null ? bauteile.find(x => x.id === auswahl) : null;
  const offen = bauteile.filter(x => x.herkunft === "keine" || x.herkunft === "regel" || x.herkunft === "eigene");
  const typen = [...new Set(offen.map(x => x.typ))].sort();
  const zuord = ladeZuordnung();
  const mengeText = (g: BkpGruppe) => [g.flaeche ? `${zahl(g.flaeche)} m²` : "", g.volumen ? `${zahl(g.volumen, 1)} m³` : "", g.laenge && !g.flaeche ? `${zahl(g.laenge)} m` : ""].filter(Boolean).join(" · ") || tr("{n} Stk", { n: g.anzahl });
  seite.innerHTML = `<h3>${esc(datei)}</h3><p class="sub">${tr("{n} Bauteile", { n: bauteile.length })} · ${tr("{n} BKP-Pakete", { n: gruppen.filter(g => g.bkp !== "–").length })}</p>
    <label class="sw" style="margin:4px 0 10px"><input type="checkbox" id="ifcfarben" ${bkpFarben ? "checked" : ""}> ${tr("Farben nach BKP")}</label>
    ${b ? `<div class="card" style="padding:12px;margin-bottom:12px;background:var(--s2)"><b>${esc(b.name || typText(b.typ))}</b><div class="info" style="margin-top:8px">
      <span>${tr("Typ")}</span><b>${esc(typText(b.typ))}${b.predefined && b.predefined !== "NOTDEFINED" ? ` (${esc(b.predefined.toLowerCase())})` : ""}</b>${b.objektTyp ? `<span>${tr("Aufbau")}</span><b>${esc(b.objektTyp)}</b>` : ""}
      <span>${tr("BKP")}</span><b>${b.bkp ? `${esc(b.bkp)} ${esc(paket(b.bkp)?.n ?? "")}` : "–"}</b><span>${tr("Zuordnung")}</span><b title="${esc(HERKUNFT[b.herkunft][1])}">${HERKUNFT[b.herkunft][0]}</b>
      ${b.flaeche ? `<span>${tr("Fläche")}</span><b>${zahl(b.flaeche, 1)} m²</b>` : ""}${b.volumen ? `<span>${tr("Volumen")}</span><b>${zahl(b.volumen, 2)} m³</b>` : ""}<span>GUID</span><b style="font-size:11px">${esc(b.globalId)}</b></div></div>` : ""}
    <div class="tbl"><table><thead><tr><th>${tr("BKP")}</th><th>${tr("Paket · Menge im Modell")}</th></tr></thead><tbody>
    ${gruppen.map(g => { const p = g.bkp !== "–" ? paket(g.bkp) : undefined; return `<tr class="click${gewaehlt === g.bkp ? " on" : ""}" data-ifcbkp="${esc(g.bkp)}" title="${esc(g.herkunft.map(h => HERKUNFT[h][1]).join(", "))}">
      <td class="nw"><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${farbe(g.bkp === "–" ? null : g.bkp)};margin-right:6px"></i><b>${esc(g.bkp)}</b></td>
      <td>${g.bkp === "–" ? `<span class="muted">${tr("ohne Zuordnung")}</span>` : p ? esc(p.n) : `<span class="muted">${tr("nicht im Projekt")}</span>`}
        <br><small class="muted">${mengeText(g)}${g.herkunft.includes("regel") ? ` · ${tr("Vorschlag")}` : ""}${p && gewaehlt === g.bkp ? ` · ${tr("im Paket: {q}", { q: esc(p.q) })}` : ""}</small></td></tr>`; }).join("")}</tbody></table></div>
    ${gewaehlt && gewaehlt !== "–" && paket(gewaehlt) ? `<button class="btn sm pri" style="margin-top:10px" data-open="${esc(gewaehlt)}">${tr("Paket BKP {k} öffnen →", { k: esc(gewaehlt) })}</button>` : ""}
    ${typen.length ? `<details style="margin-top:14px"><summary>${tr("Zuordnung je Bauteiltyp anpassen")}</summary><p class="sub">${tr("Gilt für Bauteile ohne BKP-Klassifikation oder -Merkmal im Modell. Wird in diesem Browser gespeichert.")}</p>
      ${typen.map(t => `<label style="display:flex;gap:8px;align-items:center;margin:6px 0"><span style="flex:1">${esc(typText(t))}</span><select class="sel" data-ifctyp="${esc(t)}"><option value="">${zuord[t] ? tr("Vorschlag verwenden") : tr("Vorschlag")}</option>
        ${P.map(p => `<option value="${esc(p.k)}" ${zuord[t] === p.k ? "selected" : ""}>${esc(p.k)} ${esc(p.n)}</option>`).join("")}</select></label>`).join("")}</details>` : ""}
    <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap"><label class="btn sm">${tr("Andere IFC-Datei")}<input type="file" accept=".ifc" hidden data-ifcdatei></label></div>`;
  seite.querySelector<HTMLInputElement>("#ifcfarben")?.addEventListener("change", e => { bkpFarben = (e.target as HTMLInputElement).checked; faerbe(); });
  seite.querySelectorAll<HTMLElement>("[data-ifcbkp]").forEach(r => r.addEventListener("click", () => { gewaehlt = gewaehlt === r.dataset.ifcbkp ? null : r.dataset.ifcbkp!; auswahl = null; faerbe(); zeichneSeite(); }));
  seite.querySelectorAll<HTMLSelectElement>("[data-ifctyp]").forEach(s => s.addEventListener("change", () => {
    const z = ladeZuordnung(); if (s.value) z[s.dataset.ifctyp!] = s.value; else delete z[s.dataset.ifctyp!];
    localStorage.setItem(ZUORDNUNG, JSON.stringify(z)); neuAnalysieren();
  }));
  bindeDatei(seite);
}

function bindeDatei(root: HTMLElement) {
  root.querySelectorAll<HTMLInputElement>("[data-ifcdatei]").forEach(i => i.addEventListener("change", () => { const f = i.files?.[0]; if (f) ladeDatei(f); }));
  root.querySelectorAll<HTMLElement>("[data-ifcbeispiel]").forEach(b => b.addEventListener("click", ladeBeispiel));
}

async function mitStatus(text: string, fn: () => Promise<void>) {
  const st = host3d?.querySelector<HTMLElement>(".ifc-status");
  if (st) st.textContent = text;
  host3d?.classList.add("laedt");
  try { await fn(); }
  catch (e) { if (host3d) host3d.innerHTML = `<div class="ifc-leer"><p class="rechte-hinweis">${tr("Die Datei konnte nicht gelesen werden: {f}", { f: esc((e as Error).message) })}</p>${leerKnoepfe()}</div>`; if (host3d) bindeDatei(host3d); }
  finally { host3d?.classList.remove("laedt"); }
}

async function ladeDatei(f: File) {
  if (f.size > 300 * 1024 * 1024) { alertHinweis(tr("Die Datei ist grösser als 300 MB.")); return; }
  await mitStatus(tr("{d} wird gelesen …", { d: f.name }), async () => { vorbereiten(); await oeffne(new Uint8Array(await f.arrayBuffer()), f.name); });
}
async function ladeBeispiel() {
  await mitStatus(tr("Beispielmodell wird geladen …"), async () => {
    const r = await fetch(new URL("ifc/beispiel.ifc", document.baseURI).toString());
    if (!r.ok) throw new Error(tr("Beispielmodell nicht gefunden ({s})", { s: r.status }));
    vorbereiten(); await oeffne(new Uint8Array(await r.arrayBuffer()), tr("Beispielmodell (fiktiv)"));
  });
}
function alertHinweis(t: string) { const st = host3d?.querySelector<HTMLElement>(".ifc-status"); if (st) st.textContent = t; }

const leerKnoepfe = () => `<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center"><label class="btn pri">${tr("IFC-Datei öffnen")}<input type="file" accept=".ifc" hidden data-ifcdatei></label><button class="btn" data-ifcbeispiel>${tr("Beispielmodell laden")}</button></div>`;

/** Leinwand einsetzen (beim ersten Laden oder nach einem Fehler) */
function vorbereiten() {
  if (!host3d) return;
  if (R) { R.host = host3d; if (!host3d.contains(R.ren.domElement)) { host3d.innerHTML = ""; host3d.appendChild(R.ren.domElement); } return; }
  host3d.innerHTML = "";
  baueLeinwand();
}
function baueLeinwand() {
  if (!host3d) return;
  if (!R) baueSzeneLeer();
  host3d.appendChild(R!.ren.domElement);
  bedienung(R!.ren.domElement);
}
function baueSzeneLeer() {
  const ren = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  ren.setPixelRatio(Math.min(2, devicePixelRatio));
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xffffff, 0x6b6f80, 0.9));
  const dl = new THREE.DirectionalLight(0xffffff, 0.55); dl.position.set(-30, 60, 45); sc.add(dl);
  R = { ren, sc, cam: new THREE.PerspectiveCamera(32, 1, 0.1, 5000), wurzel: new THREE.Group(), host: host3d!, yaw: -0.7, pitch: 0.5, dist: 50, mitte: new THREE.Vector3() };
  sc.add(R.wurzel);
}

/** Einstieg aus der Ansicht „Gebäudemodell“, Reiter „Eigenes IFC“ */
export function mount(h: HTMLElement, s: HTMLElement) {
  host3d = h; seite = s;
  if (bauteile.length && R) {
    h.innerHTML = ""; h.appendChild(R.ren.domElement); R.host = h;
    new ResizeObserver(() => zeichne()).observe(h);
    zeichneSeite(); zeichne();
    return;
  }
  h.innerHTML = `<div class="ifc-leer"><p><b>${tr("Eigenes Gebäudemodell öffnen")}</b></p><p class="muted">${tr("IFC-Datei hier ablegen oder wählen. Ohne eigene Datei zeigt das Beispielmodell, wie die Zuordnung funktioniert.")}</p>${leerKnoepfe()}<p class="ifc-status muted"></p></div>`;
  h.addEventListener("dragover", e => { e.preventDefault(); h.classList.add("hover"); });
  h.addEventListener("dragleave", () => h.classList.remove("hover"));
  h.addEventListener("drop", e => { e.preventDefault(); h.classList.remove("hover"); const f = e.dataTransfer?.files[0]; if (f) ladeDatei(f); });
  new ResizeObserver(() => zeichne()).observe(h);
  bindeDatei(h);
  zeichneSeite();
}

/** Für die Kostenschätzung nach eBKP-H: das im Viewer geöffnete Modell (oder null) */
export const offenesModell = (): { datei: string; bauteile: Bauteil[] } | null => (bauteile.length ? { datei, bauteile } : null);

/** Liest die Bauteile einer IFC-Datei ohne 3D-Ansicht (Kostenschätzung). Die Datei bleibt im Browser. */
export async function liesBauteile(daten: Uint8Array): Promise<Bauteil[]> {
  const a = await ifcApi();
  const m = a.OpenModel(daten, { COORDINATE_TO_ORIGIN: true });
  try { return analysiere(a, m, ladeZuordnung()); } finally { a.CloseModel(m); }
}
