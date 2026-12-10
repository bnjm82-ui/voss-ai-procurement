/**
 * Startseite der Desktop-App (Tauri): Server des Unternehmens wählen oder Offline-Demo.
 * Läuft nur in der mitgelieferten Oberfläche der Desktop-App; im Browser ohne Wirkung.
 */
import { esc } from "./ui";
import { MARKE_HTML } from "./marke";
import { tr, umschalterHTML } from "./i18n";

const ZIEL = "voss.desktop.ziel";
/** Nur die mitgelieferte Oberfläche (tauri://localhost bzw. http://tauri.localhost unter Windows), nicht die geladene Server-Seite */
export const istDesktop = () => "__TAURI_INTERNALS__" in window && (location.protocol === "tauri:" || location.hostname === "tauri.localhost" || "__VOSS_DESKTOP_TEST__" in window);

/** Prüft eine Serveradresse: HTTPS, ausser für den eigenen Rechner (Test). Liefert die normierte Adresse oder einen Fehlertext. */
export function pruefeAdresse(eingabe: string): { url: string } | { fehler: string } {
  let s = eingabe.trim();
  if (!s) return { fehler: tr("Bitte die Adresse des Servers eingeben") };
  if (!/^[a-z]+:\/\//i.test(s)) s = "https://" + s;
  let u: URL;
  try { u = new URL(s); } catch { return { fehler: tr("Das ist keine gültige Adresse") }; }
  const lokal = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && lokal)) return { fehler: tr("Aus Sicherheitsgründen nur HTTPS-Adressen") };
  if (u.username || u.password) return { fehler: tr("Bitte ohne Benutzername in der Adresse") };
  return { url: u.origin + "/" };
}

/** Liefert true, wenn die App hier weiterstarten soll (Offline-Demo); sonst übernimmt die Startseite oder es wird weitergeleitet. */
export function desktopStart(): boolean {
  const wahl = new URLSearchParams(location.search).has("wahl"), ziel = localStorage.getItem(ZIEL);
  if (!wahl && ziel === "offline") return true;
  if (!wahl && ziel) { const p = pruefeAdresse(ziel); if ("url" in p) { location.replace(p.url); return false; } }

  const box = document.createElement("div");
  box.className = "login";
  box.innerHTML = `<form class="card" id="desktopform" novalidate>
    ${MARKE_HTML}
    ${umschalterHTML("desktoplang", "seg langsw")}
    <h1>${tr("Verbinden")}</h1>
    <p class="sub">${tr("Adresse des Voss-Servers Ihres Unternehmens. Die Anmeldung folgt danach.")}</p>
    <label>${tr("Server")}<input name="server" inputmode="url" autocomplete="url" placeholder="voss.firma.ch" value="${esc(ziel && ziel !== "offline" ? ziel : "")}" autofocus></label>
    <p class="err" id="desktoperr" role="alert"></p>
    <button class="btn pri" type="submit">${tr("Verbinden")}</button>
    <button class="btn" type="button" id="offline">${tr("Offline-Demo ohne Server")}</button>
    <p class="sub klein">${tr("Später wechseln: Menü Voss → Server wechseln.")}</p>
  </form>`;
  document.body.appendChild(box);
  const form = box.querySelector<HTMLFormElement>("form")!, err = box.querySelector("#desktoperr")!;
  form.addEventListener("submit", e => {
    e.preventDefault();
    const p = pruefeAdresse(String(new FormData(form).get("server") ?? ""));
    if ("fehler" in p) { err.textContent = p.fehler; return; }
    localStorage.setItem(ZIEL, p.url);
    location.replace(p.url);
  });
  box.querySelector("#offline")!.addEventListener("click", () => { localStorage.setItem(ZIEL, "offline"); location.replace(location.pathname); });
  return false;
}
