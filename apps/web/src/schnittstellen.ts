/**
 * Verwaltung → Schnittstellen: Bestellungen für Abacus und SAP, E-Mail-Benachrichtigungen,
 * öffentliche Ausschreibungen von simap.ch (Suche, Merkliste, Projekt anlegen).
 */
import { api, type Ich } from "./api";
import { oeffneProjekt } from "./projekte";
import { bestaetige, esc, meldung } from "./ui";

interface Erp {
  mwst_satz: number;
  abacus: { mandant_nr: string; mwst_code: string; kostenstelle: string };
  sap: Record<"buchungskreis" | "einkaufsorg" | "einkaufsgruppe" | "werk" | "belegart" | "warengruppe" | "kontierung" | "psp_element" | "mengeneinheit" | "mengeneinheit_iso" | "sender" | "empfaenger", string>;
  kreditoren: Record<string, string>;
}
interface Status { erp: Erp; mail: { server: boolean; absender: string; demo: boolean; ich: boolean }; simap: { modus: "live" | "demo" } }
interface Ausschreibung { quelle: "simap" | "simap-demo"; id: string; titel: string; auftraggeber: string; ort: string; kanton: string; art: string; verfahren: string; publiziert: string | null; frist: string | null; url: string; bkp: string[]; cpv: string[]; }
interface Gemerkt extends Omit<Ausschreibung, "id"> { id: string; extern_id: string; projekt_id: string | null; }
interface Mail { id: string; an: string; betreff: string; text: string; anlass: string; status: string; fehler: string | null; erstellt_am: string; }

const KANTONE = "AG AI AR BE BL BS FR GE GL GR JU LU NE NW OW SG SH SO SZ TG TI UR VD VS ZG ZH".split(" ");
const datum = (d: string | null) => (d ? new Date(d + "T00:00:00").toLocaleDateString("de-CH") : "–");
const zeit = (z: string) => new Date(z).toLocaleString("de-CH", { dateStyle: "short", timeStyle: "short" });
const tageBis = (d: string | null) => (d ? Math.ceil((new Date(d + "T23:59:59").getTime() - Date.now()) / 86_400_000) : null);
const MAILSTATUS: Record<string, string> = { versendet: '<span class="tag okk">versendet</span>', demo: '<span class="tag">nur Postausgang</span>', wartet: '<span class="tag warn">wird versendet</span>', fehler: '<span class="tag bad">Fehler</span>' };

const SAP_FELDER: [keyof Erp["sap"], string, number][] = [["buchungskreis", "Buchungskreis", 4], ["einkaufsorg", "Einkaufsorganisation", 4], ["einkaufsgruppe", "Einkäufergruppe", 3], ["werk", "Werk", 4],
  ["belegart", "Bestellart", 4], ["warengruppe", "Warengruppe", 9], ["kontierung", "Kontierungstyp", 1], ["psp_element", "PSP-Element", 24], ["mengeneinheit", "Mengeneinheit (CSV)", 3], ["mengeneinheit_iso", "Mengeneinheit ISO (IDoc)", 3], ["sender", "Absender-Partner (IDoc)", 10], ["empfaenger", "Empfänger-Partner (IDoc)", 10]];

