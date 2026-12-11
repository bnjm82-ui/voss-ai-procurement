/**
 * Ansicht „Nachhaltigkeit“ (#/co2): CO₂-Bilanz der Materialien je BKP mit Alternativen, Betrieb,
 * Nachweise für Minergie, Minergie-ECO, SNBS, GEAK und ESG; ESG-Bericht zum Drucken und CSV.
 */
import { alsCsv, co2Bilanz, NACHWEISE, nachweisStand, type Bauteilgruppe, type Energietraeger, type NachhaltigkeitDaten, type NachweisStatus } from "@voss/core";
import { dez, loc, tr } from "../i18n";
import { esc, meldung } from "../ui";
import { darf, demo, lade, merkeNachhaltigkeit, nachhaltigkeit, speichereNachhaltigkeit, VD } from "./daten";
import { druckeEsg, ladeDatei } from "./bericht";

export const GRUPPE: Record<Bauteilgruppe, string> = {
  rohbau: "Rohbau", huelle: "Gebäudehülle", technik: "Haustechnik", ausbau: "Innenausbau", oberflaeche: "Oberflächen",
  rueckbau: "Rückbau", ausstattung: "Ausstattung", baustelle: "Baustelle"
};
export const ENERGIE: Record<Energietraeger, string> = { waermepumpe: "Wärmepumpe", fernwaerme: "Fernwärme", gas: "Erdgas", oel: "Heizöl", holz: "Holz (Pellets)" };
const STATUS: Record<NachweisStatus, string> = { offen: "offen", arbeit: "in Arbeit", erledigt: "erledigt" };

