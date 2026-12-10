/** Druckbarer Vergabeantrag je BKP-Paket (Browser-Druck, auch als PDF speicherbar). */
import type { Analyse } from "./angebote";
import { esc } from "./ui";

export function druckeVergabeantrag(bkp: string, o: { projekt: string; analyse?: Analyse; analyseQuelle?: string; protokoll: string[] }) {
  const g = window as any, VE = g.VE, VD = g.VD;
  const p = VD.P.find((x: any) => x.k === bkp);
  if (!p) return;
  const m = VE.vergleich(bkp), R = VE.bewertung(m), lv = VE.level(p), best = m.bid[R[0].i];
  const regeln = lv.f.map((id: string) => VE.REGELN.find((r: any) => r.id === id)?.t ?? id);
  const heute = new Date().toLocaleDateString("de-CH");
  const html = `<article class="antrag">
    <header><div><small>${esc(o.projekt)}</small><h1>Vergabeantrag BKP ${esc(p.k)} ${esc(p.n)}</h1></div><div class="r"><small>Erstellt ${heute}</small><b class="stufe">Stufe ${VE.STUFE[lv.l]}</b></div></header>
    <table class="kv"><tbody>
      <tr><th>Leistung</th><td>${esc(p.n)}${p.q ? ` · ${esc(p.q)}` : ""} · ${esc(VE.ART[p.a] ?? p.a)}</td><th>Beschaffungsmuster</th><td>${esc(VE.MUSTER[p.kr])} (Kraljic ${esc(p.kr)})</td></tr>
      <tr><th>Budget (KV)</th><td>${VE.chf(p.b)}</td><th>Bestplatziert</th><td>${VE.chf(best.total)} · ${esc(best.name)} (${VE.pct((best.total / p.b - 1) * 100)} zum Budget)</td></tr>
      <tr><th>Freigabe durch</th><td>${esc(VE.STUFE_WER[lv.l])}</td><th>Ausgelöste Regeln</th><td>${regeln.length ? regeln.map(esc).join("; ") : "keine"}</td></tr>
      <tr><th>Grundlage</th><td colspan="3">${m.quelle === "angebote" ? `${m.bid.length} eingelesene Angebote` : "Simulierte Angebote (Referenzszenario), keine echten Offerten"}</td></tr>
    </tbody></table>
    <h2>Angebotsvergleich</h2>
    <table class="liste"><thead><tr><th>Rang</th><th>Bieter</th><th class="r">Angebot netto</th><th class="r">Vergleichspreis</th><th class="r">Preis</th><th class="r">Termin</th><th class="r">Qualität</th><th class="r">Nachh.</th><th class="r">Punkte</th></tr></thead><tbody>
      ${R.map((r: any, i: number) => { const b = m.bid[r.i]; return `<tr${i === 0 ? ' class="erst"' : ""}><td>${i + 1}</td><td>${esc(b.name)}${b.flags?.length ? `<br><small>${b.flags.map((f: any) => esc(f.t)).join("; ")}</small>` : ""}</td><td class="r">${VE.chf(b.total)}</td><td class="r">${VE.chf(r.cmp)}</td><td class="r">${VE.n2(r.pr)}</td><td class="r">${VE.n2(b.termin)}</td><td class="r">${VE.n2(b.quali)}</td><td class="r">${VE.n2(b.nachh)}</td><td class="r"><b>${VE.n2(r.s)}</b></td></tr>`; }).join("")}
    </tbody></table>
    <p class="klein">Punkte je Kriterium 0 bis 5. Gewichtung: Preis 60 %, Termin 20 %, Qualität 15 %, Nachhaltigkeit 5 %. Fehlende Positionen sind im Vergleichspreis zum KV-Preis eingerechnet.</p>
    ${o.analyse ? `<h2>Analyse (${esc(o.analyseQuelle ?? "")})</h2><p><b>Empfehlung: ${esc(o.analyse.empfehlung.bieter)}.</b> ${esc(o.analyse.empfehlung.begruendung)}</p><p>${esc(o.analyse.zusammenfassung)}</p>
      ${o.analyse.risiken.length ? `<p><b>Risiken:</b></p><ul>${o.analyse.risiken.map(r => `<li>${esc(r.schwere)}: ${esc(r.titel)}. ${esc(r.beschreibung)}</li>`).join("")}</ul>` : ""}
      ${o.analyse.verhandlung.length ? `<p><b>Verhandlung:</b></p><ul>${o.analyse.verhandlung.map(v => `<li>${esc(v)}</li>`).join("")}</ul>` : ""}` : ""}
    ${o.protokoll.length ? `<h2>Bisherige Entscheide</h2><ul>${o.protokoll.map(z => `<li>${z}</li>`).join("")}</ul>` : ""}
    <h2>Antrag</h2><p>Vergabe an <b>${esc(best.name)}</b> zum Betrag von <b>${VE.chf(best.total)}</b> netto.</p>
    <div class="unterschriften"><div>Antrag Einkauf<br><br>Datum, Unterschrift</div><div>Freigabe ${esc(VE.STUFE_WER[lv.l])}<br><br>Datum, Unterschrift</div></div>
    <footer>Voss AI Procurement · Die KI bereitet vor, entschieden wird nach Freigabestufe durch Menschen. Massgebend ist das Prüfprotokoll.</footer>
  </article>`;
  document.querySelector("#druck")?.remove();
  const box = document.createElement("div");
  box.id = "druck"; box.innerHTML = html;
  document.body.appendChild(box);
  const weg = () => { box.remove(); window.removeEventListener("afterprint", weg); };
  window.addEventListener("afterprint", weg);
  window.print();
}
