/**
 * Reiter „Planfreigaben“: Planregister mit gültigem Stand, offene Freigaben, Revisionsverlauf mit Unterschriften
 * und die Kostenfolge der Änderungen je BKP-Paket (Budget anpassen oder Nachtrag).
 */
import {
  aenderungsbilanz, brauchtBauherr, DISZIPLIN, GRUND, kostenfolge, naechsteFreigabe, planStand, planStufe, sortiereRevisionen,
  STUFE, wirkungAufPaket, type Aenderung, type Aenderungsgrund, type Disziplin, type Plan, type PlanRevision, type RevisionsStatus
} from "@voss/core";
import { loc, tr, trText } from "../i18n";
import { esc, frage, meldung } from "../ui";
import { DEMO_PERSONEN, quelle, waehlePerson, type PlanDaten } from "./quelle";

const g = () => window as any;
const chf = (v: number) => g().VE.chf(v) as string;
const vz = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "") + chf(Math.abs(v));
const datum = (d: string) => new Date(d).toLocaleDateString(loc());
const STATUS: Record<RevisionsStatus, [string, string]> = {
  in_pruefung: ["in Prüfung", "warn"], freigegeben: ["freigegeben", "okk"], zurueckgewiesen: ["zurückgewiesen", "bad"], ersetzt: ["ersetzt", ""]
};
const statusTag = (s: RevisionsStatus) => `<span class="tag ${STATUS[s][1]}">${tr(STATUS[s][0])}</span>`;
const WER = ["Einkauf", "Einkaufsleitung", "Geschäftsleitung"];
const paketName = (k: string) => (g().VD?.P ?? []).find((p: { k: string }) => p.k === k)?.n ?? "";
const vergeben = (k: string) => g().VVIEWS?.F?.dec?.[k] === "ok";

let offen: string | null = null; // aufgeklappter Plan

function naechsterSchritt(r: PlanRevision, d: PlanDaten): string {
  const n = naechsteFreigabe(r);
  if (!n) return "";
  if (n === "planung") return tr("Prüfung durch die Planung");
  const s = planStufe(r, d.schwellen);
  return tr("Bauherrschaft, Stufe {s} ({wer})", { s: STUFE[s], wer: tr(WER[s]!) });
}

function knoepfe(r: PlanRevision, d: PlanDaten): string {
  const n = naechsteFreigabe(r), Q = quelle();
  if (!n) return "";
  const darf = n === "planung" ? Q.darfPlanung() : Q.darfBauherr(planStufe(r, d.schwellen));
  if (!darf) return `<span class="muted" style="font-size:12px">${tr("Sie dürfen diesen Schritt nicht freigeben")}</span>`;
  return `<button class="btn sm pri" data-pfrei="${r.id}" data-plrolle="${n}">${n === "planung" ? tr("Geprüft, freigeben") : tr("Freigeben")}</button>
    <button class="btn sm" data-pzurueck="${r.id}" data-plrolle="${n}">${tr("Zurückweisen")}</button>`;
}

function kostenHtml(a: Aenderung | null): string {
  if (!a) return `<span class="muted">${tr("ohne Kosten- und Terminfolge")}</span>`;
  const zeilen = a.kosten.map(k => {
    const w = wirkungAufPaket(k.bkp, k.betrag, vergeben(k.bkp));
    return `<tr><td class="nw"><b>${esc(k.bkp)}</b> ${esc(paketName(k.bkp))}</td><td class="muted">${k.ebkp ? esc(k.ebkp) : ""}</td><td>${esc(k.text ? trText(k.text) : "")}</td><td class="r nw ${k.betrag > 0 ? "pl-mehr" : "pl-minder"}">${vz(k.betrag)}</td><td><span class="tag ${w.art === "nachtrag" ? "warn" : ""}">${tr(w.text)}</span></td></tr>`;
  }).join("");
  return `<p class="pl-grund"><b>${tr(GRUND[a.grund].text)}</b> · ${tr("Kosten trägt: {t}", { t: tr(GRUND[a.grund].traeger) })}${a.termin_tage ? ` · ${tr("Terminfolge {n} Arbeitstage", { n: a.termin_tage })}` : ""}</p>
    ${a.kosten.length ? `<div class="tbl"><table class="pl-kosten"><thead><tr><th>${tr("BKP-Paket")}</th><th>eBKP-H</th><th>${tr("Leistung")}</th><th class="r">${tr("Kostenfolge")}</th><th>${tr("Wirkung")}</th></tr></thead><tbody>${zeilen}</tbody></table></div>` : ""}`;
}

