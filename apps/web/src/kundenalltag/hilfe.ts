/**
 * Ansichten „Hilfe & Support“ (#/hilfe), „Support-Anfrage“ (#/support) und „Status“ (#/status).
 * Funktionieren in der Offline-Demo, im Firmenbetrieb, als Handy-App und in der Desktop-App;
 * Anfragen werden nur im Firmenbetrieb an den Server geschickt.
 */
import { api, type Ich } from "../api";
import { istDesktop } from "../desktop";
import { esc, meldung } from "../ui";
import { ARTIKEL, KATEGORIEN, suche, type Artikel, type Kategorie } from "./artikel";
import { starteTour } from "./tour";

export interface Kontakt { email: string | null; telefon: string | null; zeiten: string | null; status_url: string | null; }
const LEER: Kontakt = { email: null, telefon: null, zeiten: null, status_url: null };
let kontakt: Kontakt = LEER;
let kontaktGeladen = false;

const ich = (): Ich | null => (window as any).VICH ?? null;
const hashParam = (k: string) => new URLSearchParams(location.hash.split("?")[1] ?? "").get(k);
const offen = (s: string) => `<span class="platzhalter">[${esc(s)}]</span>`;

export function appArt(): string {
  if (istDesktop() || "__TAURI_INTERNALS__" in window) return "Desktop-App";
  if (matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true) return "Handy-App";
  return "Browser";
}

async function ladeKontakt(): Promise<Kontakt> {
  if (kontaktGeladen || !ich()) return kontakt;
  try { kontakt = await api<Kontakt>("GET", "/api/support/kontakt"); kontaktGeladen = true; } catch { /* Platzhalter */ }
  return kontakt;
}

export function kontaktHTML(k: Kontakt = kontakt): string {
  return `<dl class="kontakt"><dt>E-Mail</dt><dd>${k.email ? `<a href="mailto:${esc(k.email)}">${esc(k.email)}</a>` : offen("Support-E-Mail folgt")}</dd>
    <dt>Telefon</dt><dd>${k.telefon ? `<a href="tel:${esc(k.telefon.replace(/[^\d+]/g, ""))}">${esc(k.telefon)}</a>` : offen("Telefonnummer folgt")}</dd>
    <dt>Servicezeiten</dt><dd>${k.zeiten ? esc(k.zeiten) : offen("Servicezeiten folgen")}</dd></dl>`;
}

const sichtbareArtikel = () => ARTIKEL.filter(a => !a.nurServer || ich());

function liste(L: Artikel[]): string {
  if (!L.length) return `<p class="sub">Nichts gefunden. Versuchen Sie ein anderes Wort oder <a href="#/support">fragen Sie den Support</a>.</p>`;
  return `<div class="hl-liste">${L.map(a => `<a class="hl-art" href="#/hilfe?a=${a.id}"><small>${esc(KATEGORIEN[a.kat])}</small><b>${esc(a.titel)}</b><span>${esc(a.kurz)}</span></a>`).join("")}</div>`;
}

function seitenleiste(): string {
  return `<div class="card hl-seite"><h3>Noch Fragen?</h3><p class="sub">Wir helfen gerne weiter.</p>
      <div class="hl-knoepfe"><a class="btn pri sm" href="#/support">Support-Anfrage stellen</a><button class="btn sm" data-tour>Produkt-Tour starten</button><a class="btn sm" href="#/status">Status prüfen</a>${ich() && (ich()!.rechte.benutzer || ich()!.rechte.projekte) ? '<a class="btn sm" href="#/start">Einrichtung</a>' : ""}</div>
      <h4>Kontakt</h4><div data-kontakt>${kontaktHTML()}</div></div>`;
}

