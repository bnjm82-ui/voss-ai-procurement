/** Druckbarer Vergabeantrag je BKP-Paket (Browser-Druck, auch als PDF speicherbar). */
import type { Analyse } from "./angebote";
import { esc } from "./ui";
import { loc, sprache, tr, trText } from "./i18n";

export function druckeVergabeantrag(bkp: string, o: { projekt: string; analyse?: Analyse; analyseQuelle?: string; protokoll: string[] }) {
  const g = window as any, VE = g.VE, VD = g.VD;
  const p = VD.P.find((x: any) => x.k === bkp);
  if (!p) return;
  const m = VE.vergleich(bkp), R = VE.bewertung(m), lv = VE.level(p), best = m.bid[R[0].i];
  const regeln = lv.f.map((id: string) => VE.REGELN.find((r: any) => r.id === id)?.t ?? id);
  const heute = new Date().toLocaleDateString(loc());
  const B = (k: string) => tr("BKP {k}", { k });
  const html = `<article class="antrag" lang="${sprache()}">
    <header><div><small>${esc(o.projekt)}</small><h1>${tr("Vergabeantrag")} ${esc(B(p.k))} ${esc(p.n)}</h1></div><div class="r"><small>${tr("Erstellt {d}", { d: heute })}</small><b class="stufe">${tr("Stufe {s}", { s: VE.STUFE[lv.l] })}</b></div></header>
    <table class="kv"><tbody>
      <tr><th>${tr("Leistung")}</th><td>${esc(p.n)}${p.q ? ` · ${esc(p.q)}` : ""} · ${esc(VE.ART[p.a] ?? p.a)}</td><th>${tr("Beschaffungsmuster")}</th><td>${esc(VE.MUSTER[p.kr])} (Kraljic ${esc(tr(p.kr))})</td></tr>
      <tr><th>${tr("Budget (KV)")}</th><td>${VE.chf(p.b)}</td><th>${tr("Bestplatziert")}</th><td>${VE.chf(best.total)} · ${esc(best.name)} (${VE.pct((best.total / p.b - 1) * 100)} ${tr("zum Budget")})</td></tr>
      <tr><th>${tr("Freigabe durch")}</th><td>${esc(VE.STUFE_WER[lv.l])}</td><th>${tr("Ausgelöste Regeln")}</th><td>${regeln.length ? regeln.map(esc).join("; ") : tr("keine")}</td></tr>
      <tr><th>${tr("Grundlage")}</th><td colspan="3">${m.quelle === "angebote" ? tr("{n} eingelesene Angebote", { n: m.bid.length }) : tr("Simulierte Angebote (Referenzszenario), keine echten Offerten")}</td></tr>
    </tbody></table>
    <h2>${tr("Angebotsvergleich")}</h2>
    <table class="liste"><thead><tr><th>${tr("Rang")}</th><th>${tr("Bieter")}</th><th class="r">${tr("Angebot netto")}</th><th class="r">${tr("Vergleichspreis")}</th><th class="r">${tr("Preis")}</th><th class="r">${tr("Termin")}</th><th class="r">${tr("Qualität")}</th><th class="r">${tr("Nachh.")}</th><th class="r">${tr("Punkte")}</th></tr></thead><tbody>
      ${R.map((r: any, i: number) => { const b = m.bid[r.i]; return `<tr${i === 0 ? ' class="erst"' : ""}><td>${i + 1}</td><td>${esc(b.name)}${b.flags?.length ? `<br><small>${b.flags.map((f: any) => esc(trText(f.t))).join("; ")}</small>` : ""}</td><td class="r">${VE.chf(b.total)}</td><td class="r">${VE.chf(r.cmp)}</td><td class="r">${VE.n2(r.pr)}</td><td class="r">${VE.n2(b.termin)}</td><td class="r">${VE.n2(b.quali)}</td><td class="r">${VE.n2(b.nachh)}</td><td class="r"><b>${VE.n2(r.s)}</b></td></tr>`; }).join("")}
    </tbody></table>
    <p class="klein">${tr("Punkte je Kriterium 0 bis 5. Gewichtung: Preis 60 %, Termin 20 %, Qualität 15 %, Nachhaltigkeit 5 %. Fehlende Positionen sind im Vergleichspreis zum KV-Preis eingerechnet.")}</p>
    ${o.analyse ? `<h2>${tr("Analyse")} (${esc(o.analyseQuelle ?? "")})</h2><p><b>${tr("Empfehlung: {b}.", { b: esc(o.analyse.empfehlung.bieter) })}</b> ${esc(o.analyse.empfehlung.begruendung)}</p><p>${esc(o.analyse.zusammenfassung)}</p>
      ${o.analyse.risiken.length ? `<p><b>${tr("Risiken:")}</b></p><ul>${o.analyse.risiken.map(r => `<li>${esc(tr(r.schwere))}: ${esc(r.titel)}. ${esc(r.beschreibung)}</li>`).join("")}</ul>` : ""}
      ${o.analyse.verhandlung.length ? `<p><b>${tr("Verhandlung:")}</b></p><ul>${o.analyse.verhandlung.map(v => `<li>${esc(v)}</li>`).join("")}</ul>` : ""}` : ""}
    ${o.protokoll.length ? `<h2>${tr("Bisherige Entscheide")}</h2><ul>${o.protokoll.map(z => `<li>${z}</li>`).join("")}</ul>` : ""}
    <h2>${tr("Antrag")}</h2><p>${tr("Vergabe an <b>{b}</b> zum Betrag von <b>{v}</b> netto.", { b: esc(best.name), v: VE.chf(best.total) })}</p>
    <div class="unterschriften"><div>${tr("Antrag Einkauf")}<br><br>${tr("Datum, Unterschrift")}</div><div>${tr("Freigabe")} ${esc(VE.STUFE_WER[lv.l])}<br><br>${tr("Datum, Unterschrift")}</div></div>
    <footer>Voss AI Procurement · ${tr("Die KI bereitet vor, entschieden wird nach Freigabestufe durch Menschen. Massgebend ist das Prüfprotokoll.")}</footer>
  </article>`;
  document.querySelector("#druck")?.remove();
  const box = document.createElement("div");
  box.id = "druck"; box.innerHTML = html;
  document.body.appendChild(box);
  const weg = () => { box.remove(); window.removeEventListener("afterprint", weg); };
  window.addEventListener("afterprint", weg);
  window.print();
}
