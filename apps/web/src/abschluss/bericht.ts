/**
 * ESG-Bericht für Investoren und Banken (Browser-Druck, als PDF speicherbar) und Übergabedossier (ZIP):
 * Inhaltsverzeichnis als HTML, Schlussabrechnung, Garantien, Wartungsplan (CSV und Kalender), CO₂-Bilanz und alle Dokumente.
 */
import {
  alsCsv, garantien, NACHWEISE, nachweisStand, schlussabrechnung, uebergabeStand, unterlagenListe, wartungIcs, wartungsplan, zip,
  type ZipDatei
} from "@voss/core";
import { loc, sprache, tr } from "../i18n";
import { esc } from "../ui";
import { dokumentInhalt, dokumente, nachhaltigkeit, uebergabe, VD } from "./daten";
import { bilanz, ENERGIE, GRUPPE, zahl } from "./nachhaltigkeit";
import { ABR_STATUS, datum, heute } from "./uebergabe";

export function ladeDatei(name: string, inhalt: string | Blob | Uint8Array, mime = "application/octet-stream") {
  const blob = inhalt instanceof Blob ? inhalt : new Blob([inhalt as BlobPart], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

const VE = () => (window as any).VE;
const chf = (v: number) => VE().chf(v);

/** Inhalt des ESG-Berichts (auch im Dossier als HTML) */
function esgHTML(): string {
  const P = VD().projekt, d = nachhaltigkeit(), B = bilanz(), st = nachweisStand(d);
  const top = [...B.zeilen].filter(z => z.inSystemgrenze).sort((a, b) => b.t - a.t).slice(0, 6);
  const gewaehlt = B.zeilen.filter(z => z.variante === "alternative");
  return `<article class="antrag" lang="${sprache()}">
    <header><div><small>${esc(P.name)}</small><h1>${tr("ESG-Bericht Nachhaltigkeit")}</h1></div><div class="r"><small>${tr("Stand {d}", { d: new Date().toLocaleDateString(loc()) })}</small></div></header>
    <h2>${tr("Kennzahlen")}</h2>
    <table class="kv"><tbody>
      <tr><th>${tr("Graue Emissionen")}</th><td>${zahl(B.total_t, 0)} t CO₂-eq · ${zahl(B.kg_m2, 0)} kg CO₂-eq/m²</td><th>${tr("Energiebezugsfläche")}</th><td>${zahl(B.ebf, 0)} m²</td></tr>
      <tr><th>${tr("Erstellung pro Jahr")}</th><td><b>${zahl(B.kg_m2a, 2)}</b> kg CO₂-eq/m²a (${tr("Zielwert {z}", { z: zahl(B.ziel_kg_m2a, 1) })}) ${B.kg_m2a > B.ziel_kg_m2a ? "⚠ " + tr("über Ziel") : "✓ " + tr("im Ziel")}</td><th>${tr("Betrieb pro Jahr")}</th><td>${zahl(B.betrieb_kg_m2a, 2)} kg CO₂-eq/m²a · ${tr(ENERGIE[d.betrieb.energietraeger])}</td></tr>
      <tr><th>${tr("Einsparpotenzial")}</th><td>${zahl(B.potenzial_t, 0)} t CO₂-eq (${tr("−{v} kg CO₂-eq/m²a mit allen Alternativen", { v: zahl(B.potenzial_kg_m2a, 2) })})</td><th>${tr("Ausstattung")}</th><td>${zahl(B.ausstattung_t, 0)} t CO₂-eq (${tr("informativ")})</td></tr>
    </tbody></table>
    <h2>${tr("Nach Bauteilgruppe")}</h2>
    <table class="liste"><thead><tr><th>${tr("Bauteilgruppe")}</th><th class="r">t CO₂-eq</th><th class="r">${tr("Anteil")}</th></tr></thead><tbody>
      ${B.gruppen.map(g => `<tr><td>${tr(GRUPPE[g.gruppe])}</td><td class="r">${zahl(g.t, 1)}</td><td class="r">${Math.round(g.t / (B.total_t + B.ausstattung_t) * 100)} %</td></tr>`).join("")}</tbody></table>
    <h2>${tr("Grösste Emissionen")}</h2>
    <table class="liste"><thead><tr><th>${tr("BKP")}</th><th>${tr("Leistung")}</th><th>${tr("Material")}</th><th class="r">t CO₂-eq</th></tr></thead><tbody>
      ${top.map(z => `<tr><td>${esc(z.k)}</td><td>${esc(z.n)}</td><td>${z.material ? esc(tr(z.material.name)) : tr("aus Kosten geschätzt")}</td><td class="r">${zahl(z.t, 1)}</td></tr>`).join("")}</tbody></table>
    ${gewaehlt.length ? `<h2>${tr("Umgesetzte Massnahmen")}</h2><ul>${gewaehlt.map(z => `<li>${tr("BKP {k}", { k: esc(z.k) })}: ${esc(tr(z.material!.name))} ${tr("statt")} ${esc(tr(z.alternative!.material.name))} (−${zahl(z.alternative!.ersparnis_t, 1)} t CO₂-eq)</li>`).join("")}</ul>` : ""}
    <h2>${tr("Nachweise und Labels")}</h2>
    <table class="liste"><thead><tr><th>${tr("Label")}</th><th>${tr("Stand")}</th><th>${tr("Offene Punkte")}</th></tr></thead><tbody>
      ${st.map(s => { const n = NACHWEISE.find(x => x.id === s.id)!, P2 = d.nachweise[s.id]!.punkte; return `<tr><td>${esc(tr(n.name))}</td><td>${s.erledigt}/${s.gesamt} ${tr("erledigt")}${s.arbeit ? `, ${s.arbeit} ${tr("in Arbeit")}` : ""}</td><td>${n.punkte.filter(p => P2[p.id] !== "erledigt").map(p => esc(tr(p.text))).join("; ") || "–"}</td></tr>`; }).join("")}</tbody></table>
    <p class="klein">${tr("Methode: Menge × Emissionsfaktor (Herstellung und Entsorgung), amortisiert über die Nutzungsdauer der Bauteile nach SIA 2032. Faktoren als Richtwerte in der Grössenordnung der KBOB-Ökobilanzdaten; für Nachweise zählen die aktuelle KBOB-Liste und das Nachweistool der Zertifizierungsstelle. Pakete ohne Menge sind aus der Vergabesumme geschätzt.")}</p>
    <footer>Voss AI Procurement · ${VD().projekt.fiktiv ? tr("Demo mit fiktiven Daten") + " · " : ""}${tr("Erstellt aus den Beschaffungsdaten des Projekts")}</footer>
  </article>`;
}

export function druckeEsg() {
  document.querySelector("#druck")?.remove();
  const box = document.createElement("div");
  box.id = "druck"; box.innerHTML = esgHTML();
  document.body.appendChild(box);
  const weg = () => { box.remove(); window.removeEventListener("afterprint", weg); };
  window.addEventListener("afterprint", weg);
  window.print();
}

/** Dateiname ohne Umlaute und Sonderzeichen (Downloads, Windows) */
const dateiname = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "datei";
const sicher = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").slice(0, 120) || "datei";

/** Übergabedossier als ZIP: alles, was Eigentümer und Verwaltung für den Betrieb brauchen */
export async function dossier() {
  const P = VD().P, pr = VD().projekt, d = uebergabe(), A = schlussabrechnung(P, d), G = garantien(P, d, heute()), W = wartungsplan(P, d, heute(), 5);
  const L = unterlagenListe(P), st = uebergabeStand(P, d), B = bilanz();
  const dateien: ZipDatei[] = [];
  const pfad = new Map<string, string>(), belegt = new Set<string>();
  for (const dok of dokumente()) {
    const u = L.find(x => x.key === dok.unterlage), ordner = u?.k ? `BKP ${u.k}` : tr("Projekt");
    let p = `${tr("Dokumente")}/${sicher(ordner)}/${sicher(dok.dateiname)}`;
    for (let i = 2; belegt.has(p); i++) p = p.replace(/(\.[^./]*)?$/, `-${i}$1`);
    const inhalt = await dokumentInhalt(dok.id);
    if (!inhalt) continue;
    belegt.add(p); pfad.set(dok.id, p);
    dateien.push({ name: p, daten: new Uint8Array(await inhalt.arrayBuffer()) });
  }
  const tab = (kopf: string[], zeilen: string[][]) => `<table><thead><tr>${kopf.map(k => `<th>${k}</th>`).join("")}</tr></thead><tbody>${zeilen.map(z => `<tr>${z.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const index = `<!DOCTYPE html><html lang="${sprache()}"><head><meta charset="utf-8"><title>${esc(tr("Übergabedossier"))} ${esc(pr.name)}</title>
<style>body{font:14px/1.5 system-ui,sans-serif;max-width:1100px;margin:32px auto;padding:0 16px;color:#111}h1{margin-bottom:4px}h2{margin-top:32px;border-bottom:1px solid #ccc}table{border-collapse:collapse;width:100%;margin:8px 0}th,td{border:1px solid #ccc;padding:4px 8px;text-align:left;vertical-align:top}th{background:#f4f4f4}.fehlt{color:#b91c1c}.ok{color:#047857}small{color:#555}</style></head><body>
<h1>${tr("Übergabedossier")}</h1><p><b>${esc(pr.name)}</b> · ${esc(pr.ort ?? "")}<br>${tr("Eigentümer")}: ${esc(d.eigentuemer.name || "–")}${d.eigentuemer.kontakt ? ` · ${esc(d.eigentuemer.kontakt)}` : ""}<br>
${d.uebergeben ? tr("Übergeben an {e} am {d} durch {p}", { e: esc(d.uebergeben.empfaenger), d: datum(d.uebergeben.am), p: esc(d.uebergeben.von) }) + (d.uebergeben.bemerkung ? `<br>${tr("Vorbehalt")}: ${esc(d.uebergeben.bemerkung)}` : "") : `<b>${tr("Vorschau: noch nicht übergeben")}</b>`}<br>
<small>${tr("Erstellt {d}", { d: new Date().toLocaleString(loc()) })} · Voss AI Procurement${pr.fiktiv ? " · " + tr("Demo mit fiktiven Daten") : ""}</small></p>
<h2>${tr("Inhalt")}</h2><ul><li><a href="${tr("schlussabrechnung")}.csv">${tr("Schlussabrechnung")} (CSV)</a></li><li><a href="${tr("garantien")}.csv">${tr("Garantien und Fristen")} (CSV)</a></li><li><a href="${tr("wartungsplan")}.csv">${tr("Wartungsplan")} (CSV)</a> · <a href="${tr("wartungsplan")}.ics">${tr("Kalender")} (.ics)</a></li><li><a href="${tr("esg-bericht")}.html">${tr("ESG-Bericht Nachhaltigkeit")}</a> · <a href="co2-bilanz.csv">${tr("CO₂-Bilanz")} (CSV)</a></li><li>${tr("Dokumente")}: ${pfad.size}</li></ul>
<h2>${tr("Unterlagen")} (${st.unterlagen.erledigt}/${st.unterlagen.gesamt})</h2>
${tab([tr("BKP"), tr("Unterlage"), tr("Status"), tr("Dokument")], L.map(u => { const e = d.unterlagen[u.key], s = e?.status ?? "fehlt", p = e?.dokument ? pfad.get(e.dokument) : undefined;
  return [u.k ?? tr("Projekt"), esc(tr(u.text)), `<span class="${s === "fehlt" ? "fehlt" : "ok"}">${tr(s === "fehlt" ? "fehlt" : s === "vorhanden" ? "vorhanden" : "entfällt")}</span>`, p ? `<a href="${encodeURI(p)}">${esc(p.split("/").pop()!)}</a>` : ""]; }))}
<h2>${tr("Schlussabrechnung")}</h2>
${tab([tr("BKP"), tr("Leistung"), tr("Werkvertrag"), tr("Nachträge"), tr("Abzüge"), tr("Schlussabrechnung"), tr("Restzahlung"), tr("Status")], [...A.zeilen.map(z => [z.k, esc(z.n), chf(z.werkvertrag), chf(z.nachtraege), chf(z.abzuege), chf(z.schluss), chf(z.rest), tr(ABR_STATUS[z.status]) + (z.freigabe ? ` <small>(${esc(z.freigabe.von)}, ${datum(z.freigabe.am)})</small>` : "")]), ["", `<b>${tr("Total")}</b>`, chf(A.total.werkvertrag), chf(A.total.nachtraege), chf(A.total.abzuege), `<b>${chf(A.total.schluss)}</b>`, chf(A.total.rest), ""]])}
<h2>${tr("Garantien und Fristen")}</h2><p><small>${tr("Fristen nach SIA 118, sofern Vertragsbestandteil.")}</small></p>
${tab([tr("BKP"), tr("Leistung"), tr("Abnahme"), tr("Garantiefrist bis"), tr("Verjährung bis"), tr("Sicherheit")], G.map(g => [g.k, esc(g.n), datum(g.abnahme), datum(g.ruegefrist_bis), datum(g.verjaehrung_bis), g.sicherheit ? chf(g.sicherheit) : "–"]))}
<h2>${tr("Wartungsplan")}</h2>
${tab([tr("BKP"), tr("Aufgabe"), tr("Zuständig"), tr("Intervall (Monate)"), tr("Nächste Termine")], W.map(w => [w.k, esc(tr(w.text)), esc(tr(w.wer)), String(w.monate), w.naechste.slice(0, 3).map(datum).join(", ")]))}
<h2>${tr("CO₂-Bilanz")}</h2><p>${zahl(B.total_t, 0)} t CO₂-eq · ${zahl(B.kg_m2a, 2)} kg CO₂-eq/m²a (${tr("Zielwert {z}", { z: zahl(B.ziel_kg_m2a, 1) })}) · ${tr("Betrieb pro Jahr")} ${zahl(B.betrieb_kg_m2a, 2)} kg CO₂-eq/m²a</p>
</body></html>`;
  const datumNr = (s: string | null) => s ?? "";
  dateien.unshift(
    { name: "00-" + sicher(tr("Inhaltsverzeichnis")) + ".html", daten: index },
    { name: `${tr("schlussabrechnung")}.csv`, daten: alsCsv([tr("BKP"), tr("Leistung"), tr("Budget"), tr("Werkvertrag"), tr("Nachträge"), tr("Abzüge"), tr("Schlussabrechnung"), tr("Akonto bezahlt"), tr("Restzahlung"), tr("Abnahme"), tr("Status"), tr("Freigabe durch"), tr("Freigabe am")],
      A.zeilen.map(z => [z.k, z.n, z.budget, z.werkvertrag, z.nachtraege, z.abzuege, z.schluss, z.akonto, z.rest, z.abnahme, tr(ABR_STATUS[z.status]), z.freigabe?.von ?? "", z.freigabe?.am?.slice(0, 10) ?? ""])) },
    { name: `${tr("garantien")}.csv`, daten: alsCsv([tr("BKP"), tr("Leistung"), tr("Abnahme"), tr("Garantiefrist bis"), tr("Verjährung bis"), tr("Sicherheit")], G.map(g => [g.k, g.n, datumNr(g.abnahme), datumNr(g.ruegefrist_bis), datumNr(g.verjaehrung_bis), g.sicherheit])) },
    { name: `${tr("wartungsplan")}.csv`, daten: alsCsv([tr("BKP"), tr("Leistung"), tr("Aufgabe"), tr("Zuständig"), tr("Intervall (Monate)"), tr("Nächste Termine")], W.map(w => [w.k, w.n, tr(w.text), tr(w.wer), w.monate, w.naechste.join(", ")])) },
    { name: `${tr("wartungsplan")}.ics`, daten: wartungIcs(W, pr.name) },
    { name: `${tr("esg-bericht")}.html`, daten: `<!DOCTYPE html><html lang="${sprache()}"><head><meta charset="utf-8"><title>${esc(tr("ESG-Bericht Nachhaltigkeit"))}</title><style>body{font:14px/1.5 system-ui,sans-serif;max-width:1000px;margin:32px auto;padding:0 16px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:4px 8px;text-align:left}.r{text-align:right}header{display:flex;justify-content:space-between;border-bottom:2px solid #000}</style></head><body>${esgHTML()}</body></html>` },
    { name: "co2-bilanz.csv", daten: alsCsv([tr("BKP"), tr("Leistung"), tr("Material"), tr("Menge"), tr("Einheit"), "t CO2-eq", "kg CO2-eq/m2a"], B.zeilen.map(z => [z.k, z.n, z.material ? tr(z.material.name) : tr("aus Kosten geschätzt"), z.menge ?? "", z.material?.einheit ?? "", z.t, z.inSystemgrenze ? z.kg_m2a : ""])) }
  );
  const name = `${dateiname(tr("Übergabedossier"))}-${dateiname(pr.kurz || pr.name)}-${heute()}.zip`;
  ladeDatei(name, zip(dateien), "application/zip");
}
