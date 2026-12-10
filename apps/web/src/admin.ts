/** Ansicht "Verwaltung": eigenes Konto, Benutzer und Rollen, Prüfprotokoll. */
import { api, type Ich } from "./api";
import { zweiFaktorBereich } from "./konto";
import { bestaetige, esc, meldung } from "./ui";
import { loc, sprache, tr, trText, umschalterHTML } from "./i18n";

const ROLLEN: [string, string][] = [["geschaeftsleitung", "Geschäftsleitung"], ["einkaufsleitung", "Einkaufsleitung"], ["einkauf", "Einkauf"], ["lesen", "Nur lesen"], ["admin", "Administration"]];
const rolleText = (r: string) => tr(ROLLEN.find(x => x[0] === r)?.[1] ?? r);
const zeit = (z: string) => new Date(z).toLocaleString(loc(), { dateStyle: "short", timeStyle: "medium" });

interface BenutzerZeile { id: string; email: string; name: string; rolle: string; aktiv: boolean; totp_aktiv: boolean; passwort_wechsel: boolean; }
interface AuditZeile { id: number; zeit: string; aktion: string; objekt: string; details: Record<string, unknown>; benutzer: string | null; hash: string; }

const AKTION: Record<string, string> = {
  login: "Anmeldung", "login.fehlgeschlagen": "Anmeldung fehlgeschlagen", "passwort.geaendert": "Passwort geändert",
  "entscheid.freigabe": "Vergabe freigegeben", "entscheid.verhandeln": "Zurück an Verhandlung", "entscheid.ablehnen": "Vergabe abgelehnt",
  "regelwerk.geaendert": "Regelwerk geändert", "bieter.importiert": "Bieterliste importiert", "lv.importiert": "LV importiert",
  "angebot.eingelesen": "Angebot eingelesen", "angebot.entfernt": "Angebot entfernt", "ki.analyse": "KI-Analyse", "ki.budget": "KI-Budget geändert",
  "2fa.aktiviert": "Zwei-Faktor eingerichtet", "2fa.deaktiviert": "Zwei-Faktor ausgeschaltet", "2fa.zurueckgesetzt": "Zwei-Faktor zurückgesetzt",
  "passwort.zurueckgesetzt": "Passwort zurückgesetzt", "mandant.geaendert": "Mandant geändert", "mandant.exportiert": "Datenexport",
  "projekt.angelegt": "Projekt angelegt", "pakete.importiert": "BKP-Pakete importiert",
  "benutzer.angelegt": "Benutzer angelegt", "benutzer.geaendert": "Benutzer geändert", "mandant.angelegt": "Mandant angelegt", "demo.geladen": "Demodaten geladen",
  "export.erp": "Bestellungen exportiert", "schnittstellen.erp": "Export-Einstellungen geändert",
  "ausschreibung.gemerkt": "Ausschreibung gemerkt", "ausschreibung.entfernt": "Ausschreibung entfernt",
  "mandant.stammdaten": "Firmendaten geändert", "einrichtung.rollen": "Rollen und Freigaben geprüft", "support.anfrage": "Support-Anfrage gestellt", "support.status": "Support-Anfrage aktualisiert"
};

function detailText(a: AuditZeile): string {
  const d = a.details ?? {};
  if (a.aktion === "ki.analyse") return `${tr("Empfehlung")} ${d.empfehlung} · ${tr(String(d.ki))}${d.kosten_usd ? ` · USD ${d.kosten_usd}` : ""}`;
  if (a.aktion.startsWith("angebot.")) return `${d.bieter}${d.positionen != null ? ` · ${tr("{n} Positionen", { n: d.positionen })} · ${tr(String(d.ki))}` : ""}`;
  if (a.aktion.startsWith("entscheid.") && d.ki_empfehlung && d.ki_empfehlung !== d.bieter) return `${tr("Stufe {s}", { s: d.stufe })} · ${d.bieter} · ${tr("abweichend von KI-Empfehlung {b}", { b: d.ki_empfehlung })}`;
  if (a.aktion.startsWith("entscheid.")) return `${tr("Stufe {s}", { s: d.stufe })}${d.bieter ? ` · ${d.bieter}` : ""}${typeof d.betrag === "number" ? ` · CHF ${Math.round(d.betrag).toLocaleString("de-CH")}` : ""}${d.begruendung ? ` · „${d.begruendung}“` : ""}`;
  if (a.aktion === "regelwerk.geaendert") { const v = d.vorher as any, n = d.nachher as any; return `A ${v?.A} → ${n?.A}, B ${v?.B} → ${n?.B}`; }
  if (a.aktion === "benutzer.angelegt") return `${tr("Rolle")} ${rolleText(String(d.rolle))}`;
  if (a.aktion === "benutzer.geaendert") { const n = d.nachher as any; return `${tr("Rolle")} ${rolleText(n?.rolle)}, ${n?.aktiv ? tr("aktiv") : tr("deaktiviert")}`; }
  if (a.aktion === "pakete.importiert") return `${tr("{a} neu, {b} aktualisiert", { a: d.neu, b: d.aktualisiert })}${(d.uebersprungen as string[])?.length ? ", " + tr("{n} vergeben (unverändert)", { n: (d.uebersprungen as string[]).length }) : ""}${d.fehler ? ", " + tr("{n} Fehler", { n: d.fehler }) : ""}`;
  if (a.aktion === "export.erp") return `${d.format} · ${tr("{n} Bestellungen", { n: d.bestellungen })}`;
  if (typeof d.anzahl === "number") return tr("{n} Einträge", { n: d.anzahl });
  return "";
}