export function schnittstellenKarte(ich: Ich, projektId: string) {
  const html = `<div class="card" style="margin-bottom:18px" id="sk-erp"><div class="hd"><div><h3>Bestellungen an Abacus und SAP</h3>
      <p class="sub">Freigegebene Vergaben des geöffneten Projekts als Bestellungen: eine Zeile je Paket mit Lieferant (Kreditor-Nr. aus der Bieterliste), BKP, Betrag netto, MWST und Freigabe.</p></div></div>
      <div class="row-end" style="justify-content:flex-start;flex-wrap:wrap;gap:8px">
        <a class="btn sm" href="/api/projekte/${esc(projektId)}/export/erp/abacus.csv" download>Abacus (CSV)</a>
        <a class="btn sm" href="/api/projekte/${esc(projektId)}/export/erp/sap.csv" download>SAP (CSV, Felder EKKO/EKPO)</a>
        <a class="btn sm" href="/api/projekte/${esc(projektId)}/export/erp/sap-orders05.xml" download>SAP IDoc ORDERS05 (XML)</a></div>
      <p class="sub" style="margin-top:10px">Die Spalten werden einmalig im Importprofil von Abacus bzw. in SAP (Migrationscockpit, LSMW oder IDoc-Eingang) zugeordnet. Am besten mit dem eigenen Abacus- oder SAP-Partner einrichten und mit einer Testbestellung prüfen.</p>
      <div id="sk-erpform"></div></div>
    <div class="card" style="margin-bottom:18px" id="sk-mail"><div class="hd"><div><h3>E-Mail-Benachrichtigungen</h3><p class="sub" id="sk-mailstatus">Lädt …</p></div></div>
      <label class="nw"><input type="checkbox" id="sk-mailich"> Mich per E-Mail benachrichtigen (Freigabe wartet auf mich, Entscheide in meinem Bereich)</label>
      ${ich.rechte.benutzer ? `<div style="margin-top:10px"><button class="btn sm" id="sk-mailtest">Test-Mail an mich senden</button></div>` : ""}
      ${ich.rechte.audit ? `<h4 style="margin-top:16px">Postausgang</h4><div class="tbl" style="max-height:300px"><table><thead><tr><th>Zeit</th><th>An</th><th>Betreff</th><th>Status</th></tr></thead><tbody id="sk-maillist"><tr><td colspan="4" class="muted">Lädt …</td></tr></tbody></table></div>` : ""}</div>
    <div class="card" style="margin-bottom:18px" id="sk-simap"><div class="hd"><div><h3>Öffentliche Ausschreibungen (simap.ch)</h3>
      <p class="sub" id="sk-simapstatus">Suche über die offizielle Schnittstelle von simap.ch. Massgebend sind immer die Unterlagen auf simap.ch.</p></div></div>
      <form id="sk-suche" class="form inline"><input name="q" placeholder="Suchbegriff, z. B. Gipser, Schulhaus, Fenster" maxlength="200">
        <select name="kanton" class="sel" aria-label="Kanton"><option value="">Alle Kantone</option>${KANTONE.map(k => `<option>${k}</option>`).join("")}</select>
        <button class="btn pri sm">Suchen</button><button type="button" class="btn sm" id="sk-demo">Demo-Beispiele</button></form>
      <div id="sk-treffer"></div>
      <h4 style="margin-top:16px">Merkliste</h4><div id="sk-merk"><p class="muted">Lädt …</p></div></div>`;

  async function mount() {
    const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s);
    if (!$("#sk-erp")) return;
    let st: Status;
    try { st = await api<Status>("GET", "/api/schnittstellen"); } catch (x) { meldung((x as Error).message, "fehler"); return; }

    /* ---------- ERP-Einstellungen ---------- */
    const ef = $("#sk-erpform")!;
    if (ich.rechte.regelwerk) {
      const e = st.erp;
      ef.innerHTML = `<details style="margin-top:8px"><summary>Einstellungen für den Export</summary><form id="sk-erpset" class="form" style="margin-top:10px">
        <div class="grid g2"><div><h4>Allgemein und Abacus</h4>
          <label>MWST-Satz %<input name="mwst_satz" type="number" step="0.1" min="0" max="30" value="${e.mwst_satz}"></label>
          <label>Abacus-Mandant<input name="ab_mandant_nr" maxlength="20" value="${esc(e.abacus.mandant_nr)}"></label>
          <label>MWST-Code (Abacus)<input name="ab_mwst_code" maxlength="10" value="${esc(e.abacus.mwst_code)}"></label>
          <label>Kostenstelle<input name="ab_kostenstelle" maxlength="30" value="${esc(e.abacus.kostenstelle)}"></label></div>
        <div><h4>SAP</h4>${SAP_FELDER.map(([k, t, n]) => `<label>${t}<input name="sap_${k}" maxlength="${n}" value="${esc(e.sap[k])}"></label>`).join("")}</div></div>
        <button class="btn pri sm">Einstellungen speichern</button></form></details>`;
      $<HTMLFormElement>("#sk-erpset")!.addEventListener("submit", async ev => {
        ev.preventDefault();
        const fd = new FormData(ev.target as HTMLFormElement), g = (k: string) => String(fd.get(k) ?? "");
        const body = { mwst_satz: Number(g("mwst_satz")), abacus: { mandant_nr: g("ab_mandant_nr"), mwst_code: g("ab_mwst_code"), kostenstelle: g("ab_kostenstelle") },
          sap: Object.fromEntries(SAP_FELDER.map(([k]) => [k, g(`sap_${k}`)])), kreditoren: st.erp.kreditoren };
        try { st.erp = await api<Erp>("PUT", "/api/schnittstellen/erp", body); meldung("Export-Einstellungen gespeichert und protokolliert"); }
        catch (x) { meldung((x as Error).message, "fehler"); }
      });
    }

    /* ---------- E-Mail ---------- */
    $("#sk-mailstatus")!.textContent = st.mail.demo
      ? "Demo-Mandant: Benachrichtigungen werden nie verschickt, sie erscheinen nur im Postausgang."
      : st.mail.server ? `Mailserver eingerichtet, Absender ${st.mail.absender}.` : "Kein Mailserver eingerichtet (SMTP_HOST auf dem Server setzen). Bis dahin erscheinen Benachrichtigungen nur im Postausgang.";
    const cb = $<HTMLInputElement>("#sk-mailich")!;
    cb.checked = st.mail.ich;
    cb.addEventListener("change", async () => {
      try { await api("PUT", "/api/mail/ich", { an: cb.checked }); meldung(cb.checked ? "E-Mail-Benachrichtigungen eingeschaltet" : "E-Mail-Benachrichtigungen ausgeschaltet"); }
      catch (x) { cb.checked = !cb.checked; meldung((x as Error).message, "fehler"); }
    });
    const ladeMails = async () => {
      const tb = $("#sk-maillist"); if (!tb) return;
      const L = await api<Mail[]>("GET", "/api/mail/ausgang");
      tb.innerHTML = L.map(m => `<tr title="${esc(m.text)}"><td class="nw">${esc(zeit(m.erstellt_am))}</td><td>${esc(m.an)}</td><td>${esc(m.betreff)}</td><td>${MAILSTATUS[m.status] ?? esc(m.status)}${m.fehler ? ` <small class="muted">${esc(m.fehler)}</small>` : ""}</td></tr>`).join("")
        || '<tr><td colspan="4" class="muted">Noch keine Benachrichtigungen</td></tr>';
    };
    $("#sk-mailtest")?.addEventListener("click", async () => {
      try {
        const r = await api<{ status: string }>("POST", "/api/mail/test");
        meldung(r.status === "demo" ? "Test-Mail im Postausgang abgelegt (kein Versand)" : "Test-Mail wird verschickt");
        setTimeout(() => ladeMails().catch(() => undefined), 1500);
      } catch (x) { meldung((x as Error).message, "fehler"); }
    });
    ladeMails().catch(x => meldung(x.message, "fehler"));

    /* ---------- simap ---------- */
    if (st.simap.modus === "demo") $("#sk-simapstatus")!.textContent = "Der Server zeigt Demo-Beispiele (fiktiv). Für echte Ausschreibungen auf dem Server SIMAP=live setzen und den Zugriff auf www.simap.ch erlauben.";
    let gemerkt: Gemerkt[] = [];
    const istGemerkt = (a: Ausschreibung) => gemerkt.some(g => g.quelle === a.quelle && g.extern_id === a.id);
    const fristTag = (f: string | null) => { const t = tageBis(f); return t == null ? "–" : t < 0 ? `<span class="muted">${datum(f)} (abgelaufen)</span>` : t <= 10 ? `<span class="tag warn">${datum(f)} · noch ${t} T.</span>` : `${datum(f)} · noch ${t} T.`; };
    const titelZelle = (a: { titel: string; url: string; quelle: string }) => `<b>${a.url ? `<a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${esc(a.titel)}</a>` : esc(a.titel)}</b>${a.quelle === "simap-demo" ? ' <span class="tag">Demo, fiktiv</span>' : ""}`;

    const zeichneMerk = () => {
      const box = $("#sk-merk")!;
      box.innerHTML = gemerkt.length ? `<div class="tbl"><table><thead><tr><th>Ausschreibung</th><th>Auftraggeber</th><th>BKP</th><th>Eingabefrist</th><th></th></tr></thead><tbody>
        ${gemerkt.map(g => `<tr><td>${titelZelle(g)}<br><small class="muted">${esc([g.art, g.verfahren, g.ort, g.kanton].filter(Boolean).join(" · "))}</small></td><td>${esc(g.auftraggeber)}</td><td>${esc(g.bkp.join(", "))}</td><td class="nw">${fristTag(g.frist)}</td>
          <td class="nw">${g.projekt_id ? `<button class="btn sm" data-oeffne="${esc(g.projekt_id)}">Projekt öffnen</button>` : ich.rechte.projekte ? `<button class="btn sm pri" data-projekt="${esc(g.id)}">Als Projekt anlegen</button>` : ""}
            ${ich.rechte.importieren ? ` <button class="btn sm" data-weg="${esc(g.id)}" title="Von der Merkliste entfernen">Entfernen</button>` : ""}</td></tr>`).join("")}</tbody></table></div>`
        : '<p class="muted">Noch nichts gemerkt. Suchen Sie oben und setzen Sie passende Ausschreibungen auf die Merkliste.</p>';
      box.querySelectorAll<HTMLElement>("[data-oeffne]").forEach(b => b.addEventListener("click", () => oeffneProjekt(b.dataset.oeffne!)));
      box.querySelectorAll<HTMLElement>("[data-projekt]").forEach(b => b.addEventListener("click", async () => {
        if (!(await bestaetige("Projekt anlegen?", "Aus der Ausschreibung entsteht ein neues Projekt. Danach importieren Sie die BKP-Pakete mit Budget.", "Projekt anlegen"))) return;
        try { const p = await api<{ id: string; name: string }>("POST", `/api/ausschreibungen/${b.dataset.projekt}/projekt`); meldung(`Projekt ${p.name} angelegt`); oeffneProjekt(p.id); }
        catch (x) { meldung((x as Error).message, "fehler"); }
      }));
      box.querySelectorAll<HTMLElement>("[data-weg]").forEach(b => b.addEventListener("click", async () => {
        try { await api("DELETE", `/api/ausschreibungen/${b.dataset.weg}`); await ladeMerk(); } catch (x) { meldung((x as Error).message, "fehler"); }
      }));
    };
    const ladeMerk = async () => { gemerkt = await api<Gemerkt[]>("GET", "/api/ausschreibungen"); zeichneMerk(); };

    let letzte: Ausschreibung[] = [];
    const zeichneTreffer = (L: Ausschreibung[], modus: string, weiter: string | null, fehler?: string) => {
      letzte = L;
      const box = $("#sk-treffer")!;
      if (fehler) { box.innerHTML = `<p class="rechte-hinweis">${esc(fehler)}</p>`; return; }
      box.innerHTML = L.length ? `<p class="sub">${L.length} Treffer${modus === "demo" ? " in den Demo-Beispielen (fiktiv)" : " auf simap.ch"}${weiter ? " · weitere Treffer auf simap.ch" : ""}</p>
        <div class="tbl" style="max-height:420px"><table><thead><tr><th>Ausschreibung</th><th>Auftraggeber</th><th>BKP</th><th>Publiziert</th><th>Eingabefrist</th><th></th></tr></thead><tbody>
        ${L.map((a, i) => `<tr><td>${titelZelle(a)}<br><small class="muted">${esc([a.art, a.verfahren, a.ort, a.kanton].filter(Boolean).join(" · "))}</small></td><td>${esc(a.auftraggeber)}</td><td>${esc(a.bkp.join(", "))}</td>
          <td class="nw">${datum(a.publiziert)}</td><td class="nw">${fristTag(a.frist)}</td>
          <td>${istGemerkt(a) ? '<span class="tag okk">gemerkt</span>' : ich.rechte.importieren ? `<button class="btn sm" data-merk="${i}">Merken</button>` : ""}</td></tr>`).join("")}</tbody></table></div>`
        : '<p class="muted">Keine Treffer.</p>';
      box.querySelectorAll<HTMLElement>("[data-merk]").forEach(b => b.addEventListener("click", async () => {
        try { await api("POST", "/api/ausschreibungen", letzte[Number(b.dataset.merk)]); meldung("Auf die Merkliste gesetzt"); await ladeMerk(); zeichneTreffer(letzte, modus, weiter); }
        catch (x) { meldung((x as Error).message, "fehler"); }
      }));
    };
    const suche = async (demo: boolean) => {
      const fd = new FormData($<HTMLFormElement>("#sk-suche")!);
      const p = new URLSearchParams({ q: String(fd.get("q") ?? ""), kanton: String(fd.get("kanton") ?? ""), ...(demo ? { demo: "1" } : {}) });
      $("#sk-treffer")!.innerHTML = '<p class="muted">Sucht …</p>';
      try { const r = await api<{ modus: string; treffer: Ausschreibung[]; weiter: string | null }>("GET", `/api/simap/suche?${p}`); zeichneTreffer(r.treffer, r.modus, r.weiter); }
      catch (x) { zeichneTreffer([], "", null, (x as Error).message); }
    };
    $<HTMLFormElement>("#sk-suche")!.addEventListener("submit", ev => { ev.preventDefault(); suche(false); });
    $("#sk-demo")!.addEventListener("click", () => suche(true));
    ladeMerk().catch(x => meldung(x.message, "fehler"));
  }
  return { html, mount: () => { mount(); } };
}
