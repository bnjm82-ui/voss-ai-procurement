/**
 * Karte "Angebote und KI-Analyse" im Live-Ablauf: echte Angebote einlesen (PDF über die KI, CSV auch ohne),
 * KI-Analyse starten und Ergebnis anzeigen. Der Preisspiegel rechnet danach mit den eingelesenen Angeboten.
 */
import type { EingelesenesAngebot } from "@voss/core";
import { api, type Ich } from "./api";
import { esc, meldung } from "./ui";
import { loc, sprache, tr } from "./i18n";

export interface AngebotServer { id: string; bkp: string; bieter_name: string; dateiname: string; daten: EingelesenesAngebot & { vorbehalte?: string[]; lieferfrist_wo?: number | null }; erstellt_am: string; benutzer: string; }
export interface Analyse {
  zusammenfassung: string;
  empfehlung: { bieter: string; begruendung: string };
  risiken: { titel: string; beschreibung: string; schwere: "hoch" | "mittel" | "gering"; bieter: string | null }[];
  verhandlung: string[];
  rueckfragen: { bieter: string; frage: string }[];
}
export interface AnalyseServer { bkp: string; ergebnis: Analyse; modell: string; simuliert: boolean; erstellt_am: string; }

const SCHWERE = { hoch: "bad", mittel: "warn", gering: "" } as const;