function unterschriften(r: PlanRevision): string {
  if (!r.freigaben.length) return `<span class="muted">${tr("noch keine Unterschrift")}</span>`;
  return r.freigaben.map(f => `<div class="pl-sig ${f.entscheid}"><b>${f.rolle === "planung" ? tr("Planung") : tr("Bauherrschaft")}</b> · ${f.entscheid === "freigegeben" ? tr("freigegeben") : tr("zurückgewiesen")} ${tr("von {n}", { n: esc(f.name) })}${f.funktion ? ` <span class="muted">(${esc(tr(f.funktion))})</span>` : ""} · ${datum(f.datum)}${f.kommentar ? `<br><i>„${esc(f.kommentar)}“</i>` : ""}</div>`).join("");
}

function planDetails(p: Plan, d: PlanDaten): string {
  const st = planStand(p);
  const R = sortiereRevisionen(p.revisionen);
  return `<div class="pl-detail">
    ${R.map(r => `<div class="pl-rev"><div class="pl-rev-kopf"><span class="pl-index">${esc(r.index)}</span><div><b>${esc(r.beschreibung)}</b><div class="muted" style="font-size:12px">${datum(r.datum)} · ${esc(r.verfasser)}${r.erfasst_von ? ` · ${tr("erfasst von {n}", { n: esc(r.erfasst_von) })}` : ""}</div></div>${statusTag(st.status(r))}${brauchtBauherr(r) ? `<span class="tag ${STUFE[planStufe(r, d.schwellen)]}">${tr("Stufe {s}", { s: STUFE[planStufe(r, d.schwellen)] })}</span>` : ""}</div>
      ${kostenHtml(r.aenderung)}
      <div class="pl-sigs">${unterschriften(r)}</div>
      ${naechsteFreigabe(r) ? `<div class="pl-aktion"><span class="muted">${tr("Nächster Schritt:")} ${naechsterSchritt(r, d)}</span>${knoepfe(r, d)}</div>` : ""}
    </div>`).join("") || `<p class="muted">${tr("Noch keine Revision. Erste Planausgabe erfassen.")}</p>`}
    ${quelle().darfErfassen() ? `<button class="btn sm" data-neurev="${p.id}">${tr("Neue Revision erfassen")}</button>` : ""}
  </div>`;
}