export const zahl = (v: number, d = 1) => v.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/[.,](?=\d+$)/, dez());
const kpi = (lb: string, v: string, d: string, tip?: string) => `<div class="card kpi" ${tip ? `data-tip="${esc(tip)}"` : ""}><div class="lb">${lb}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;
export const bilanz = () => co2Bilanz(VD().P, nachhaltigkeit(), VD().projekt.gf || 0);

function html(): string {
  const d = nachhaltigkeit(), B = bilanz(), kann = darf.bearbeiten();
  const ueber = B.kg_m2a > B.ziel_kg_m2a, anteil = Math.min(100, (B.kg_m2a / Math.max(0.01, B.ziel_kg_m2a)) * 100);
  const maxG = Math.max(...B.gruppen.map(g => g.t), 0.001);
  const st = nachweisStand(d);
  const dis = kann ? "" : "disabled";
  return `${demo() ? `<div class="explain"><div class="ic">i</div><div><b>${tr("Richtwerte für die Steuerung.")}</b> ${tr("Mengen aus dem Gebäudemodell, Emissionsfaktoren in der Grössenordnung der KBOB-Ökobilanzdaten. Für den Nachweis zählen die aktuelle KBOB-Liste und das Nachweistool der Zertifizierungsstelle.")}</div></div>` : ""}
  <div class="grid g4" style="margin-bottom:18px">
    ${kpi(tr("Graue Emissionen"), `${zahl(B.total_t, 0)} t`, tr("{v} kg CO₂-eq je m² EBF", { v: zahl(B.kg_m2, 0) }), tr("Herstellung und Entsorgung aller Bauteile innerhalb der Systemgrenze"))}
    ${kpi(tr("Erstellung pro Jahr"), `<span style="color:var(${ueber ? "--bad" : "--ok"})">${zahl(B.kg_m2a, 2)}</span>`, tr("kg CO₂-eq/m²a · Zielwert {z}", { z: zahl(B.ziel_kg_m2a, 1) }), tr("Amortisiert über die Nutzungsdauer der Bauteile (SIA 2032)"))}
    ${kpi(tr("Einsparpotenzial"), `${zahl(B.potenzial_t, 0)} t`, tr("−{v} kg CO₂-eq/m²a mit allen Alternativen", { v: zahl(B.potenzial_kg_m2a, 2) }))}
    ${kpi(tr("Betrieb pro Jahr"), zahl(B.betrieb_kg_m2a, 2), tr("kg CO₂-eq/m²a · {e}", { e: tr(ENERGIE[d.betrieb.energietraeger]) }), tr("Wärme und Strom, abzüglich eigener Solarstrom"))}
  </div>
  <div class="grid g2" style="margin-bottom:18px">
    <div class="card"><div class="hd"><div><h3>${tr("Zielwert Erstellung")}</h3><p class="sub">${ueber ? tr("Über dem Zielwert: Alternativen unten prüfen.") : tr("Unter dem Zielwert.")}</p></div><span class="tag ${ueber ? "warn" : "okk"}">${ueber ? "⚠ " + tr("über Ziel") : "✓ " + tr("im Ziel")}</span></div>
      <div class="ab-meter" role="img" aria-label="${esc(tr("{v} von {z} kg CO₂-eq/m²a", { v: zahl(B.kg_m2a, 2), z: zahl(B.ziel_kg_m2a, 1) }))}"><i style="width:${anteil.toFixed(1)}%;background:var(${ueber ? "--bad" : "--ok"})"></i></div>
      <p class="sub" style="margin-top:8px">${tr("{v} von {z} kg CO₂-eq/m²a", { v: zahl(B.kg_m2a, 2), z: zahl(B.ziel_kg_m2a, 1) })} · ${tr("{p} % der Pakete mit Mengen, Rest geschätzt aus Kosten", { p: Math.round(B.mengenanteil * 100) })}</p>
      <h4 style="margin:18px 0 8px">${tr("Nach Bauteilgruppe")}</h4>
      <div class="ab-balken">${B.gruppen.map(g => `<div class="z" data-tip="${esc(`${tr(GRUPPE[g.gruppe])}: ${zahl(g.t, 1)} t CO₂-eq (${Math.round(g.t / (B.total_t + B.ausstattung_t) * 100)} %)`)}"><span>${tr(GRUPPE[g.gruppe])}${g.gruppe === "ausstattung" ? ` <small class="muted">(${tr("informativ")})</small>` : ""}</span><b><i style="width:${(g.t / maxG * 100).toFixed(1)}%"></i></b><em>${zahl(g.t, 1)} t</em></div>`).join("")}</div>
    </div>
    <div class="card"><div class="hd"><div><h3>${tr("Annahmen")}</h3><p class="sub">${tr("Projektvorgaben für Ziel und Betrieb")}</p></div></div>
      <div class="ab-form">
        <label>${tr("Zielwert Erstellung (kg CO₂-eq/m²a)")}<input type="number" step="0.1" min="0" data-f="ziel_kg_m2a" value="${d.ziel_kg_m2a}" ${dis}></label>
        <label>${tr("Energiebezugsfläche (m²)")}<input type="number" min="1" data-f="ebf" value="${d.ebf ?? ""}" ${dis}></label>
        <label>${tr("Wärmeerzeugung")}<select class="sel" data-f="energietraeger" ${dis}>${(Object.keys(ENERGIE) as Energietraeger[]).map(e => `<option value="${e}" ${e === d.betrieb.energietraeger ? "selected" : ""}>${tr(ENERGIE[e])}</option>`).join("")}</select></label>
        <label>${tr("Wärmebedarf (kWh/m²a)")}<input type="number" min="0" data-f="waerme_kwh_m2a" value="${d.betrieb.waerme_kwh_m2a}" ${dis}></label>
        <label>${tr("Strombedarf (kWh/m²a)")}<input type="number" min="0" data-f="strom_kwh_m2a" value="${d.betrieb.strom_kwh_m2a}" ${dis}></label>
        <label>${tr("Eigener Solarstrom (kWh/a)")}<input type="number" min="0" data-f="pv_kwh_a" value="${d.betrieb.pv_kwh_a}" ${dis}></label>
      </div>
      <p class="sub">${tr("Den Zielwert legt die Bauherrschaft fest, z. B. aus SIA 2040, Minergie oder Vorgaben der Investoren.")}</p>
      <div class="row-end" style="margin-top:12px"><button class="btn sm" data-csv>${tr("CSV exportieren")}</button><button class="btn pri sm" data-esg>${tr("ESG-Bericht drucken")}</button></div>
    </div>
  </div>
  <div class="card" style="margin-bottom:18px"><div class="hd"><div><h3>${tr("CO₂-Bilanz je Paket")}</h3><p class="sub">${tr("Alternativen mit weniger CO₂ lassen sich direkt in die Ausschreibung übernehmen.")}</p></div></div>
    <div class="tbl"><table><thead><tr><th>${tr("BKP")}</th><th>${tr("Leistung")}</th><th>${tr("Material")}</th><th class="r">${tr("Menge")}</th><th class="r">t CO₂-eq</th><th class="r">kg/m²a</th><th>${tr("Alternative")}</th></tr></thead><tbody>
    ${B.zeilen.map(z => `<tr${z.inSystemgrenze ? "" : ' class="muted"'}><td><span class="chip">${esc(z.k)}</span></td><td>${esc(z.n)}</td>
      <td>${z.material ? esc(tr(z.material.name)) : `<span class="tag" data-tip="${esc(tr("Keine Menge zugeordnet: Schätzung aus der Vergabesumme"))}">${tr("aus Kosten geschätzt")}</span>`}</td>
      <td class="r nw">${z.menge != null ? `<input class="ab-menge" type="number" min="0" step="any" data-menge="${esc(z.k)}" value="${z.menge}" aria-label="${esc(tr("Menge BKP {k}", { k: z.k }))}" ${dis}> ${esc(z.material!.einheit)}` : "–"}</td>
      <td class="r">${zahl(z.t, 1)}</td><td class="r">${z.inSystemgrenze ? zahl(z.kg_m2a, 2) : "–"}</td>
      <td>${z.alternative ? `<button class="btn sm ${z.variante === "alternative" ? "ok" : ""}" data-var="${esc(z.k)}" ${dis} data-tip="${esc(tr(z.alternative.material.name))}">${z.variante === "alternative" ? "✓ " + tr("gewählt") + ` (−${zahl(z.alternative.ersparnis_t, 1)} t)` : esc(tr(z.alternative.material.name)) + ` · −${zahl(z.alternative.ersparnis_t, 1)} t`}</button>` : ""}</td></tr>`).join("")}
    </tbody></table></div>
    <p class="foot-note">${tr("Ausstattung (BKP 9) liegt ausserhalb der Systemgrenze und ist nur informativ ausgewiesen.")}</p>
  </div>
  <div class="card"><div class="hd"><div><h3>${tr("Nachweise und Labels")}</h3><p class="sub">${tr("Stand der Zertifizierung für Bauherrschaft, Investoren und Banken")}</p></div></div>
    <div class="ab-labels">${NACHWEISE.map(n => {
      const s = d.nachweise[n.id] ?? { aktiv: false, punkte: {} }, x = st.find(y => y.id === n.id);
      return `<section class="ab-label ${s.aktiv ? "on" : ""}"><header><label class="ab-schalter"><input type="checkbox" data-label="${n.id}" ${s.aktiv ? "checked" : ""} ${dis}> <b>${esc(tr(n.name))}</b></label>${x ? `<span class="tag ${x.erledigt === x.gesamt ? "okk" : ""}">${x.erledigt}/${x.gesamt}</span>` : ""}</header>
        <p class="sub">${esc(tr(n.beschreibung))}</p>
        ${s.aktiv ? `<ul>${n.punkte.map(p => { const v = s.punkte[p.id] ?? "offen"; return `<li><span>${esc(tr(p.text))}<small class="muted"> · ${esc(tr(p.wer))}</small></span><div class="seg" role="group">${(Object.keys(STATUS) as NachweisStatus[]).map(k => `<button type="button" class="${k === v ? "on" : ""}" data-np="${n.id}:${p.id}:${k}" ${dis}>${tr(STATUS[k])}</button>`).join("")}</div></li>`; }).join("")}</ul>` : ""}
      </section>`; }).join("")}</div>
  </div>`;
}

export function nachhaltigkeitView() {
  return {
    title: tr("Nachhaltigkeit"), crumb: tr("CO₂-Bilanz, Nachweise, ESG"),
    html: `<div id="ab-n"><p class="sub">${tr("Lädt …")}</p></div>`,
    mount() {
      const box = document.querySelector<HTMLElement>("#ab-n")!;
      let timer: ReturnType<typeof setTimeout> | undefined, offen: (() => Promise<void>) | null = null;
      const zeige = () => { if (box.isConnected) box.innerHTML = html(); };
      const speichere = async (d: NachhaltigkeitDaten, sofort = true) => {
        clearTimeout(timer);
        const los = async () => { offen = null; try { await speichereNachhaltigkeit(d); } catch (e) { meldung((e as Error).message, "fehler"); await lade(true); } zeige(); };
        if (sofort) await los(); else { offen = los; merkeNachhaltigkeit(d); zeige(); timer = setTimeout(los, 600); }
      };
      lade().then(zeige).catch(e => { box.innerHTML = `<div class="card"><p class="sub">${esc((e as Error).message)}</p></div>`; });
      const klick = (e: Event) => {
        const t = e.target as HTMLElement, d = structuredClone(nachhaltigkeit());
        const v = t.closest<HTMLElement>("[data-var]");
        if (v) { const k = v.dataset.var!; d.varianten[k] = d.varianten[k] === "alternative" ? "standard" : "alternative"; return void speichere(d); }
        const np = t.closest<HTMLElement>("[data-np]");
        if (np) { const [l, p, s] = np.dataset.np!.split(":") as [string, string, NachweisStatus]; d.nachweise[l]!.punkte[p] = s; return void speichere(d); }
        if (t.closest("[data-esg]")) return druckeEsg();
        if (t.closest("[data-csv]")) {
          const B = bilanz();
          ladeDatei(`co2-bilanz-${new Date().toISOString().slice(0, 10)}.csv`, alsCsv([tr("BKP"), tr("Leistung"), tr("Bauteilgruppe"), tr("Material"), tr("Menge"), tr("Einheit"), "t CO2-eq", "kg CO2-eq/m2a", tr("Quelle")],
            B.zeilen.map(z => [z.k, z.n, tr(GRUPPE[z.gruppe]), z.material ? tr(z.material.name) : "", z.menge ?? "", z.material?.einheit ?? "", z.t, z.inSystemgrenze ? z.kg_m2a : "", z.quelle === "menge" ? tr("Menge × Faktor") : tr("aus Kosten geschätzt")])), "text/csv");
        }
      };
      const aendern = (e: Event) => {
        const t = e.target as HTMLInputElement, d = structuredClone(nachhaltigkeit());
        if (t.dataset.label) { d.nachweise[t.dataset.label] = { punkte: {}, ...d.nachweise[t.dataset.label], aktiv: t.checked }; return void speichere(d); }
        const wert = Number(t.value);
        if (t.dataset.menge) { if (t.value === "" || !(wert >= 0)) return; d.mengen[t.dataset.menge] = wert; return void speichere(d, false); }
        const f = t.dataset.f;
        if (!f) return;
        if (f === "energietraeger") d.betrieb.energietraeger = t.value as Energietraeger;
        else if (t.value === "" && f === "ebf") delete d.ebf;
        else if (!(wert >= 0) || (f === "ebf" && wert <= 0)) return;
        else if (f === "ziel_kg_m2a") d.ziel_kg_m2a = wert;
        else if (f === "ebf") d.ebf = wert;
        else (d.betrieb as Record<string, number | string>)[f] = wert;
        void speichere(d, f === "energietraeger");
      };
      box.addEventListener("click", klick);
      box.addEventListener("change", aendern);
      return () => { clearTimeout(timer); void offen?.(); box.removeEventListener("click", klick); box.removeEventListener("change", aendern); };
    }
  };
}
