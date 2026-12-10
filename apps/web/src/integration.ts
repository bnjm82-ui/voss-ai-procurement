/**
 * Verbindet die Cockpit-Ansichten mit dem Server: Freigaben speichern, Regelwerk speichern,
 * Rechte der Rolle in der Oberfläche umsetzen, Benutzerfeld mit Abmelden, Ansicht "Verwaltung".
 */
import { adminView } from "./admin";
import { angeboteKarte, type AngebotServer, type AnalyseServer } from "./angebote";
import { api, type Ich } from "./api";
import { oeffneProjekt, projektKarte, projektWahl, type ProjektKurz } from "./projekte";
import { schnittstellenKarte } from "./schnittstellen";
import { esc, frage, meldung } from "./ui";
import { setzeServerFrage, type ServerAntwort } from "./cockpit/frag";
import { HEUTE } from "./cockpit/kennzahlen";
import { druckeVergabeantrag } from "./vergabeantrag";
import { loc, sprache, tr } from "./i18n";
import { verbinde as verbindeKundenalltag } from "./kundenalltag";
import { mitBestaetigung } from "./handy/bestaetigung";

export interface EntscheidServer { id: string; bkp: string; art: "freigabe" | "verhandeln" | "ablehnen"; stufe: number; begruendung: string; bieter_name: string | null; betrag: number | null; benutzer: string; rolle: string; erstellt_am: string; bestaetigt?: "passkey" | "code" | null; quelle?: "cockpit" | "handy"; }

const ROLLE: Record<string, string> = { admin: tr("Administration"), geschaeftsleitung: tr("Geschäftsleitung"), einkaufsleitung: tr("Einkaufsleitung"), einkauf: tr("Einkauf"), lesen: tr("Nur lesen") };
const ART: Record<EntscheidServer["art"], string> = { freigabe: tr("Freigegeben"), verhandeln: tr("Zurück an Verhandlung"), ablehnen: tr("Abgelehnt, Neuausschreibung") };
const KIND = { ok: "freigabe", neg: "verhandeln", rej: "ablehnen" } as const;