export function plaeneHtml(d: PlanDaten): string {
  const b = aenderungsbilanz(d.plaene), Q = quelle();
  const offeneRev = d.plaene.flatMap(p => p.revisionen.filter(r => naechsteFreigabe(r)).map(r => ({ p, r })));
  const kpi = (lb: string, v: string, sub: string, tip = "") => `<div class="card kpi" ${tip ? `data-tip="${esc(tip)}"` : ""}><div class="lb">${lb}</div><div class="v">${v}</div><div class="d">${sub}</div></div>`;
  const bkps = [...new Set([...Object.keys(b.jeBkp), ...Object.keys(b.offenJeBkp)])].sort((x, y) => parseFloat(x) - parseFloat(y));
  const P = (k: string) => (g().VD?.P ?? []).find((p: { k: string }) => p.k === k) as { b: number } | undefined;
  const maxGrund = Math.max(1, ...Object.values(b.jeGrund).map(v => Math.abs(v ?? 0)));
  return `
  ${Q.demo ? `<div class="card pl-person"><span>${tr("Demo: Sie unterschreiben als")}</span><select class="sel" id="plperson">${DEMO_PERSONEN.map(p => `<option value="${p.id}" ${p.id === Q.person().id ? "selected" : ""}>${esc(p.name)} · ${tr(p.funktion)}</option>`).join("")}</select><span class="muted">${tr("Personen und Pläne sind fiktiv.")}</span></div>` : ""}
  <div class="grid g4">
    ${kpi(tr("Pläne im Register"), String(b.anzahl.plaene), tr("{n} Revisionen", { n: b.anzahl.revisionen }))}
    ${kpi(tr("Warten auf Freigabe"), String(b.anzahl.offen), tr("Revisionen in Prüfung"))}
    ${kpi(tr("Änderungen freigegeben"), vz(b.freigegeben), b.termin_tage ? tr("Terminfolge {n} Arbeitstage", { n: b.termin_tage }) : tr("ohne Terminfolge"), tr("Summe der Kostenfolgen aller freigegebenen Revisionen (Mehr- minus Minderkosten), netto"))}
    ${kpi(tr("In Prüfung"), vz(b.offen), tr("noch nicht wirksam"), tr("Kostenfolge der Revisionen, die noch nicht freigegeben sind"))}
  </div>
  ${offeneRev.length ? `<div class="card"><div class="hd"><div><h3>${tr("Warten auf Freigabe")}</h3><p class="sub">${tr("Zuerst prüft die Planung, danach entscheidet die Bauherrschaft, sobald Kosten oder Termine betroffen sind. Wer erfasst hat, gibt nicht selbst frei.")}</p></div></div>
    ${offeneRev.map(({ p, r }) => `<div class="pl-offen"><div><b>${esc(p.nr)} · ${tr("Index {i}", { i: esc(r.index) })}</b> ${esc(p.titel)}<div class="muted" style="font-size:12.5px">${esc(r.beschreibung)}</div></div><div class="r nw"><b class="${kostenfolge(r) > 0 ? "pl-mehr" : "pl-minder"}">${r.aenderung ? vz(kostenfolge(r)) : "–"}</b><div class="muted" style="font-size:12px">${naechsterSchritt(r, d)}</div></div><div class="pl-knoepfe">${knoepfe(r, d)}<button class="btn sm" data-pzeige="${p.id}">${tr("Details")}</button></div></div>`).join("")}</div>` : ""}
  <div class="card"><div class="hd"><div><h3>${tr("Planregister")}</h3><p class="sub">${tr("Wer hat welchen Planstand freigegeben. Gültig ist die neueste freigegebene Revision; ältere gelten als ersetzt.")}</p></div>${Q.darfErfassen() ? `<button class="btn sm" id="plneu">${tr("Plan erfassen")}</button>` : ""}</div>
    <div class="tbl"><table class="pl-reg"><thead><tr><th>${tr("Plan")}</th><th>${tr("Titel")}</th><th>${tr("Disziplin")}</th><th>${tr("Geschoss")}</th><th>${tr("Gültiger Stand")}</th><th>${tr("Freigegeben von")}</th><th>${tr("Offen")}</th></tr></thead><tbody>
    ${d.plaene.map(p => { const st = planStand(p), gv = st.gueltig;
      return `<tr data-plan="${p.id}" class="${offen === p.id ? "on" : ""}"><td class="nw"><b>${esc(p.nr)}</b></td><td>${esc(p.titel)} <span class="muted">${esc(p.massstab)}</span></td><td>${tr(DISZIPLIN[p.disziplin].text)}</td><td>${esc(p.geschoss)}</td>
        <td>${gv ? `<span class="pl-index">${esc(gv.index)}</span> ${datum(gv.datum)}` : `<span class="muted">${tr("keiner")}</span>`}</td>
        <td>${gv ? gv.freigaben.filter(f => f.entscheid === "freigegeben").map(f => esc(f.name)).join(", ") : ""}</td>
        <td>${st.offen ? `<span class="tag warn">${tr("Index {i} in Prüfung", { i: esc(st.offen.index) })}</span>` : ""}</td></tr>
        ${offen === p.id ? `<tr class="pl-auf"><td colspan="7">${planDetails(p, d)}</td></tr>` : ""}`; }).join("")}
    </tbody></table></div></div>
  <div class="grid g21">
    <div class="card"><div class="hd"><div><h3>${tr("Kostenfolge je BKP-Paket")}</h3><p class="sub">${tr("Freigegebene Änderungen wirken aufs Budget, solange das Paket nicht vergeben ist; danach als Nachtrag beim Unternehmer.")}</p></div></div>
      ${bkps.length ? `<div class="tbl"><table><thead><tr><th>${tr("BKP-Paket")}</th><th class="r">${tr("Budget")}</th><th class="r">${tr("Freigegeben")}</th><th class="r">${tr("In Prüfung")}</th><th class="r">${tr("Budget mit Änderungen")}</th><th>${tr("Wirkung")}</th></tr></thead><tbody>
      ${bkps.map(k => { const f = b.jeBkp[k] ?? 0, o = b.offenJeBkp[k] ?? 0, bu = P(k)?.b ?? 0, w = wirkungAufPaket(k, f || o, vergeben(k));
        return `<tr><td class="nw"><b>${esc(k)}</b> ${esc(paketName(k))}</td><td class="r nw">${bu ? chf(bu) : "–"}</td><td class="r nw">${f ? vz(f) : "–"}</td><td class="r nw muted">${o ? vz(o) : "–"}</td><td class="r nw"><b>${bu ? chf(bu + f) : "–"}</b>${bu && f ? ` <small class="muted">${f > 0 ? "+" : ""}${((f / bu) * 100).toFixed(1).replace(".", g().VDEZ?.() ?? ",")} %</small>` : ""}</td><td><span class="tag ${w.art === "nachtrag" ? "warn" : ""}">${tr(w.art === "nachtrag" ? "Nachtrag" : "Budget")}</span></td></tr>`; }).join("")}
      </tbody></table></div>` : `<p class="muted">${tr("Noch keine Änderungen mit Kostenfolge.")}</p>`}
    </div>
    <div class="card"><div class="hd"><div><h3>${tr("Freigegeben nach Grund")}</h3><p class="sub">${tr("Planungsfehler: Regress gegenüber dem Planer prüfen.")}</p></div></div>
      ${(Object.keys(GRUND) as Aenderungsgrund[]).map(k => { const v = b.jeGrund[k] ?? 0;
        return `<div class="pl-bar"><span>${tr(GRUND[k].text)}</span><div class="btrack"><i style="width:${(Math.abs(v) / maxGrund) * 100}%;background:${v < 0 ? "var(--ok)" : k === "planung" ? "var(--bad)" : "var(--acc)"}"></i></div><b class="nw">${v ? vz(v) : "–"}</b></div>`; }).join("")}
    </div>
  </div>`;
}

