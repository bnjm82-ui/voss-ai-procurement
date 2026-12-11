/**
 * Bieterprüfung in der Oberfläche: Bonitätsampel, Performance-Note und das Bieterblatt
 * (Bonitätsauskunft, Scorecard, bewertete Aufträge, neue Bewertung erfassen).
 * Offline-Demo: fiktive Daten, eigene Eingaben bleiben auf dem Gerät. Serverbetrieb: über die API, protokolliert.
 */
import {
  bonitaetVeraltet, demoBonitaet, PERFORMANCE_GEWICHTE, scorecard,
  type Ampel, type Auftragsbewertung, type Bieter, type Bonitaet, type Scorecard
} from "@voss/core";
import { api, type Ich } from "./api";
import { dez, loc, tr, trText } from "./i18n";
import { esc, meldung } from "./ui";

const g = () => window as any;
const kom = (v: number, n = 1) => v.toFixed(n).replace(".", dez());
const datum = (d: string) => new Date(d).toLocaleDateString(loc());

export const AMPEL_TEXT: Record<Ampel, string> = { gruen: "Bonität gut", gelb: "Bonität eingeschränkt", rot: "Bonität kritisch" };
const AMPEL_KURZ: Record<Ampel, string> = { gruen: "gut", gelb: "eingeschränkt", rot: "kritisch" };
const QUELLE: Record<string, string> = { demo: "Demo (fiktiv)", creditreform: "Creditreform", crif: "CRIF", moneyhouse: "Moneyhouse", zefix: "Handelsregister (Zefix)", manuell: "manuell erfasst" };
const HR: Record<string, string> = { aktiv: "aktiv", liquidation: "in Liquidation", geloescht: "gelöscht", unbekannt: "unbekannt" };
const ZAHLUNG: Record<string, string> = { gut: "gut", verzoegert: "teilweise verzögert", schlecht: "schlecht", unbekannt: "unbekannt" };
const TREND: Record<string, string> = { besser: "↗ besser", gleich: "→ gleich", schlechter: "↘ schlechter" };

/** Bonitätsampel als Marke; ohne Auskunft „nicht geprüft“ */
export function ampelTag(a: Ampel | undefined, b?: Bonitaet, kurz = false): string {
  if (!a) return `<span class="tag ampel" data-tip="${esc(tr("Keine Bonitätsauskunft vorhanden"))}">${tr("nicht geprüft")}</span>`;
  const tip = b ? `${tr(AMPEL_TEXT[a])}<br>${tr("Index {s} von 100", { s: b.score })} · ${tr(QUELLE[b.quelle] ?? b.quelle)} · ${tr("Stand {d}", { d: datum(b.stand) })}${b.hinweise.length ? "<br>" + b.hinweise.map(h => esc(trText(h))).join("<br>") : ""}${a !== b.ampel ? "<br>" + tr("Auftragswert über der Kreditlimite") : ""}` : tr(AMPEL_TEXT[a]);
  return `<span class="tag ampel ${a}" data-tip="${esc(tip)}"><i></i>${kurz ? tr(AMPEL_KURZ[a]) : tr(AMPEL_TEXT[a])}${b && !kurz ? ` · ${b.score}` : ""}</span>`;
}

/** Performance-Note als Marke */
export function perfTag(sc: Scorecard | undefined): string {
  if (!sc) return `<span class="muted" data-tip="${esc(tr("Noch keine bewerteten Aufträge"))}">–</span>`;
  const k = sc.gesamt >= 4 ? "gut" : sc.gesamt >= 3 ? "mittel" : "schwach";
  return `<span class="perf ${k}" data-tip="${esc(tr("Performance aus {n} bewerteten Aufträgen", { n: sc.anzahl }))}"><b>${kom(sc.gesamt)}</b><small>/ 5 · ${sc.anzahl}</small>${sc.trend && sc.trend !== "gleich" ? `<em>${sc.trend === "besser" ? "↗" : "↘"}</em>` : ""}</span>`;
}

const balken = (lb: string, note: number, zusatz = "") =>
  `<div class="pk-zeile"><span>${lb}</span><div class="btrack"><i style="width:${(note / 5) * 100}%;background:${note >= 4 ? "var(--ok)" : note >= 3 ? "var(--warn)" : "var(--bad)"}"></i></div><b>${kom(note)}</b>${zusatz ? `<small class="muted">${zusatz}</small>` : "<small></small>"}</div>`;