function zeigeStartpasswort(name: string, pw: string) {
  const box = document.createElement("div");
  box.className = "modal";
  box.innerHTML = `<div class="card" role="dialog" aria-modal="true"><h3>${tr("Startpasswort für {n}", { n: esc(name) })}</h3>
    <p class="sub">${tr("Nur jetzt sichtbar. Geben Sie es der Person auf sicherem Weg weiter (nicht per gewöhnlicher E-Mail).")}</p>
    <p><code class="startpw">${esc(pw)}</code></p><div class="row-end"><button class="btn pri" data-x>${tr("Fertig")}</button></div></div>`;
  document.body.appendChild(box);
  box.querySelector("[data-x]")!.addEventListener("click", () => box.remove());
}

export function adminView(ich: Ich, kiAktiv = false, projekte?: { html: string; mount: () => void }, schnittstellen?: { html: string; mount: () => void }) {
  return () => ({
    title: tr("Verwaltung"),
    crumb: `${ich.mandant.name}`,
    html: `<div class="grid g2" style="margin-bottom:18px">
      <div class="card"><h3>${tr("Mein Konto")}</h3><p class="sub">${esc(ich.name)} · ${esc(ich.email)} · <b>${esc(rolleText(ich.rolle))}</b></p>
        <form id="pwform" class="form"><label>${tr("Bisheriges Passwort")}<input type="password" name="alt" autocomplete="current-password" required></label>
        <label>${tr("Neues Passwort (mind. 10 Zeichen)")}<input type="password" name="neu" minlength="10" autocomplete="new-password" required></label>
        <button class="btn pri sm">${tr("Passwort ändern")}</button></form>
        <h4 style="margin-top:18px">${tr("Sprache")}</h4><p class="sub">${tr("Gilt für dieses Gerät. Exporte und Vergabeanträge erscheinen in der gewählten Sprache.")}</p>${umschalterHTML("kontolang", "seg langsw")}
        <h4 style="margin-top:18px">${tr("Zwei-Faktor-Anmeldung")}</h4><div id="tfa"></div></div>
      <div class="card"><h3>${tr("Rollen und Freigaben")}</h3><p class="sub">${tr("Wer darf was")}</p><table><tbody>
        <tr><td><b>${tr("Stufe {s}", { s: "A" })}</b></td><td class="muted">${tr("Einkauf bestätigt die autonome Vergabe des Agenten")}</td></tr>
        <tr><td><b>${tr("Stufe {s}", { s: "B" })}</b></td><td class="muted">${tr("Einkaufsleitung oder Geschäftsleitung gibt frei")}</td></tr>
        <tr><td><b>${tr("Stufe {s}", { s: "C" })}</b></td><td class="muted">${tr("Nur die Geschäftsleitung gibt frei")}</td></tr>
        <tr><td><b>${tr("Regelwerk")}</b></td><td class="muted">${tr("Geschäftsleitung und Administration")}</td></tr>
        <tr><td><b>${tr("Prüfprotokoll")}</b></td><td class="muted">${tr("Einkaufsleitung, Geschäftsleitung, Administration")}</td></tr>
        <tr><td><b>${tr("Projekte")}</b></td><td class="muted">${tr("Einkaufsleitung, Geschäftsleitung, Administration legen an und importieren Pakete")}</td></tr>
        <tr><td><b>${tr("Benutzer")}</b></td><td class="muted">${tr("Administration (entscheidet selbst nie über Vergaben)")}</td></tr></tbody></table></div></div>
      ${projekte?.html ?? ""}
      ${schnittstellen?.html ?? ""}
      ${ich.rechte.benutzer ? `<div class="card" style="margin-bottom:18px"><div class="hd"><div><h3>${tr("Benutzer")}</h3><p class="sub">${tr("Konten im Mandanten {m}", { m: esc(ich.mandant.name) })}</p></div></div>
        <div class="tbl"><table><thead><tr><th>${tr("Name")}</th><th>${tr("E-Mail")}</th><th>${tr("Rolle")}</th><th>${tr("Status")}</th><th>${tr("Sicherheit")}</th></tr></thead><tbody id="ulist"><tr><td colspan="5" class="muted">${tr("Lädt …")}</td></tr></tbody></table></div>
        <form id="uform" class="form inline"><input name="name" placeholder="${tr("Name")}" required maxlength="120"><input name="email" type="email" placeholder="${tr("E-Mail")}" required>
          <select name="rolle" class="sel">${ROLLEN.map(r => `<option value="${r[0]}">${tr(r[1])}</option>`).join("")}</select>
          <input name="passwort" type="password" placeholder="${tr("Startpasswort (mind. 10 Zeichen)")}" minlength="10" autocomplete="new-password" required><button class="btn pri sm">${tr("Benutzer anlegen")}</button></form></div>
      <div class="card" style="margin-bottom:18px"><div class="hd"><div><h3>${tr("Mandant {m}", { m: esc(ich.mandant.name) })}</h3><p class="sub">${tr("Sicherheit und Daten")}</p></div></div>
        <label class="nw"><input type="checkbox" id="tfapflicht" ${ich.zweiFaktorPflicht ? "checked" : ""}> ${tr("Zwei-Faktor-Anmeldung für alle Benutzer verlangen")}</label>
        <p class="sub" style="margin-top:12px">${tr("Vollständiger Export aller Daten des Mandanten (Projekte, Pakete, LV, Bieter, Entscheide, Angebote, KI-Läufe, Prüfprotokoll) als JSON, z. B. für eigene Archivierung oder beim Wechsel des Anbieters. Passwörter und Schlüssel sind nicht enthalten.")}</p>
        <a class="btn sm" href="/api/mandant/export" download>${tr("Alle Daten exportieren")}</a></div>` : ""}
      ${ich.rechte.audit ? `<div class="card" style="margin-bottom:18px"><div class="hd"><div><h3>${tr("KI-Agenten")}</h3><p class="sub" id="kistatus">${kiAktiv ? tr("Claude ist angebunden.") : tr("Kein KI-Zugang eingerichtet: Agenten arbeiten regelbasiert. Für Claude den Schlüssel ANTHROPIC_API_KEY auf dem Server setzen.")}</p></div>
        ${ich.rechte.regelwerk ? `<form id="budgetform" class="form inline" style="margin:0"><input name="budget" type="number" min="0" step="1" placeholder="${tr("Monatsbudget USD (leer = unbegrenzt)")}"><button class="btn sm">${tr("Budget speichern")}</button></form>` : ""}</div>
        <div class="tbl" style="max-height:320px"><table><thead><tr><th>${tr("Zeit")}</th><th>${tr("Person")}</th><th>${tr("BKP")}</th><th>${tr("Aufgabe")}</th><th>${tr("Modell")}</th><th>${tr("Status")}</th><th class="r">Tokens</th><th class="r">USD</th></tr></thead><tbody id="klist"><tr><td colspan="8" class="muted">${tr("Lädt …")}</td></tr></tbody></table></div></div>
      <div class="card"><div class="hd"><div><h3>${tr("Prüfprotokoll")}</h3><p class="sub">${tr("Jeder Eintrag ist mit dem vorherigen verkettet. Nachträgliche Änderungen werden erkannt.")}</p></div><div class="row-end"><a class="btn sm" href="/api/audit/export.csv?sprache=${sprache()}" download>${tr("Als CSV")}</a><span id="kette" class="tag">${tr("prüft …")}</span></div></div>
        <div class="tbl" style="max-height:560px"><table><thead><tr><th>${tr("Zeit")}</th><th>${tr("Person")}</th><th>${tr("Aktion")}</th><th>${tr("Objekt")}</th><th>${tr("Details")}</th></tr></thead><tbody id="alist"><tr><td colspan="5" class="muted">${tr("Lädt …")}</td></tr></tbody></table></div></div>` : ""}`,
    mount() {
      projekte?.mount();
      schnittstellen?.mount();
      const tfa = document.querySelector<HTMLElement>("#tfa");
      const zeichneTfa = () => { if (tfa) zweiFaktorBereich(tfa, ich, () => { zeichneTfa(); ladeAudit(); }); };
      zeichneTfa();
      document.querySelector<HTMLInputElement>("#tfapflicht")?.addEventListener("change", async e => {
        const el = e.target as HTMLInputElement;
        try { await api("PUT", "/api/mandant", { zwei_faktor_pflicht: el.checked }); ich.zweiFaktorPflicht = el.checked; meldung(el.checked ? tr("Zwei-Faktor ist jetzt Pflicht") : tr("Zwei-Faktor ist freiwillig")); ladeAudit(); }
        catch (x) { el.checked = !el.checked; meldung((x as Error).message, "fehler"); }
      });
      const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s);
      $("#pwform")?.addEventListener("submit", async e => {
        e.preventDefault();
        const f = e.target as HTMLFormElement, fd = new FormData(f);
        try { await api("POST", "/api/auth/passwort", { alt: fd.get("alt"), neu: fd.get("neu") }); f.reset(); meldung(tr("Passwort geändert. Andere Sitzungen wurden beendet.")); }
        catch (x) { meldung((x as Error).message, "fehler"); }
      });
      const ladeBenutzer = async () => {
        const L = await api<BenutzerZeile[]>("GET", "/api/benutzer");
        const tb = $("#ulist"); if (!tb) return;
        tb.innerHTML = L.map(u => `<tr><td><b>${esc(u.name)}</b></td><td>${esc(u.email)}</td>
          <td>${u.id === ich.id ? esc(rolleText(u.rolle)) : `<select class="sel" data-uid="${u.id}" data-f="rolle">${ROLLEN.map(r => `<option value="${r[0]}" ${r[0] === u.rolle ? "selected" : ""}>${tr(r[1])}</option>`).join("")}</select>`}</td>
          <td>${u.id === ich.id ? `<span class="tag okk">${tr("Sie")}</span>` : `<label class="nw"><input type="checkbox" data-uid="${u.id}" data-f="aktiv" ${u.aktiv ? "checked" : ""}> ${tr("aktiv")}</label>`}</td>
          <td class="nw">${u.totp_aktiv ? `<span class="tag okk" title="${tr("Zwei-Faktor-Anmeldung aktiv")}">2FA</span> ` : ""}${u.passwort_wechsel ? `<span class="tag warn">${tr("Startpasswort")}</span> ` : ""}
            ${u.id === ich.id ? "" : `<button class="btn sm" data-reset="${u.id}" data-name="${esc(u.name)}">${tr("Passwort zurücksetzen")}</button>${u.totp_aktiv ? ` <button class="btn sm" data-tfareset="${u.id}" data-name="${esc(u.name)}">${tr("2FA zurücksetzen")}</button>` : ""}`}</td></tr>`).join("");
        tb.querySelectorAll<HTMLElement>("[data-reset]").forEach(btn => btn.addEventListener("click", async () => {
          if (!(await bestaetige(tr("Passwort von {n} zurücksetzen?", { n: btn.dataset.name }), tr("Alle Sitzungen der Person werden beendet. Sie erhalten ein Startpasswort, das die Person bei der nächsten Anmeldung ersetzen muss."), tr("Zurücksetzen")))) return;
          try {
            const r = await api<{ startpasswort: string }>("PATCH", `/api/benutzer/${btn.dataset.reset}`, { passwort_zuruecksetzen: true });
            zeigeStartpasswort(btn.dataset.name!, r.startpasswort); ladeBenutzer(); ladeAudit();
          } catch (x) { meldung((x as Error).message, "fehler"); }
        }));
        tb.querySelectorAll<HTMLElement>("[data-tfareset]").forEach(btn => btn.addEventListener("click", async () => {
          if (!(await bestaetige(tr("Zwei-Faktor von {n} zurücksetzen?", { n: btn.dataset.name }), tr("Zum Beispiel bei verlorenem Telefon. Die Person meldet sich danach nur mit Passwort an und richtet die App neu ein."), tr("Zurücksetzen")))) return;
          try { await api("PATCH", `/api/benutzer/${btn.dataset.tfareset}`, { zwei_faktor_zuruecksetzen: true }); meldung(tr("Zwei-Faktor zurückgesetzt")); ladeBenutzer(); ladeAudit(); }
          catch (x) { meldung((x as Error).message, "fehler"); }
        }));
        tb.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-uid]").forEach(el => el.addEventListener("change", async () => {
          const body = el.dataset.f === "aktiv" ? { aktiv: (el as HTMLInputElement).checked } : { rolle: el.value };
          try { await api("PATCH", `/api/benutzer/${el.dataset.uid}`, body); meldung(tr("Gespeichert")); ladeAudit(); }
          catch (x) { meldung((x as Error).message, "fehler"); ladeBenutzer(); }
        }));
      };
      $("#uform")?.addEventListener("submit", async e => {
        e.preventDefault();
        const f = e.target as HTMLFormElement, fd = new FormData(f);
        try { await api("POST", "/api/benutzer", Object.fromEntries(fd)); f.reset(); meldung(tr("Benutzer angelegt")); ladeBenutzer(); ladeAudit(); }
        catch (x) { meldung((x as Error).message, "fehler"); }
      });
      const ladeAudit = async () => {
        if (!ich.rechte.audit) return;
        const d = await api<{ kette: { ok: boolean; eintraege: number; bruchBei?: number }; eintraege: AuditZeile[] }>("GET", "/api/audit?limit=300");
        const k = $("#kette"), tb = $("#alist"); if (!k || !tb) return;
        k.className = "tag " + (d.kette.ok ? "okk" : "bad");
        k.textContent = d.kette.ok ? "✓ " + tr("Kette intakt · {n} Einträge", { n: d.kette.eintraege }) : "✕ " + tr("Manipulation ab Eintrag {n}", { n: d.kette.bruchBei });
        tb.innerHTML = d.eintraege.map(a => `<tr title="Hash ${esc(a.hash.slice(0, 16))}…"><td class="nw">${esc(zeit(a.zeit))}</td><td>${esc(a.benutzer ?? tr("System"))}</td><td>${esc(AKTION[a.aktion] ? tr(AKTION[a.aktion]!) : a.aktion)}</td><td>${esc(trText(a.objekt))}</td><td class="muted">${esc(detailText(a))}</td></tr>`).join("");
      };
      const ladeKi = async () => {
        if (!ich.rechte.audit) return;
        const [st, L] = await Promise.all([api<{ aktiv: boolean; monat: { kosten_usd: number; laeufe: number; budget_usd: number | null } }>("GET", "/api/ki/status"), api<any[]>("GET", "/api/ki/laeufe")]);
        const ks = $("#kistatus"); if (ks) ks.textContent = `${st.aktiv ? tr("Claude ist angebunden.") : tr("Kein KI-Zugang: regelbasierte Agenten.")} ${tr("Diesen Monat {n} Läufe, USD {k}", { n: st.monat.laeufe, k: st.monat.kosten_usd.toFixed(2) })}${st.monat.budget_usd != null ? " " + tr("von USD {b}", { b: st.monat.budget_usd }) : ", " + tr("kein Budget gesetzt")}.`;
        const bf = $<HTMLFormElement>("#budgetform"); if (bf && st.monat.budget_usd != null) (bf.elements.namedItem("budget") as HTMLInputElement).value = String(st.monat.budget_usd);
        const tb = $("#klist"); if (!tb) return;
        tb.innerHTML = L.map(k => `<tr><td class="nw">${esc(zeit(k.erstellt_am))}</td><td>${esc(k.benutzer ?? "")}</td><td>${esc(k.bkp ?? "")}</td><td>${k.art === "analyse" ? tr("Analyse") : k.art === "frage" ? tr("Frag das Projekt") : tr("Angebot lesen")}</td><td class="muted">${esc(k.simuliert ? tr("regelbasiert") : k.modell)}</td>
          <td>${k.status === "ok" ? '<span class="tag okk">ok</span>' : `<span class="tag bad" title="${esc(k.fehler ?? "")}">${esc(k.status)}</span>`}</td><td class="r">${(k.tokens_ein + k.tokens_aus).toLocaleString("de-CH")}</td><td class="r">${Number(k.kosten_usd).toFixed(3)}</td></tr>`).join("") || `<tr><td colspan="8" class="muted">${tr("Noch keine Läufe")}</td></tr>`;
      };
      $("#budgetform")?.addEventListener("submit", async e => {
        e.preventDefault();
        const v = ((e.target as HTMLFormElement).elements.namedItem("budget") as HTMLInputElement).value;
        try { await api("PUT", "/api/ki/budget", { budget_usd: v === "" ? null : Number(v) }); meldung(tr("KI-Budget gespeichert")); ladeKi(); ladeAudit(); }
        catch (x) { meldung((x as Error).message, "fehler"); }
      });
      ladeKi().catch(x => meldung(x.message, "fehler"));
      if (ich.rechte.benutzer) ladeBenutzer().catch(x => meldung(x.message, "fehler"));
      ladeAudit().catch(x => meldung(x.message, "fehler"));
    }
  });
}