/* ---------- Formulare ---------- */

function dialog(inhalt: string, onSubmit: (f: HTMLFormElement) => Promise<void>) {
  const box = document.createElement("div");
  box.className = "modal pl-modal";
  box.innerHTML = `<form class="card" role="dialog" aria-modal="true">${inhalt}<p class="pl-fehler rechte-hinweis" hidden></p><div class="row-end"><button type="button" class="btn" data-x>${tr("Abbrechen")}</button><button class="btn pri">${tr("Speichern")}</button></div></form>`;
  document.body.appendChild(box);
  const form = box.querySelector("form")!;
  const zu = () => box.remove();
  box.querySelector("[data-x]")!.addEventListener("click", zu);
  box.addEventListener("keydown", e => { if (e.key === "Escape") zu(); });
  form.addEventListener("submit", async e => {
    e.preventDefault();
    try { await onSubmit(form); zu(); }
    catch (x) { const p = form.querySelector<HTMLElement>(".pl-fehler")!; p.hidden = false; p.textContent = trText((x as Error).message); }
  });
  form.querySelector<HTMLElement>("input,select,textarea")?.focus();
  return form;
}

const feld = (lb: string, html: string) => `<label class="pl-feld"><span>${lb}</span>${html}</label>`;

function planFormular(neu: () => void) {
  dialog(`<h3>${tr("Plan erfassen")}</h3>
    <div class="grid g2">${feld(tr("Plannummer"), `<input name="nr" required maxlength="40" placeholder="ARC-202">`)}${feld(tr("Disziplin"), `<select name="disziplin" class="sel">${(Object.keys(DISZIPLIN) as Disziplin[]).map(k => `<option value="${k}">${tr(DISZIPLIN[k].text)}</option>`).join("")}</select>`)}</div>
    ${feld(tr("Titel"), `<input name="titel" required maxlength="200">`)}
    <div class="grid g2">${feld(tr("Geschoss"), `<input name="geschoss" maxlength="60">`)}${feld(tr("Massstab"), `<input name="massstab" maxlength="20" placeholder="1:50">`)}</div>`,
    async f => {
      const v = (n: string) => (f.elements.namedItem(n) as HTMLInputElement).value.trim();
      await quelle().neuerPlan({ nr: v("nr"), titel: v("titel"), disziplin: v("disziplin") as Disziplin, geschoss: v("geschoss"), massstab: v("massstab") });
      meldung(tr("Plan erfasst")); neu();
    });
}