export function scorecardHtml(sc: Scorecard | null): string {
  if (!sc) return `<p class="muted">${tr("Noch keine bewerteten Aufträge. Nach jeder Abnahme kurz bewerten: Die Note fliesst als Qualitätsnote in künftige Angebotsvergleiche ein.")}</p>`;
  const G = PERFORMANCE_GEWICHTE;
  return `<div class="pk-gesamt"><b>${kom(sc.gesamt)}</b><span>/ 5</span><small>${tr("aus {n} Aufträgen", { n: sc.anzahl })}${sc.trend ? " · " + tr(TREND[sc.trend]!) : ""}</small></div>
    ${balken(tr("Termintreue") + ` <small class="muted">${G.termintreue} %</small>`, sc.termintreue)}
    ${balken(tr("Qualität") + ` <small class="muted">${G.qualitaet} %</small>`, sc.qualitaet)}
    ${balken(tr("Kostentreue") + ` <small class="muted">${G.kostentreue} %</small>`, sc.kostentreue)}
    ${balken(tr("Nachträge") + ` <small class="muted">${G.nachtraege} %</small>`, sc.nachtragsnote, tr("Ø {p} %", { p: kom(sc.nachtraege_prozent) }))}
    ${balken(tr("Mängel") + ` <small class="muted">${G.maengel} %</small>`, sc.maengelnote, tr("Ø {n} je Abnahme", { n: kom(sc.maengel) }))}`;
}

function bonitaetHtml(b: Bonitaet | null, wert?: number): string {
  if (!b) return `<p class="muted">${tr("Noch keine Bonitätsauskunft. Vor einer Vergabe einholen.")}</p>`;
  const alt = bonitaetVeraltet(b);
  return `<div class="pk-boni">${ampelTag(b.ampel, b)}<span class="pk-score"><b>${b.score}</b> / 100</span></div>
    <dl class="pk-dl">
      <dt>${tr("Quelle")}</dt><dd>${tr(QUELLE[b.quelle] ?? b.quelle)} · ${tr("Stand {d}", { d: datum(b.stand) })}${alt ? ` <span class="tag warn">${tr("älter als 6 Monate")}</span>` : ""}</dd>
      ${b.uid ? `<dt>UID</dt><dd>${esc(b.uid)}</dd>` : ""}
      <dt>${tr("Handelsregister")}</dt><dd>${tr(HR[b.hr_status] ?? b.hr_status)}</dd>
      <dt>${tr("Betreibungen (24 Monate)")}</dt><dd>${b.betreibungen}</dd>
      <dt>${tr("Zahlungsverhalten")}</dt><dd>${tr(ZAHLUNG[b.zahlungsverhalten] ?? b.zahlungsverhalten)}</dd>
      ${b.gruendungsjahr ? `<dt>${tr("Gründungsjahr")}</dt><dd>${b.gruendungsjahr}</dd>` : ""}
      ${b.limite_chf != null ? `<dt>${tr("Kreditlimite (Empfehlung)")}</dt><dd>${g().VE.chf(b.limite_chf)}${wert != null && wert > b.limite_chf ? ` <span class="tag warn">${tr("Auftrag darüber")}</span>` : ""}</dd>` : ""}
    </dl>
    ${b.hinweise.length ? `<ul class="pk-hinweise">${b.hinweise.map(h => `<li>${esc(trText(h))}</li>`).join("")}</ul>` : ""}`;
}

interface Details { bonitaet: Bonitaet | null; bewertungen: Auftragsbewertung[]; scorecard: Scorecard | null; }

interface PruefQuelle {
  darf: boolean;
  demo: boolean;
  anbieter: string;
  details(b: Bieter): Promise<Details>;
  pruefe(b: Bieter): Promise<Bonitaet>;
  bewerte(b: Bieter, x: Omit<Auftragsbewertung, "bieter">): Promise<void>;
}

function offlineQuelle(): PruefQuelle {
  return {
    darf: true, demo: true, anbieter: "demo",
    async details(b) {
      const P = g().VE.pruefung();
      const bew = (P.bewertungen ?? []).filter((x: Auftragsbewertung) => x.bieter === b.id);
      return { bonitaet: P.bonitaet[b.id] ?? null, bewertungen: bew, scorecard: scorecard(b.id, bew) };
    },
    async pruefe(b) {
      const S = g().VSTORE, x = { ...demoBonitaet(b), stand: new Date().toISOString().slice(0, 10) };
      S.set("bonitaet", { ...S.get("bonitaet", {}), [b.id]: x });
      return x;
    },
    async bewerte(b, x) {
      const S = g().VSTORE;
      S.set("bewertungen", [...S.get("bewertungen", []), { ...x, bieter: b.id }]);
    }
  };
}