export function verbinde({ ich, projekte, projektId, entscheide, angebote, analysen, kiAktiv }: { ich: Ich; projekte: ProjektKurz[]; projektId: string; entscheide: EntscheidServer[]; angebote: AngebotServer[]; analysen: AnalyseServer[]; kiAktiv: boolean }) {
  const g = window as any, V = g.VVIEWS, F = V.F, VE = g.VE, VAPP = g.VAPP;
  const $ = (s: string) => document.querySelector<HTMLElement>(s);
  let liste = [...entscheide];

  /* ---------- Freigaben aus dem Server übernehmen ---------- */
  const zeit = (z: string) => new Date(z).toLocaleString(loc(), { dateStyle: "short", timeStyle: "short" });
  const zeile = (e: EntscheidServer) => esc(`${zeit(e.erstellt_am)} · ${tr("{a} durch {p} ({r})", { a: ART[e.art], p: e.benutzer, r: ROLLE[e.rolle] ?? e.rolle })}, ${tr("Stufe {s}", { s: VE.STUFE[e.stufe] })}${e.art === "freigabe" && e.bieter_name ? `: ${e.bieter_name}, ${VE.chf(e.betrag ?? 0)}` : ""}${e.begruendung ? ` · „${e.begruendung}“` : ""}${e.quelle === "handy" ? " · " + tr("per Handy") : ""}${e.bestaetigt ? " · " + tr("bestätigt mit {m}", { m: e.bestaetigt === "passkey" ? "Passkey" : tr("Code") }) : ""}`);
  function uebernehme() {
    for (const k of Object.keys(F.dec)) delete F.dec[k];
    const jeBkp: Record<string, EntscheidServer[]> = {};
    for (const e of liste) (jeBkp[e.bkp] ??= []).push(e);
    for (const [bkp, E] of Object.entries(jeBkp)) {
      F.ran[bkp] = true;
      const fr = E.find(e => e.art === "freigabe");
      if (fr) F.dec[bkp] = { kind: "ok", txt: esc(tr("{a} durch {p} ({r})", { a: ART.freigabe, p: fr.benutzer, r: ROLLE[fr.rolle] ?? fr.rolle })), log: E.map(zeile) };
    }
  }
  uebernehme();

  const orig = V.decide;
  V.decide = async (kind: keyof typeof KIND) => {
    // Live-Demo: reine Vorführung, nichts wird gespeichert
    if (F.auto) { orig(kind); if (F.dec[F.k]) F.dec[F.k].txt = tr("Demo") + ": " + F.dec[F.k].txt; VAPP.render(); return; }
    const art = KIND[kind];
    let begruendung = "";
    if (art !== "freigabe") {
      const b = await frage(art === "verhandeln" ? tr("Zurück an die Verhandlung") : tr("Vergabe ablehnen"), tr("Bitte kurz begründen. Die Begründung steht im Prüfprotokoll."));
      if (b === null) return;
      begruendung = b;
    }
    try {
      const bkp = F.k;
      // Mit Passkey oder Zwei-Faktor-Code verlangt der Server eine Bestätigung je Entscheid
      const e = await mitBestaetigung(best => api<EntscheidServer>("POST", `/api/projekte/${projektId}/pakete/${encodeURIComponent(bkp)}/entscheide`, { art, begruendung, ...(best ? { bestaetigung: best } : {}) }),
        art === "freigabe" ? "Freigabe bestätigen" : "Entscheid bestätigen", `BKP ${bkp}: ${ART[art]}`);
      if (!e) return;
      liste.push(e);
      uebernehme();
      VAPP.render();
      meldung(art === "freigabe" ? tr("BKP {k} freigegeben und protokolliert", { k: e.bkp }) : tr("BKP {k}: {a} (protokolliert)", { k: e.bkp, a: ART[art] }));
    } catch (x) { meldung((x as Error).message, "fehler"); }
  };
  // Entscheide aus der Ansicht „Freigaben“ (Handy) ins Cockpit übernehmen
  document.addEventListener("voss:entscheid", ev => {
    const e = (ev as CustomEvent<EntscheidServer & { projektId: string }>).detail;
    if (e.projektId === projektId && !liste.some(x => x.id === e.id)) { liste.push(e); uebernehme(); }
  });
  // Nach der Live-Demo wieder den gespeicherten Stand zeigen
  document.addEventListener("click", ev => {
    if ((ev.target as Element).closest("#demo")) setTimeout(() => { if (!F.auto) { uebernehme(); VAPP.render(); } }, 0);
  });

  /* ---------- Regelwerk speichern ---------- */
  let regelTimer: ReturnType<typeof setTimeout> | undefined;
  const speichereRegelwerk = () => {
    if (F.auto || !ich.rechte.regelwerk) return;
    clearTimeout(regelTimer);
    regelTimer = setTimeout(async () => {
      const S = VE.state;
      try { await api("PUT", "/api/regelwerk", { A: S.A, B: S.B, regeln: S.regeln }); meldung(tr("Regelwerk gespeichert und protokolliert")); }
      catch (x) {
        meldung((x as Error).message, "fehler");
        const r = await api<{ A: number; B: number; regeln: Record<string, boolean> }>("GET", "/api/regelwerk");
        Object.assign(S, { A: r.A, B: r.B }); Object.assign(S.regeln, r.regeln); VE.clear(); VAPP.render();
      }
    }, 300);
  };
  document.addEventListener("change", ev => { const t = ev.target as Element; if (t.matches("#ga, #gb, [data-rule]")) speichereRegelwerk(); });
  document.addEventListener("click", ev => { if ((ev.target as Element).closest("#greset")) setTimeout(speichereRegelwerk, 0); });

  /* ---------- Rechte in der Oberfläche ---------- */
  const view = $("#view")!;
  const hinweis = (anker: Element, id: string, text: string) => {
    if (document.getElementById(id)) return;
    const p = document.createElement("p"); p.id = id; p.className = "rechte-hinweis"; p.textContent = text; anker.prepend(p);
  };
  const rechte = () => {
    if (!ich.rechte.regelwerk && $("#ga")) {
      view.querySelectorAll<HTMLInputElement | HTMLButtonElement>("#ga, #gb, [data-rule], #greset").forEach(el => (el.disabled = true));
      hinweis($("#ga")!.closest(".card")!, "rw-hinweis", tr("Nur Geschäftsleitung und Administration können das Regelwerk ändern."));
    }
    if (!ich.rechte.importieren && view.querySelector(".drop")) {
      view.querySelectorAll<HTMLElement>(".drop").forEach(d => { d.innerHTML = tr("Ihre Rolle darf keine Daten importieren."); d.classList.add("aus"); });
    }
  };
  const projekt = projekte.find(p => p.id === projektId)!;
  const karte = angeboteKarte({
    ich, projektId, kiAktiv, angebote, analysen, vergeben: bkp => liste.some(e => e.bkp === bkp && e.art === "freigabe"),
    drucken: (bkp, an) => druckeVergabeantrag(bkp, { projekt: projekt.name, analyse: an?.ergebnis, analyseQuelle: an ? (an.simuliert ? tr("regelbasiert") : `${tr("KI")} ${an.modell}`) : undefined, protokoll: liste.filter(e => e.bkp === bkp).map(zeile) })
  });
  const nachRender = () => { rechte(); karte.einbauen(); };
  new MutationObserver(nachRender).observe(view, { childList: true });
  nachRender();

  /* ---------- Benutzerfeld, Kennzeichnung, Verwaltung ---------- */
  const box = document.createElement("div");
  box.className = "userbox";
  box.innerHTML = `<div><b>${esc(ich.name)}</b><small>${esc(ROLLE[ich.rolle] ?? ich.rolleText)} · ${esc(ich.mandant.name)}</small>${projektWahl(projekte, projektId)}</div><button class="btn sm" id="logout" title="${tr("Abmelden")}">${tr("Abmelden")}</button>`;
  $(".side .foot")!.before(box);
  $("#pwahl")?.addEventListener("change", e => oeffneProjekt((e.target as HTMLSelectElement).value));
  $("#logout")!.addEventListener("click", async () => { await api("POST", "/api/auth/logout").catch(() => undefined); location.hash = ""; location.reload(); });
  if (!ich.mandant.demo) {
    $(".pill.fk")?.remove();
    const foot = $(".side .foot"); if (foot) foot.innerHTML = `<span class="pulse"></span><b>${esc(ich.mandant.name)}</b><br><span>${tr("Agenten im Simulationsmodus")}</span>`;
  }
  V.admin = adminView(ich, kiAktiv, projektKarte(ich, projekte, projektId), schnittstellenKarte(ich, projektId));
  // „Frag das Projekt“: mit KI-Zugang beantwortet Claude auf dem Server, sonst rechnet die Oberfläche selbst.
  verbindeKundenalltag(ich);
  // Gewählte Sprache am Konto vermerken: E-Mail-Benachrichtigungen kommen in dieser Sprache
  api("PUT", "/api/auth/sprache", { sprache: sprache() }).catch(() => undefined);
  setzeServerFrage(kiAktiv ? frageText => api<ServerAntwort>("POST", `/api/projekte/${projektId}/frage`, { frage: frageText, heute_kw: HEUTE, sprache: sprache() }) : null);
  VAPP.render();
}