function kostenZeile(): string {
  const P = (g().VD?.P ?? []) as { k: string; n: string }[];
  return `<div class="pl-kz"><select class="sel" name="bkp">${P.map(p => `<option value="${p.k}">${esc(p.k)} ${esc(p.n)}</option>`).join("")}</select>
    <input name="ebkp" maxlength="3" placeholder="eBKP-H" pattern="[A-JVWYZa-jvwyz][0-9]{2}" title="${esc(tr("z. B. G02"))}">
    <input name="ktext" maxlength="200" placeholder="${esc(tr("Leistung"))}">
    <input name="betrag" type="number" step="100" required placeholder="${esc(tr("CHF, minus = Einsparung"))}">
    <button type="button" class="btn sm" data-kweg aria-label="${esc(tr("Zeile entfernen"))}">×</button></div>`;
}

function revisionFormular(p: Plan, neu: () => void) {
  const f = dialog(`<h3>${tr("Neue Revision für {p}", { p: esc(p.nr) })}</h3>
    ${feld(tr("Was wurde geändert?"), `<textarea name="beschreibung" rows="2" required maxlength="2000"></textarea>`)}
    ${feld(tr("Verfasser (Büro)"), `<input name="verfasser" maxlength="200">`)}
    <label class="pl-check"><input type="checkbox" name="mitKosten"> ${tr("Änderung mit Kosten- oder Terminfolge")}</label>
    <div class="pl-aenderung" hidden>
      <div class="grid g2">${feld(tr("Grund"), `<select name="grund" class="sel">${(Object.keys(GRUND) as Aenderungsgrund[]).map(k => `<option value="${k}">${tr(GRUND[k].text)}</option>`).join("")}</select>`)}${feld(tr("Terminfolge (Arbeitstage)"), `<input name="termin" type="number" min="0" max="1000" value="0">`)}</div>
      <div class="pl-kzs">${kostenZeile()}</div>
      <button type="button" class="btn sm" data-kplus>${tr("Kostenzeile hinzufügen")}</button>
      <p class="muted" style="font-size:12px">${tr("Die Freigabestufe der Bauherrschaft folgt dem Betrag der Kostenfolge (gleiche Wertgrenzen wie bei Vergaben).")}</p>
    </div>`,
    async form => {
      const v = (n: string) => (form.elements.namedItem(n) as HTMLInputElement).value.trim();
      const mit = (form.elements.namedItem("mitKosten") as HTMLInputElement).checked;
      let aenderung: Aenderung | null = null;
      if (mit) {
        const kosten = [...form.querySelectorAll<HTMLElement>(".pl-kz")].map(z => {
          const q = (n: string) => (z.querySelector(`[name=${n}]`) as HTMLInputElement).value.trim();
          const e = q("ebkp").toUpperCase();
          return { bkp: q("bkp"), betrag: Number(q("betrag")), ...(e ? { ebkp: e } : {}), ...(q("ktext") ? { text: q("ktext") } : {}) };
        }).filter(k => Number.isFinite(k.betrag) && k.betrag !== 0);
        aenderung = { grund: v("grund") as Aenderungsgrund, termin_tage: Math.max(0, Math.round(Number(v("termin")) || 0)), kosten };
      }
      await quelle().neueRevision(p.id, { beschreibung: v("beschreibung"), verfasser: v("verfasser"), aenderung });
      meldung(tr("Revision erfasst, wartet auf Freigabe")); neu();
    });
  const box = f.querySelector<HTMLElement>(".pl-aenderung")!, kz = f.querySelector<HTMLElement>(".pl-kzs")!;
  f.querySelector<HTMLInputElement>("[name=mitKosten]")!.addEventListener("change", e => {
    box.hidden = !(e.target as HTMLInputElement).checked;
    box.querySelectorAll<HTMLInputElement>("[name=betrag]").forEach(i => { i.required = !box.hidden; });
  });
  box.querySelectorAll<HTMLInputElement>("[name=betrag]").forEach(i => { i.required = false; });
  f.addEventListener("click", e => {
    const t = e.target as Element;
    if (t.closest("[data-kplus]")) { kz.insertAdjacentHTML("beforeend", kostenZeile()); }
    const w = t.closest("[data-kweg]"); if (w && kz.children.length > 1) w.parentElement!.remove();
  });
}