export function angeboteKarte(o: { ich: Ich; projektId: string; kiAktiv: boolean; angebote: AngebotServer[]; analysen: AnalyseServer[]; vergeben: (bkp: string) => boolean; drucken: (bkp: string, an?: AnalyseServer) => void }) {
  const g = window as any;
  const liste = [...o.angebote], analysen = new Map(o.analysen.map(a => [a.bkp, a]));
  let laeuft = false;

  const html = (bkp: string) => {
    const A = liste.filter(a => a.bkp === bkp), an = analysen.get(bkp), darf = o.ich.rechte.importieren && !o.vergeben(bkp);
    return `<div class="card ki-karte" id="kiCard" style="margin-bottom:18px"><div class="hd"><div><h3>${tr("Angebote und KI-Analyse")}</h3>
      <p class="sub">${A.length ? (A.length > 1 ? tr("Preisspiegel aus {n} eingelesenen Angeboten", { n: A.length }) : tr("Preisspiegel aus 1 eingelesenen Angebot")) : tr("Noch keine echten Angebote: der Preisspiegel zeigt simulierte Angebote aus dem Referenzszenario.")}
      · ${tr("KI")}: ${o.kiAktiv ? "Claude" : tr("regelbasiert (kein KI-Zugang eingerichtet)")}</p></div><div class="row-end">
      <a class="btn sm" href="/api/projekte/${esc(o.projektId)}/pakete/${encodeURIComponent(bkp)}/export/preisspiegel.csv?sprache=${sprache()}" download title="${tr("Preisspiegel als CSV für Excel")}">${tr("Preisspiegel CSV")}</a>
      <button class="btn sm" id="antrag" title="${tr("Vergabeantrag drucken oder als PDF speichern")}">${tr("Vergabeantrag")}</button>
      ${darf ? `<label class="btn sm">${o.kiAktiv ? tr("Angebot einlesen (PDF, CSV)") : tr("Angebot einlesen (PDF mit KI, CSV)")}<input type="file" id="angDatei" accept=".pdf,.csv,.txt" hidden></label>
      <button class="btn sm pri" id="kiStart" ${laeuft ? "disabled" : ""}>${laeuft ? tr("Läuft …") : an ? tr("Analyse erneut starten") : tr("KI-Analyse starten")}</button>` : ""}</div></div>
      ${A.length ? `<div class="tbl"><table><thead><tr><th>${tr("Bieter")}</th><th>${tr("Datei")}</th><th class="r">${tr("Positionen")}</th><th>${tr("Vorbehalte")}</th><th>${tr("Eingelesen")}</th><th></th></tr></thead><tbody>
        ${A.map(a => `<tr><td><b>${esc(a.bieter_name)}</b></td><td class="muted">${esc(a.dateiname)}</td><td class="r">${a.daten.positionen.length}</td>
          <td class="muted">${esc((a.daten.vorbehalte ?? []).join("; ") || "–")}</td><td class="muted nw">${esc(a.benutzer)}, ${esc(new Date(a.erstellt_am).toLocaleDateString(loc()))}</td>
          <td>${darf ? `<button class="btn sm" data-ang-del="${esc(a.id)}" title="${tr("Angebot entfernen")}">✕</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : ""}
      ${an ? `<div class="ki-analyse"><div class="hd"><div><span class="tag okk">${tr("Empfehlung: {b}", { b: esc(an.ergebnis.empfehlung.bieter) })}</span>
          <small class="muted"> ${an.simuliert ? tr("regelbasiert") : tr("KI") + " " + esc(an.modell)} · ${esc(new Date(an.erstellt_am).toLocaleString(loc(), { dateStyle: "short", timeStyle: "short" }))}</small></div></div>
        <p>${esc(an.ergebnis.zusammenfassung)}</p><p class="muted">${esc(an.ergebnis.empfehlung.begruendung)}</p>
        <div class="grid g3">
          <div><b>${tr("Risiken")}</b><ul>${an.ergebnis.risiken.map(r => `<li><span class="tag ${SCHWERE[r.schwere]}">${esc(tr(r.schwere))}</span> <b>${esc(r.titel)}</b><br><span class="muted">${esc(r.beschreibung)}</span></li>`).join("") || `<li class='muted'>${tr("Keine")}</li>`}</ul></div>
          <div><b>${tr("Verhandlung")}</b><ul>${an.ergebnis.verhandlung.map(v => `<li>${esc(v)}</li>`).join("") || "<li class='muted'>–</li>"}</ul></div>
          <div><b>${tr("Rückfragen an Bieter")}</b><ul>${an.ergebnis.rueckfragen.map(r => `<li><b>${esc(r.bieter)}:</b> ${esc(r.frage)}</li>`).join("") || `<li class='muted'>${tr("Keine")}</li>`}</ul></div>
        </div><p class="foot-note">${tr("Die KI bereitet vor, entschieden wird nach Freigabestufe durch Menschen. Empfehlung und Abweichungen davon stehen im Prüfprotokoll.")}</p></div>` : ""}
    </div>`;
  };

  const neuRechnen = () => { g.VE.clear(); g.VAPP.render(); };
  /** Bestangebot des Pakets folgt den eingelesenen Angeboten (bestimmt die Freigabestufe) */
  const setzeAngebot = (bkp: string, wert?: number) => { const p = g.VD.P.find((x: { k: string }) => x.k === bkp); if (p && typeof wert === "number") p.o = wert; };

  async function einlesen(bkp: string, f: File) {
    if (f.size > 10 * 1024 * 1024) return meldung(tr("Datei ist grösser als 10 MB"), "fehler");
    const buf = new Uint8Array(await f.arrayBuffer());
    let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    meldung(tr("{f} wird gelesen …", { f: f.name }));
    try {
      const a = await api<AngebotServer & { ki: { simuliert: boolean }; paket_angebot?: number }>("POST", `/api/projekte/${o.projektId}/pakete/${encodeURIComponent(bkp)}/angebote`, { dateiname: f.name, mime: f.type || "application/octet-stream", inhalt_base64: btoa(bin) });
      liste.push(a);
      setzeAngebot(bkp, a.paket_angebot);
      const st = g.VSTORE.angeboteAlle as Record<string, EingelesenesAngebot[]>;
      (st[bkp] ??= []).push({ ...a.daten, id: a.id, bieter: a.bieter_name });
      g.VFLOW.ran[bkp] = true;
      meldung(tr("Angebot von {b} eingelesen ({n} Positionen)", { b: a.bieter_name, n: a.daten.positionen.length }));
      neuRechnen();
    } catch (x) { meldung((x as Error).message, "fehler"); }
  }

  async function entfernen(bkp: string, id: string) {
    try {
      const r = await api<{ paket_angebot?: number }>("DELETE", `/api/projekte/${o.projektId}/pakete/${encodeURIComponent(bkp)}/angebote/${id}`);
      setzeAngebot(bkp, r.paket_angebot);
      liste.splice(liste.findIndex(a => a.id === id), 1);
      const st = g.VSTORE.angeboteAlle as Record<string, EingelesenesAngebot[]>;
      st[bkp] = (st[bkp] ?? []).filter(a => a.id !== id);
      neuRechnen();
    } catch (x) { meldung((x as Error).message, "fehler"); }
  }

  async function analysieren(bkp: string) {
    laeuft = true; g.VAPP.render();
    try {
      const a = await api<AnalyseServer>("POST", `/api/projekte/${o.projektId}/pakete/${encodeURIComponent(bkp)}/analyse`, { sprache: sprache() });
      analysen.set(bkp, a);
      meldung(tr("Analyse fertig: Empfehlung {b}", { b: a.ergebnis.empfehlung.bieter }));
    } catch (x) { meldung((x as Error).message, "fehler"); }
    finally { laeuft = false; g.VAPP.render(); }
  }

  /** Fügt die Karte im Live-Ablauf (Schritte Agenten und Freigabe) ein. */
  function einbauen() {
    const F = g.VFLOW, view = document.querySelector("#view");
    if (!view || location.hash.replace(/^#\/?/, "").split("?")[0] !== "flow" || ![1, 2].includes(F.step) || view.querySelector("#kiCard")) return;
    const stepper = view.querySelector(".stepper");
    if (!stepper) return;
    stepper.insertAdjacentHTML("afterend", html(F.k));
    const bkp = F.k;
    view.querySelector<HTMLInputElement>("#angDatei")?.addEventListener("change", e => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) einlesen(bkp, f); });
    view.querySelector("#antrag")?.addEventListener("click", () => o.drucken(bkp, analysen.get(bkp)));
    view.querySelector("#kiStart")?.addEventListener("click", () => analysieren(bkp));
    view.querySelectorAll<HTMLElement>("[data-ang-del]").forEach(b => b.addEventListener("click", () => entfernen(bkp, b.dataset.angDel!)));
  }
  return { einbauen };
}
