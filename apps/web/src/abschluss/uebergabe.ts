/**
 * Ansicht „Übergabe“ (#/uebergabe): Schlussabrechnung je Paket mit Freigabe, Garantien und Fristen,
 * Wartungsplan (Kalenderdatei), Übergabeunterlagen mit Dokumenten, Übergabe an den Eigentümer und Dossier (ZIP).
 */
import {
  garantien, schlussabrechnung, uebergabeStand, unterlagenListe, wartungIcs, wartungsplan, isoDatum,
  type AbrechnungStatus, type FristStatus, type UebergabeDaten, type UnterlagenStatus
} from "@voss/core";
import { loc, tr, trText } from "../i18n";
import { bestaetige, esc, frage, meldung } from "../ui";
import { darf, dokumentInhalt, dokumente, dokumentMax, ich, lade, ladeHoch, loescheDokument, merkeUebergabe, server, speichereUebergabe, uebergabe, uebergib, gibFrei, VD } from "./daten";
import { dossier, ladeDatei } from "./bericht";
import { zahl } from "./nachhaltigkeit";

type Reiter = "abrechnung" | "garantien" | "wartung" | "unterlagen";
let reiter: Reiter = "abrechnung";
const REITER: Record<Reiter, string> = { abrechnung: "Schlussabrechnung", garantien: "Garantien und Fristen", wartung: "Wartungsplan", unterlagen: "Unterlagen" };
export const ABR_STATUS: Record<AbrechnungStatus, string> = { offen: "offen", eingereicht: "eingereicht", geprueft: "geprüft", freigegeben: "freigegeben" };
const FRIST: Record<FristStatus, [string, string]> = { offen: ["ohne Abnahme", ""], laeuft: ["läuft", "okk"], bald: ["läuft bald ab", "warn"], abgelaufen: ["abgelaufen", ""] };
const UNT: Record<UnterlagenStatus, string> = { fehlt: "fehlt", vorhanden: "vorhanden", entfaellt: "entfällt" };