/** Ereignisse des Reiters (einmal je Anzeige gebunden) */
export function bindePlaene(host: HTMLElement, d: PlanDaten, neu: () => void) {
  host.querySelector<HTMLSelectElement>("#plperson")?.addEventListener("change", e => { waehlePerson((e.target as HTMLSelectElement).value); neu(); });
  host.onclick = async e => {
    const t = e.target as Element;
    if (t.closest("#plneu")) { planFormular(neu); return; }
    const nr = t.closest<HTMLElement>("[data-neurev]"); if (nr) { revisionFormular(d.plaene.find(p => p.id === nr.dataset.neurev)!, neu); return; }
    const fr = t.closest<HTMLElement>("[data-pfrei],[data-pzurueck]");
    if (fr) {
      const id = fr.dataset.pfrei ?? fr.dataset.pzurueck!, rolle = fr.dataset.plrolle as "planung" | "bauherr", ok = !!fr.dataset.pfrei;
      const k = await frage(ok ? tr("Revision freigeben") : tr("Revision zurückweisen"), ok ? tr("Optionaler Kommentar zur Freigabe (steht im Prüfprotokoll).") : tr("Bitte begründen, damit die Planung die Revision überarbeiten kann."), !ok);
      if (k === null) return;
      try { await quelle().freigabe(id, rolle, ok ? "freigegeben" : "zurueckgewiesen", k); meldung(ok ? tr("Freigabe gespeichert") : tr("Revision zurückgewiesen")); neu(); }
      catch (x) { meldung(trText((x as Error).message), "fehler"); }
      return;
    }
    const z = t.closest<HTMLElement>("[data-pzeige]"); if (z) { offen = z.dataset.pzeige!; neu(); return; }
    const row = t.closest<HTMLElement>("tr[data-plan]");
    if (row && !t.closest("button,a,select,input")) { offen = offen === row.dataset.plan ? null : row.dataset.plan!; neu(); }
  };
}