export function hilfeView() {
  const id = hashParam("a"), a = id ? ARTIKEL.find(x => x.id === id) : undefined;
  if (a) {
    const verwandt = sichtbareArtikel().filter(x => x.kat === a.kat && x.id !== a.id).slice(0, 4);
    return {
      title: a.titel, crumb: `Hilfe · ${KATEGORIEN[a.kat]}`,
      html: `<div class="hl-grid"><article class="card hl-text"><a href="#/hilfe" class="hl-zurueck">← Alle Themen</a><h2>${esc(a.titel)}</h2>${a.html}
          ${a.nurServer && !ich() ? '<p class="rechte-hinweis">Diese Funktion gibt es im Firmenbetrieb mit Anmeldung, nicht in der Offline-Demo.</p>' : ""}
          <div class="hl-nuetzlich"><span>War das hilfreich?</span><button class="btn sm" data-nuetzlich="ja">Ja</button><a class="btn sm" href="#/support?betreff=${encodeURIComponent("Frage zu: " + a.titel)}">Nein, Support fragen</a></div></article>
        <div>${verwandt.length ? `<div class="card" style="margin-bottom:18px"><h3>Verwandte Themen</h3>${liste(verwandt)}</div>` : ""}${seitenleiste()}</div></div>`,
      mount: () => mountGemeinsam()
    };
  }
  const q = hashParam("q") ?? "";
  return {
    title: "Hilfe & Support", crumb: "Anleitungen, Support, Status",
    html: `<div class="hl-grid"><div><div class="card hl-kopf"><h3>Wobei können wir helfen?</h3>
        <input type="search" id="hsuche" class="hl-suche" placeholder="Suchen, z. B. Passwort vergessen" value="${esc(q)}" aria-label="Hilfe durchsuchen" autocomplete="off">
        <div class="seg hl-kat" id="hkat"><button data-k="" class="on">Alle</button>${(Object.keys(KATEGORIEN) as Kategorie[]).map(k => `<button data-k="${k}">${esc(KATEGORIEN[k])}</button>`).join("")}</div></div>
        <div id="htreffer" class="card">${liste(q ? suche(q, sichtbareArtikel()) : sichtbareArtikel())}</div></div>
      ${seitenleiste()}</div>`,
    mount: () => {
      const inp = document.querySelector<HTMLInputElement>("#hsuche")!, out = document.querySelector<HTMLElement>("#htreffer")!;
      let kat = "";
      const zeichne = () => { const L = suche(inp.value, sichtbareArtikel()).filter(a => !kat || a.kat === kat); out.innerHTML = liste(L); };
      inp.addEventListener("input", zeichne);
      document.querySelector("#hkat")!.addEventListener("click", e => {
        const b = (e.target as Element).closest<HTMLButtonElement>("button"); if (!b) return;
        kat = b.dataset.k ?? ""; document.querySelectorAll("#hkat button").forEach(x => x.classList.toggle("on", x === b)); zeichne();
      });
      if (!matchMedia("(pointer: coarse)").matches) inp.focus();
      return mountGemeinsam();
    }
  };
}

function mountGemeinsam() {
  const v = document.querySelector<HTMLElement>("#view")!;
  const klick = (e: Event) => {
    const t = e.target as Element;
    if (t.closest("[data-tour]")) { e.preventDefault(); starteTour(); }
    const n = t.closest<HTMLElement>("[data-nuetzlich]"); if (n) { n.parentElement!.innerHTML = "<span>Danke für die Rückmeldung.</span>"; }
  };
  v.addEventListener("click", klick);
  ladeKontakt().then(k => v.querySelectorAll("[data-kontakt]").forEach(el => (el.innerHTML = kontaktHTML(k))));
  return () => v.removeEventListener("click", klick);
}

/* ---------- Support-Anfrage ---------- */
interface Ticket { id: string; nummer: number; kategorie: string; dringlichkeit: string; betreff: string; text: string; status: string; antwort: string; erstellt_am: string; benutzer: string | null; }
const KAT_TEXT: Record<string, string> = { frage: "Frage zur Bedienung", fehler: "Fehler melden", wunsch: "Wunsch oder Idee", zugang: "Anmeldung und Zugang", daten: "Daten und Import" };
const DR_TEXT: Record<string, string> = { niedrig: "Niedrig", normal: "Normal", hoch: "Hoch", kritisch: "Kritisch" };
const ST_TEXT: Record<string, [string, string]> = { offen: ["Offen", ""], in_bearbeitung: ["In Bearbeitung", "acc"], beantwortet: ["Beantwortet", "okk"], erledigt: ["Erledigt", "okk"] };