function serverQuelle(ich: Ich): PruefQuelle {
  const P = () => g().VSTORE.pruefungServer as { bonitaet: Record<string, Bonitaet>; performance: Record<string, Scorecard>; anbieter: { quelle: string; live: boolean } };
  return {
    darf: ich.rechte.importieren, demo: false, anbieter: P()?.anbieter?.quelle ?? "demo",
    async details(b) { return api<Details>("GET", `/api/bieter/${encodeURIComponent(b.id)}/pruefung`); },
    async pruefe(b) {
      const x = await api<Bonitaet>("POST", `/api/bieter/${encodeURIComponent(b.id)}/bonitaet`, {});
      P().bonitaet[b.id] = x;
      return x;
    },
    async bewerte(b, x) {
      const r = await api<{ scorecard: Scorecard }>("POST", `/api/bieter/${encodeURIComponent(b.id)}/bewertungen`, x);
      P().performance[b.id] = r.scorecard;
    }
  };
}

let quelle: PruefQuelle = offlineQuelle();

const bieterListe = (): Bieter[] => g().VSTORE.bieter() ?? g().VD.BIETER;

/** Bieterblatt: Bonität, Scorecard, bewertete Aufträge, Bewertung erfassen */
export async function oeffneBieter(id: string, auftragswert?: number) {
  const b = bieterListe().find(x => x.id === id);
  if (!b) return;
  document.querySelector(".modal.pk")?.remove();
  const box = document.createElement("div");
  box.className = "modal pk";
  box.innerHTML = `<div class="card pk-blatt" role="dialog" aria-modal="true" aria-labelledby="pktitel"><p class="muted">${tr("Wird geladen …")}</p></div>`;
  document.body.appendChild(box);
  const zu = () => { box.remove(); document.removeEventListener("keydown", esc_); };
  const esc_ = (e: KeyboardEvent) => { if (e.key === "Escape") zu(); };
  document.addEventListener("keydown", esc_);
  box.addEventListener("click", e => { if (e.target === box) zu(); });
  let d: Details;
  try { d = await quelle.details(b); } catch (x) { zu(); meldung((x as Error).message, "fehler"); return; }
  const heute = new Date().toISOString().slice(0, 10);
  const anbieterName = tr(QUELLE[quelle.anbieter] ?? quelle.anbieter);
  box.querySelector(".pk-blatt")!.innerHTML = `
    <div class="pk-kopf"><div><h3 id="pktitel">${esc(b.name)}</h3><p class="sub">${esc(b.ort)}${b.kt ? " " + esc(b.kt) : ""} · ${tr("BKP")} ${b.bkp.map(esc).join(", ")}${b.praeq ? " · " + tr("präqualifiziert") : ""}${b.neu ? ` · <span class="tag warn">${tr("neu")}</span>` : ""}</p></div><button class="btn sm" data-x aria-label="${tr("Schliessen")}">✕</button></div>
    ${quelle.demo ? `<p class="foot-note">${tr("Demo: fiktive Auskünfte und Bewertungen. Eigene Eingaben bleiben auf diesem Gerät.")}</p>` : ""}
    <div class="grid g2 pk-grid">
      <section><h4>${tr("Bonität")}</h4>${bonitaetHtml(d.bonitaet, auftragswert)}
        ${quelle.darf ? `<button class="btn sm" data-pruefe>${tr("Bonität prüfen")} · ${esc(anbieterName)}</button>` : ""}
        <p class="foot-note">${tr("Bonität ist ein Eignungskriterium: Bei roter Ampel empfiehlt der Agent den Bieter nicht; bei Gelb Sicherheiten prüfen.")}</p></section>
      <section><h4>${tr("Performance")}</h4>${scorecardHtml(d.scorecard)}
        <p class="foot-note">${tr("Die Gesamtnote ersetzt im Angebotsvergleich die pauschale Bewertung als Qualitätsnote (Gewicht 15 %).")}</p></section>
    </div>
    <h4>${tr("Bewertete Aufträge")}</h4>
    ${d.bewertungen.length ? `<div class="tbl" style="max-height:220px"><table><thead><tr><th>${tr("Abnahme")}</th><th>${tr("Projekt")}</th><th>${tr("BKP")}</th><th class="r">${tr("Auftragswert")}</th><th class="r">${tr("Termin")}</th><th class="r">${tr("Qualität")}</th><th class="r">${tr("Kosten")}</th><th class="r">${tr("Nachträge")}</th><th class="r">${tr("Mängel")}</th></tr></thead><tbody>
      ${[...d.bewertungen].reverse().map(x => `<tr${x.kommentar ? ` data-tip="${esc(x.kommentar)}"` : ""}><td class="nw">${datum(x.abgeschlossen)}</td><td>${esc(x.projekt)}</td><td>${esc(x.bkp)}</td><td class="r">${Math.round(x.auftragswert_chf).toLocaleString(loc())}</td><td class="r">${x.termintreue}</td><td class="r">${x.qualitaet}</td><td class="r">${x.kostentreue}</td><td class="r">${kom(x.nachtraege_prozent)} %</td><td class="r">${x.maengel}</td></tr>`).join("")}</tbody></table></div>`
      : `<p class="muted">${tr("Noch keine.")}</p>`}
    ${quelle.darf ? `<details class="pk-neu"><summary class="btn sm">+ ${tr("Abgeschlossenen Auftrag bewerten")}</summary>
      <form class="pk-form">
        <label>${tr("Projekt")}<input name="projekt" required maxlength="200" value="${esc(g().VD.projekt?.name ?? "")}"></label>
        <label>${tr("BKP")}<input name="bkp" maxlength="10" value="${esc(b.bkp[0] ?? "")}"></label>
        <label>${tr("Abnahme")}<input name="abgeschlossen" type="date" required max="${heute}" value="${heute}"></label>
        <label>${tr("Auftragswert (CHF)")}<input name="auftragswert_chf" type="number" min="0" step="1000" required></label>
        ${(["termintreue", "qualitaet", "kostentreue"] as const).map(k => `<label>${tr({ termintreue: "Termintreue", qualitaet: "Qualität", kostentreue: "Kostentreue" }[k])} (1–5)<select name="${k}">${[5, 4, 3, 2, 1].map(n => `<option value="${n}" ${n === 4 ? "selected" : ""}>${n} · ${tr(["", "ungenügend", "schwach", "genügend", "gut", "sehr gut"][n]!)}</option>`).join("")}</select></label>`).join("")}
        <label>${tr("Nachträge in % der Auftragssumme")}<input name="nachtraege_prozent" type="number" min="0" max="500" step="0.1" value="0" required></label>
        <label>${tr("Mängel bei der Abnahme (Anzahl)")}<input name="maengel" type="number" min="0" step="1" value="0" required></label>
        <label class="pk-breit">${tr("Kommentar (optional)")}<input name="kommentar" maxlength="2000"></label>
        <div class="row-end pk-breit"><button class="btn pri">${tr("Bewertung speichern")}</button></div>
      </form></details>` : ""}`;
  box.querySelector("[data-x]")!.addEventListener("click", zu);
  const neu = async () => { g().VE.clear(); g().VAPP?.render(); await oeffneBieter(id, auftragswert); };
  box.querySelector("[data-pruefe]")?.addEventListener("click", async ev => {
    const btn = ev.currentTarget as HTMLButtonElement; btn.disabled = true;
    try { const x = await quelle.pruefe(b); meldung(tr("Bonität von {b}: {a}", { b: b.name, a: tr(AMPEL_TEXT[x.ampel]) })); await neu(); }
    catch (e) { meldung((e as Error).message, "fehler"); btn.disabled = false; }
  });
  box.querySelector<HTMLFormElement>(".pk-form")?.addEventListener("submit", async ev => {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget as HTMLFormElement), s = (k: string) => String(f.get(k) ?? "").trim(), n = (k: string) => Number(s(k));
    try {
      await quelle.bewerte(b, { projekt: s("projekt"), bkp: s("bkp"), abgeschlossen: s("abgeschlossen"), auftragswert_chf: n("auftragswert_chf"), termintreue: n("termintreue"), qualitaet: n("qualitaet"), kostentreue: n("kostentreue"), nachtraege_prozent: n("nachtraege_prozent"), maengel: n("maengel"), kommentar: s("kommentar") });
      meldung(tr("Bewertung gespeichert. Die Performance von {b} ist aktualisiert.", { b: b.name }));
      await neu();
    } catch (e) { meldung((e as Error).message, "fehler"); }
  });
  box.querySelector<HTMLElement>("[data-x]")!.focus();
}

/** Stellt die Bausteine für die Cockpit-Ansichten bereit (window.VPRUEF) und öffnet Bieterblätter per Klick auf [data-bieter]. */
export function installiere(ich?: Ich) {
  quelle = ich ? serverQuelle(ich) : offlineQuelle();
  g().VPRUEF = { ampelTag, perfTag, oeffne: oeffneBieter, AMPEL_TEXT };
  document.addEventListener("click", e => {
    const el = (e.target as Element).closest?.<HTMLElement>("[data-bieter]");
    if (!el || (e.target as Element).closest("a,button:not([data-bieter]),input,select")) return;
    e.preventDefault();
    oeffneBieter(el.dataset.bieter!, el.dataset.wert ? Number(el.dataset.wert) : undefined);
  });
}