const VE = () => (window as any).VE;
const chf = (v: number) => VE().chf(v);
export const datum = (iso: string | null | undefined) => (iso ? new Date(iso.length === 10 ? iso + "T00:00:00" : iso).toLocaleDateString(loc()) : "–");
export const heute = () => isoDatum(new Date());
const kpi = (lb: string, v: string, d: string) => `<div class="card kpi"><div class="lb">${lb}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;
const wer = () => ich() ? `${ich()!.name} (${ich()!.rolleText})` : tr("Demo");
/** Freigabe der Schlussabrechnung über Schwelle B durch die Geschäftsleitung */
const gl = (betrag: number) => betrag > (VE()?.state?.B ?? 150000);

const FELD: Record<string, string> = { nachtraege: tr("Nachträge"), abzuege: tr("Abzüge"), akonto: tr("Akonto bezahlt") };
const intervall = (m: number) => (m === 12 ? tr("jährlich") : m % 12 === 0 ? tr("alle {n} Jahre", { n: m / 12 }) : tr("alle {n} Monate", { n: m }));

function abrechnungHTML(d: UebergabeDaten, gesperrt: boolean) {
  const A = schlussabrechnung(VD().P, d), kann = darf.bearbeiten() && !gesperrt;
  const zahlFeld = (k: string, f: string, v: number, frei: boolean) => `<input class="ab-betrag" type="number" step="100" data-ab="${esc(k)}:${f}" value="${Math.round(v)}" ${kann && !frei ? "" : "disabled"} aria-label="${esc(FELD[f]! + " BKP " + k)}">`;
  return `<div class="tbl"><table class="ab-tab"><thead><tr><th>${tr("BKP")}</th><th>${tr("Leistung")}</th><th class="r">${tr("Werkvertrag")}</th><th class="r">${tr("Nachträge")}</th><th class="r">${tr("Abzüge")}</th><th class="r">${tr("Schlussabrechnung")}</th><th class="r">${tr("Akonto bezahlt")}</th><th class="r">${tr("Restzahlung")}</th><th>${tr("Abnahme")}</th><th>${tr("Status")}</th></tr></thead><tbody>
    ${A.zeilen.map(z => { const frei = z.status === "freigegeben", stufeGl = gl(z.schluss);
      return `<tr><td><span class="chip">${esc(z.k)}</span></td><td>${esc(z.n)}</td><td class="r">${chf(z.werkvertrag)}</td>
      <td class="r">${zahlFeld(z.k, "nachtraege", z.nachtraege, frei)}</td><td class="r">${zahlFeld(z.k, "abzuege", z.abzuege, frei)}</td>
      <td class="r"><b>${chf(z.schluss)}</b><br><small style="color:var(${z.abw_pct > 0 ? "--bad" : "--ok"})">${VE().pct(z.abw_pct)} ${tr("zum Budget")}</small></td>
      <td class="r">${zahlFeld(z.k, "akonto", z.akonto, frei)}</td><td class="r">${chf(z.rest)}</td>
      <td><input type="date" data-ab="${esc(z.k)}:abnahme" value="${esc(z.abnahme)}" ${kann && !frei ? "" : "disabled"} aria-label="${esc(tr("Abnahme") + " BKP " + z.k)}"></td>
      <td class="nw">${frei ? `<span class="tag okk" data-tip="${esc(z.freigabe ? `${z.freigabe.von}, ${datum(z.freigabe.am)}` : "")}">✓ ${tr("freigegeben")}</span>`
        : `<select class="sel" data-ab="${esc(z.k)}:status" ${kann ? "" : "disabled"}>${(["offen", "eingereicht", "geprueft"] as AbrechnungStatus[]).map(s => `<option value="${s}" ${s === z.status ? "selected" : ""}>${tr(ABR_STATUS[s])}</option>`).join("")}</select>
          ${z.status === "geprueft" && !gesperrt ? `<button class="btn sm pri" data-frei="${esc(z.k)}" ${darf.freigeben(stufeGl) ? "" : "disabled"} data-tip="${esc(stufeGl ? tr("Über Schwelle B: Freigabe durch die Geschäftsleitung") : tr("Freigabe durch Einkaufsleitung oder Geschäftsleitung"))}">${tr("Freigeben")}</button>` : ""}`}</td></tr>`; }).join("")}
    <tr class="sum"><td></td><td>${tr("Total")}</td><td class="r">${chf(A.total.werkvertrag)}</td><td class="r">${chf(A.total.nachtraege)}</td><td class="r">${chf(A.total.abzuege)}</td><td class="r">${chf(A.total.schluss)}</td><td class="r">${chf(A.total.akonto)}</td><td class="r">${chf(A.total.rest)}</td><td></td><td></td></tr>
    </tbody></table></div>
    <p class="foot-note">${tr("Schlussabrechnung = Werkvertrag + Nachträge − Abzüge. Bis Schwelle B gibt die Einkaufsleitung frei, darüber die Geschäftsleitung. Jede Freigabe steht im Prüfprotokoll.")}</p>`;
}

function garantienHTML(d: UebergabeDaten) {
  const G = garantien(VD().P, d, heute());
  return `<div class="explain"><div class="ic">i</div><div><b>${tr("Fristen nach SIA 118, sofern Vertragsbestandteil.")}</b> ${tr("Garantiefrist (Rügefrist) 2 Jahre ab Abnahme, Verjährung 5 Jahre. Sicherheit als Solidarbürgschaft bis zum Ende der Garantiefrist. Abweichende Regeln im Werkvertrag gehen vor.")}</div></div>
    <div class="tbl"><table><thead><tr><th>${tr("BKP")}</th><th>${tr("Leistung")}</th><th>${tr("Abnahme")}</th><th>${tr("Garantiefrist bis")}</th><th>${tr("Verjährung bis")}</th><th class="r">${tr("Sicherheit")}</th><th>${tr("Status")}</th></tr></thead><tbody>
    ${G.map(g => `<tr><td><span class="chip">${esc(g.k)}</span></td><td>${esc(g.n)}${g.art === "L" ? ` <small class="muted">(${tr("Lieferung: Gewährleistung 2 Jahre")})</small>` : ""}</td><td>${datum(g.abnahme)}</td><td>${datum(g.ruegefrist_bis)}</td><td>${datum(g.verjaehrung_bis)}</td><td class="r nw">${g.sicherheit ? chf(g.sicherheit) : "–"}</td>
      <td><span class="tag ${FRIST[g.status][1]}">${tr(FRIST[g.status][0])}${g.tage != null && g.tage >= 0 ? ` · ${tr("{n} Tage", { n: g.tage })}` : ""}</span></td></tr>`).join("")}
    </tbody></table></div>
    <p class="foot-note">${tr("Vor Ablauf der Garantiefrist: gemeinsame Garantieabnahme ansetzen und Mängel schriftlich rügen.")}</p>`;
}

function wartungHTML(d: UebergabeDaten) {
  const W = wartungsplan(VD().P, d, heute(), 5);
  return `<div class="hd" style="margin-bottom:10px"><p class="sub">${tr("Wiederkehrende Arbeiten für Eigentümer, Verwaltung und Hauswartung, ab Abnahme gerechnet.")}</p><button class="btn sm" data-ics>${tr("Kalender exportieren (.ics)")}</button></div>
    <div class="tbl"><table><thead><tr><th>${tr("BKP")}</th><th>${tr("Aufgabe")}</th><th>${tr("Zuständig")}</th><th>${tr("Intervall")}</th><th>${tr("Nächste Termine")}</th></tr></thead><tbody>
    ${W.map(w => `<tr><td><span class="chip">${esc(w.k)}</span></td><td>${esc(tr(w.text))}</td><td>${esc(tr(w.wer))}</td><td class="nw">${intervall(w.monate)}</td><td>${w.naechste.slice(0, 3).map(datum).join(", ") || "–"}</td></tr>`).join("")}
    </tbody></table></div>`;
}

function unterlagenHTML(d: UebergabeDaten, gesperrt: boolean) {
  const L = unterlagenListe(VD().P), D = dokumente(), kann = darf.bearbeiten() && !gesperrt;
  const gruppen = new Map<string, typeof L>();
  for (const u of L) { const g = u.k ?? ""; gruppen.set(g, [...(gruppen.get(g) ?? []), u]); }
  const P = VD().P;
  return `<p class="sub" style="margin-bottom:12px">${tr("Dateien bis {m} MB: PDF, Bilder, Office, CSV, ZIP.", { m: Math.round(dokumentMax() / 1024 / 1024) })}${server() ? "" : " " + tr("In der Offline-Demo bleiben Dateien nur bis zum Neuladen.")}</p>
    <div class="ab-unterlagen">${[...gruppen].map(([k, U]) => `<section><h4>${k ? `<span class="chip">${esc(k)}</span> ${esc(P.find(p => p.k === k)?.n ?? "")}` : tr("Projekt")}</h4><ul>
      ${U.map(u => { const e = d.unterlagen[u.key] ?? { status: "fehlt" as UnterlagenStatus }, dok = e.dokument ? D.find(x => x.id === e.dokument) : undefined;
        return `<li class="${e.status}"><span class="ab-dot" aria-hidden="true">${e.status === "fehlt" ? "○" : "✓"}</span><span class="t">${esc(tr(u.text))}${dok ? `<br><a href="#" data-dl="${dok.id}">📄 ${esc(dok.dateiname)}</a> <small class="muted">${Math.max(1, Math.round(dok.groesse / 1024))} KB</small>${darf.loeschen() && !gesperrt ? ` <button class="lnk" data-del="${dok.id}" aria-label="${esc(tr("Dokument löschen"))}">✕</button>` : ""}` : ""}</span>
          <select class="sel" data-unt="${esc(u.key)}" ${kann ? "" : "disabled"} aria-label="${esc(tr(u.text))}">${(Object.keys(UNT) as UnterlagenStatus[]).map(s => `<option value="${s}" ${s === e.status ? "selected" : ""}>${tr(UNT[s])}</option>`).join("")}</select>
          ${kann ? `<label class="btn sm">${tr("Hochladen")}<input type="file" hidden data-up="${esc(u.key)}" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.zip,.docx,.xlsx,.doc,.xls"></label>` : ""}</li>`; }).join("")}
    </ul></section>`).join("")}</div>`;
}

function html(): string {
  const d = uebergabe(), P = VD().P, A = schlussabrechnung(P, d), st = uebergabeStand(P, d), gesperrt = !!d.uebergeben;
  const sicherheiten = garantien(P, d, heute()).reduce((a, g) => a + g.sicherheit, 0);
  return `<div class="grid g4" style="margin-bottom:18px">
    ${kpi(tr("Schlussabrechnung"), VE().chfk(A.total.schluss), `<b class="${A.abw_pct > 0 ? "dn" : "up"}">${VE().pct(A.abw_pct)}</b> ${tr("zum Budget")} · ${tr("Nachträge {v}", { v: VE().chfk(A.total.nachtraege) })}`)}
    ${kpi(tr("Restzahlungen"), VE().chfk(A.total.rest), tr("nach Akonto {v}", { v: VE().chfk(A.total.akonto) }))}
    ${kpi(tr("Freigegeben"), `${st.abrechnung.freigegeben}/${st.abrechnung.gesamt}`, tr("{g} geprüft · {e} eingereicht · {o} offen", { g: A.status.geprueft, e: A.status.eingereicht, o: A.status.offen }))}
    ${kpi(tr("Unterlagen"), `${st.unterlagen.erledigt}/${st.unterlagen.gesamt}`, tr("Sicherheiten {v}", { v: VE().chfk(sicherheiten) }))}
  </div>
  <div class="card ab-bereit" style="margin-bottom:18px">
    ${gesperrt ? `<div class="stamp">✓ ${tr("Übergeben an {e} am {d} durch {p}", { e: esc(d.uebergeben!.empfaenger), d: datum(d.uebergeben!.am), p: esc(d.uebergeben!.von) })}</div>${d.uebergeben!.bemerkung ? `<p class="sub">${tr("Vorbehalt")}: ${esc(d.uebergeben!.bemerkung)}</p>` : ""}
      <div class="row-end"><button class="btn pri" data-dossier>${tr("Übergabedossier herunterladen (ZIP)")}</button></div>`
    : `<div class="hd"><div><h3>${tr("Übergabe an den Eigentümer")}</h3><p class="sub">${st.bereit ? tr("Alles bereit: Abrechnungen freigegeben, Unterlagen vollständig.") : tr("Noch offen: {a} Abrechnungen, {u} Unterlagen, {n} Pakete ohne Abnahme.", { a: st.abrechnung.gesamt - st.abrechnung.freigegeben, u: st.fehlend.length, n: st.ohneAbnahme })}</p></div><span class="tag ${st.bereit ? "okk" : "warn"}">${Math.round(st.anteil * 100)} %</span></div>
      <div class="ab-meter"><i style="width:${(st.anteil * 100).toFixed(1)}%;background:var(${st.bereit ? "--ok" : "--acc"})"></i></div>
      <div class="ab-form" style="margin-top:14px">
        <label>${tr("Eigentümer")}<input data-eig="name" value="${esc(d.eigentuemer.name)}" maxlength="200" ${darf.bearbeiten() ? "" : "disabled"}></label>
        <label>${tr("Kontakt")}<input data-eig="kontakt" value="${esc(d.eigentuemer.kontakt)}" maxlength="300" ${darf.bearbeiten() ? "" : "disabled"}></label>
      </div>
      <div class="row-end" style="margin-top:12px"><button class="btn" data-dossier>${tr("Dossier-Vorschau (ZIP)")}</button><button class="btn pri" data-uebergeben ${darf.uebergeben() ? "" : "disabled"} data-tip="${esc(tr("Bestätigt die Geschäftsleitung; danach sind Abrechnung und Unterlagen gesperrt"))}">${tr("An Eigentümer übergeben")}</button></div>`}
  </div>
  <div class="card"><div class="hd"><div class="seg" role="tablist">${(Object.keys(REITER) as Reiter[]).map(r => `<button type="button" role="tab" aria-selected="${r === reiter}" class="${r === reiter ? "on" : ""}" data-reiter="${r}">${tr(REITER[r])}</button>`).join("")}</div></div>
    ${reiter === "abrechnung" ? abrechnungHTML(d, gesperrt) : reiter === "garantien" ? garantienHTML(d) : reiter === "wartung" ? wartungHTML(d) : unterlagenHTML(d, gesperrt)}
  </div>`;
}

export function uebergabeView() {
  return {
    title: tr("Übergabe"), crumb: tr("Schlussabrechnung, Garantien, Wartung, Unterlagen"),
    html: `<div id="ab-u"><p class="sub">${tr("Lädt …")}</p></div>`,
    mount() {
      const box = document.querySelector<HTMLElement>("#ab-u")!;
      const zeige = () => { if (box.isConnected) box.innerHTML = html(); };
      const fehler = async (e: unknown) => { meldung(trText((e as Error).message), "fehler"); try { await lade(true); } catch { /* bleibt */ } zeige(); };
      const tu = async (f: () => Promise<unknown>, ok?: string) => { try { await f(); if (ok) meldung(ok); zeige(); } catch (e) { await fehler(e); } };
      let timer: ReturnType<typeof setTimeout> | undefined, offen: (() => Promise<void>) | null = null;
      const spaeter = (d: UebergabeDaten) => { merkeUebergabe(d); clearTimeout(timer); offen = () => { offen = null; return tu(() => speichereUebergabe(d)); }; timer = setTimeout(() => offen?.(), 700); };
      lade().then(zeige).catch(e => { box.innerHTML = `<div class="card"><p class="sub">${esc((e as Error).message)}</p></div>`; });

      const klick = async (e: Event) => {
        const t = e.target as HTMLElement;
        const r = t.closest<HTMLElement>("[data-reiter]");
        if (r) { reiter = r.dataset.reiter as Reiter; return zeige(); }
        const f = t.closest<HTMLElement>("[data-frei]");
        if (f) {
          const k = f.dataset.frei!, z = schlussabrechnung(VD().P, uebergabe()).zeilen.find(x => x.k === k)!;
          if (!(await bestaetige(tr("Schlussabrechnung freigeben"), tr("BKP {k}: {v}, Restzahlung {r}. Die Freigabe steht im Prüfprotokoll und kann nicht geändert werden.", { k, v: chf(z.schluss), r: chf(z.rest) }), tr("Freigeben")))) return;
          return tu(() => gibFrei(k, wer()), tr("Schlussabrechnung freigegeben"));
        }
        if (t.closest("[data-uebergeben]")) {
          const st = uebergabeStand(VD().P, uebergabe()), name = uebergabe().eigentuemer.name;
          if (!name) return meldung(tr("Bitte zuerst den Eigentümer erfassen"), "fehler");
          let bemerkung = "";
          if (!st.bereit) {
            const b = await frage(tr("Übergabe mit Vorbehalt"), tr("Es sind noch Punkte offen. Bitte den Vorbehalt beschreiben (z. B. welche Unterlagen bis wann folgen)."));
            if (b === null) return;
            bemerkung = b;
          } else if (!(await bestaetige(tr("An Eigentümer übergeben"), tr("Übergabe an {e}. Danach sind Abrechnung und Unterlagen gesperrt.", { e: name }), tr("Übergeben")))) return;
          return tu(() => uebergib(name, bemerkung, wer()), tr("Projekt übergeben"));
        }
        if (t.closest("[data-dossier]")) return tu(() => dossier());
        if (t.closest("[data-ics]")) return ladeDatei(`wartungsplan-${VD().projekt.kurz || "projekt"}.ics`, wartungIcs(wartungsplan(VD().P, uebergabe(), heute(), 5), VD().projekt.name), "text/calendar");
        const dl = t.closest<HTMLElement>("[data-dl]");
        if (dl) {
          e.preventDefault();
          const d = dokumente().find(x => x.id === dl.dataset.dl), b = await dokumentInhalt(dl.dataset.dl!);
          if (d && b) ladeDatei(d.dateiname, b, d.mime); else meldung(tr("Dokument nicht gefunden"), "fehler");
          return;
        }
        const del = t.closest<HTMLElement>("[data-del]");
        if (del && (await bestaetige(tr("Dokument löschen"), tr("Das Dokument wird gelöscht. Der Vorgang steht im Prüfprotokoll."), tr("Löschen")))) return tu(() => loescheDokument(del.dataset.del!));
      };
      const aendern = (e: Event) => {
        const t = e.target as HTMLInputElement, d = structuredClone(uebergabe());
        if (t.dataset.up && t.files?.[0]) {
          const datei = t.files[0];
          if (datei.size > dokumentMax()) return meldung(tr("Datei zu gross (höchstens 3 MB)"), "fehler");
          return void tu(() => ladeHoch(t.dataset.up!, datei), tr("Dokument hochgeladen"));
        }
        if (t.dataset.unt) { d.unterlagen[t.dataset.unt] = { ...d.unterlagen[t.dataset.unt], status: t.value as UnterlagenStatus }; return void tu(() => speichereUebergabe(d)); }
        if (t.dataset.eig) { d.eigentuemer[t.dataset.eig as "name" | "kontakt"] = t.value.trim(); return void tu(() => speichereUebergabe(d)); }
        if (t.dataset.ab) {
          const [k, feld] = t.dataset.ab.split(":") as [string, string];
          const e0 = d.abrechnung[k] ?? { nachtraege: 0, abzuege: 0, akonto: 0, garantie_pct: VD().P.find(p => p.k === k)?.a === "L" ? 0 : 10, status: "offen" as AbrechnungStatus, abnahme: "" };
          if (feld === "status") e0.status = t.value as AbrechnungStatus;
          else if (feld === "abnahme") e0.abnahme = t.value;
          else { const v = Number(t.value); if (!Number.isFinite(v)) return; (e0 as unknown as Record<string, number>)[feld] = v; }
          d.abrechnung[k] = e0;
          if (feld === "status" || feld === "abnahme") return void tu(() => speichereUebergabe(d));
          spaeter(d); zeige();
        }
      };
      box.addEventListener("click", klick);
      box.addEventListener("change", aendern);
      return () => { clearTimeout(timer); void offen?.(); box.removeEventListener("click", klick); box.removeEventListener("change", aendern); };
    }
  };
}