export function supportView() {
  const u = ich(), betreff = hashParam("betreff") ?? "";
  const vorherigeAnsicht = sessionStorage.getItem("voss.letzteAnsicht") ?? "";
  const form = `<form id="sform" class="form sform"><label>Worum geht es?<select name="kategorie" class="sel" required>${Object.entries(KAT_TEXT).map(([k, t]) => `<option value="${k}">${t}</option>`).join("")}</select></label>
      <label>Wie dringend? <a href="#/hilfe?a=dringlichkeit" class="klein">Was heisst das?</a><select name="dringlichkeit" class="sel">${Object.entries(DR_TEXT).map(([k, t]) => `<option value="${k}" ${k === "normal" ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <label>Betreff<input name="betreff" required minlength="3" maxlength="200" value="${esc(betreff)}" placeholder="z. B. Import der Bieterliste bricht ab"></label>
      <label>Beschreibung<textarea name="text" rows="6" required minlength="10" maxlength="5000" placeholder="Was wollten Sie tun? Was ist passiert? Seit wann?"></textarea></label>
      <label class="nw"><input type="checkbox" name="technik" checked> Technische Angaben mitsenden (App-Art, Browser, zuletzt geöffnete Ansicht${vorherigeAnsicht ? `: ${esc(vorherigeAnsicht)}` : ""})</label>
      <button class="btn pri sm">Anfrage senden</button></form>`;
  return {
    title: "Support-Anfrage", crumb: "Hilfe & Support",
    html: `<div class="hl-grid"><div>
        <div class="card" style="margin-bottom:18px"><h3>Anfrage an den Support</h3>
          ${u ? `<p class="sub">Sie schreiben als ${esc(u.name)} (${esc(u.rolleText)}, ${esc(u.mandant.name)}). Den Stand sehen Sie unten.</p><div id="sbox">${form}</div>`
            : `<p class="rechte-hinweis">In der Offline-Demo werden keine Anfragen verschickt. Im Firmenbetrieb mit Anmeldung geht die Anfrage direkt aus der App an den Support. Bis dahin erreichen Sie uns so:</p>${kontaktHTML()}`}</div>
        ${u ? `<div class="card"><div class="hd"><div><h3>${u.rechte.benutzer ? "Anfragen Ihrer Firma" : "Meine Anfragen"}</h3><p class="sub">Neueste zuerst</p></div></div><div id="sliste"><p class="sub">Lädt …</p></div></div>` : ""}
      </div>${seitenleiste()}</div>`,
    mount: () => {
      const ab = mountGemeinsam();
      if (!u) return ab;
      const ladeListe = async () => {
        const el = document.querySelector<HTMLElement>("#sliste"); if (!el) return;
        try {
          const L = await api<Ticket[]>("GET", "/api/support/tickets");
          el.innerHTML = L.length ? L.map(t => `<div class="ticket"><div class="hd"><b>#${t.nummer} ${esc(t.betreff)}</b><span class="tag ${ST_TEXT[t.status]?.[1] ?? ""}">${esc(ST_TEXT[t.status]?.[0] ?? t.status)}</span></div>
              <small class="muted">${new Date(t.erstellt_am).toLocaleString("de-CH", { dateStyle: "short", timeStyle: "short" })} · ${esc(KAT_TEXT[t.kategorie] ?? t.kategorie)} · ${esc(DR_TEXT[t.dringlichkeit] ?? t.dringlichkeit)}${u.rechte.benutzer && t.benutzer ? ` · ${esc(t.benutzer)}` : ""}</small>
              ${t.antwort ? `<p class="antwort"><b>Antwort des Supports:</b> ${esc(t.antwort)}</p>` : ""}
              ${t.status !== "erledigt" ? `<button class="btn sm" data-erledigt="${esc(t.id)}">Als erledigt markieren</button>` : ""}</div>`).join("")
            : `<p class="sub">Noch keine Anfragen.</p>`;
        } catch (x) { el.innerHTML = `<p class="sub">${esc((x as Error).message)}</p>`; }
      };
      ladeListe();
      const v = document.querySelector<HTMLElement>("#view")!;
      const klick = async (e: Event) => {
        const b = (e.target as Element).closest<HTMLElement>("[data-erledigt]"); if (!b) return;
        try { await api("POST", `/api/support/tickets/${b.dataset.erledigt}/erledigt`); meldung("Anfrage als erledigt markiert"); ladeListe(); }
        catch (x) { meldung((x as Error).message, "fehler"); }
      };
      v.addEventListener("click", klick);
      document.querySelector<HTMLFormElement>("#sform")?.addEventListener("submit", async e => {
        e.preventDefault();
        const f = e.target as HTMLFormElement, d = new FormData(f), knopf = f.querySelector<HTMLButtonElement>("button.pri")!;
        const kontext = d.get("technik") ? { ansicht: vorherigeAnsicht.slice(0, 200), app: appArt(), browser: navigator.userAgent.slice(0, 300), projekt: String((window as any).VD?.projekt?.name ?? "").slice(0, 200) } : {};
        knopf.disabled = true;
        try {
          const t = await api<{ nummer: number }>("POST", "/api/support/tickets", { kategorie: d.get("kategorie"), dringlichkeit: d.get("dringlichkeit"), betreff: d.get("betreff"), text: d.get("text"), kontext });
          document.querySelector("#sbox")!.innerHTML = `<div class="sdanke"><h4>Danke, Ihre Anfrage #${t.nummer} ist eingegangen.</h4><p class="sub">Sie sehen ihren Stand unten. Antworten erscheinen hier in der App.</p><a class="btn sm" href="#/support" data-neu>Weitere Anfrage</a></div>`;
          document.querySelector("[data-neu]")!.addEventListener("click", ev => { ev.preventDefault(); (window as any).VAPP.render(); });
          ladeListe();
        } catch (x) { meldung((x as Error).message, "fehler"); knopf.disabled = false; }
      });
      return () => { ab(); v.removeEventListener("click", klick); };
    }
  };
}

/* ---------- Status ---------- */
interface ServerStatus { ok: boolean; zeit: string; version: string; gestartet_am: string; komponenten: { id: string; name: string; zustand: "betrieb" | "stoerung" | "regelbasiert" }[]; status_url: string | null; }
const ZUSTAND: Record<string, [string, string]> = { betrieb: ["In Betrieb", "ok"], stoerung: ["Störung", "bad"], regelbasiert: ["Regelbasiert (ohne KI-Zugang)", "warn"], offline: ["Nicht verbunden", "warn"], demo: ["Offline-Demo", "neutral"] };

export function statusView() {
  const zeile = (name: string, z: string, info = "") => `<div class="st-zeile"><span class="st-punkt ${ZUSTAND[z]?.[1] ?? "neutral"}"></span><b>${esc(name)}</b><span>${esc(ZUSTAND[z]?.[0] ?? z)}</span>${info ? `<small class="muted">${esc(info)}</small>` : ""}</div>`;
  return {
    title: "Status", crumb: "Hilfe & Support",
    html: `<div class="hl-grid"><div><div class="card" style="margin-bottom:18px"><div class="hd"><div><h3>Systemstatus</h3><p class="sub" id="stzeit">Wird geprüft …</p></div><button class="btn sm" id="stneu">Erneut prüfen</button></div><div id="stliste"></div></div>
        <div class="card"><h3>Öffentliche Statusseite und Wartungen</h3><p class="sub" id="stextern">Angekündigte Wartungen und Störungen veröffentlicht Voss auf einer unabhängigen Statusseite. Sie ist auch erreichbar, wenn die App selbst nicht lädt.</p><div id="sturl"></div></div></div>
      ${seitenleiste()}</div>`,
    mount: () => {
      const ab = mountGemeinsam();
      const pruefe = async () => {
        const L = document.querySelector<HTMLElement>("#stliste"), zt = document.querySelector<HTMLElement>("#stzeit"), url = document.querySelector<HTMLElement>("#sturl");
        if (!L || !zt || !url) return;
        const geraet = zeile("Ihr Gerät", navigator.onLine ? "betrieb" : "offline", navigator.onLine ? `online · ${appArt()}` : `kein Netz · ${appArt()}`);
        if (!ich()) {
          L.innerHTML = geraet + zeile("App", "demo", "läuft lokal mit fiktiven Beispieldaten, ohne Server");
          zt.textContent = `Geprüft ${new Date().toLocaleTimeString("de-CH")}`;
          url.innerHTML = `<p>${offen("Adresse der Statusseite folgt")}</p>`;
          return;
        }
        try {
          const r = await fetch("/api/status", { cache: "no-store" });
          const s = (await r.json()) as ServerStatus;
          L.innerHTML = geraet + s.komponenten.map(k => zeile(k.name, k.zustand)).join("");
          zt.innerHTML = `${s.ok ? "Alle Kernsysteme in Betrieb" : "<b>Es gibt eine Störung</b>"} · geprüft ${new Date(s.zeit).toLocaleTimeString("de-CH")} · Version ${esc(s.version)}`;
          url.innerHTML = s.status_url ? `<a class="btn sm" href="${esc(s.status_url)}" target="_blank" rel="noopener">Statusseite öffnen</a>` : `<p>${offen("Adresse der Statusseite folgt")}</p>`;
        } catch {
          L.innerHTML = geraet + zeile("Server", "stoerung", "nicht erreichbar");
          zt.textContent = `Server nicht erreichbar · geprüft ${new Date().toLocaleTimeString("de-CH")}`;
        }
      };
      pruefe();
      const knopf = document.querySelector("#stneu")!;
      knopf.addEventListener("click", pruefe);
      addEventListener("online", pruefe); addEventListener("offline", pruefe);
      return () => { ab(); removeEventListener("online", pruefe); removeEventListener("offline", pruefe); };
    }
  };
}
