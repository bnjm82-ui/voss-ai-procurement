/** Einstellungen auf diesem Gerät: Passkey einrichten und Push-Mitteilungen ein- oder ausschalten (Serverbetrieb). */
import { browserSupportsWebAuthn, startRegistration, type PublicKeyCredentialCreationOptionsJSON } from "@simplewebauthn/browser";
import { api } from "../api";
import { tr } from "../i18n";
import { esc } from "../ui";

export const geraeteName = () => {
  const u = navigator.userAgent;
  return /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Mac/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows" : "Gerät";
};
export const alsAppGestartet = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const istIos = () => /iPhone|iPad/.test(navigator.userAgent);

/** Fragt nach dem Passwort (für Passkey einrichten oder entfernen) */
export function passwortAbfrage(titel: string, text: string): Promise<string | null> {
  return new Promise(resolve => {
    const box = document.createElement("div");
    box.className = "modal hb-sheet";
    box.innerHTML = `<form class="card" role="dialog" aria-modal="true" aria-labelledby="hpt"><h3 id="hpt">${esc(titel)}</h3><p class="sub">${esc(text)}</p>
      <label class="hb-code">${tr("Passwort")}<input type="password" name="pw" autocomplete="current-password" required maxlength="200"></label>
      <button class="btn pri hb-gross">${tr("Weiter")}</button><button type="button" class="btn hb-gross hb-ab" data-x>${tr("Abbrechen")}</button></form>`;
    document.body.appendChild(box);
    const zu = (v: string | null) => { box.remove(); resolve(v); };
    box.querySelector("form")!.addEventListener("submit", e => { e.preventDefault(); zu(box.querySelector<HTMLInputElement>("[name=pw]")!.value); });
    box.querySelector("[data-x]")!.addEventListener("click", () => zu(null));
    box.addEventListener("keydown", e => { if (e.key === "Escape") zu(null); });
    box.querySelector<HTMLInputElement>("[name=pw]")!.focus();
  });
}

export interface PasskeyInfo { id: string; name: string; erstellt_am: string; zuletzt_am: string | null }
export const passkeys = () => api<PasskeyInfo[]>("GET", "/api/passkeys");
export const passkeysMoeglich = () => browserSupportsWebAuthn() && window.isSecureContext;

/** Richtet auf diesem Gerät einen Passkey ein. Liefert false bei Abbruch. */
export async function passkeyEinrichten(): Promise<boolean> {
  const pw = await passwortAbfrage(tr("Passkey einrichten"), tr("Zur Sicherheit zuerst Ihr Passwort. Danach fragt das Gerät nach Face ID, Fingerabdruck oder Geräte-PIN."));
  if (pw === null) return false;
  const o = await api<PublicKeyCredentialCreationOptionsJSON>("POST", "/api/passkeys/optionen", { passwort: pw });
  const antwort = await startRegistration({ optionsJSON: o });
  await api("POST", "/api/passkeys", { antwort, name: geraeteName() });
  return true;
}

export async function passkeyEntfernen(id: string): Promise<boolean> {
  const pw = await passwortAbfrage(tr("Passkey entfernen"), tr("Danach gelten Entscheide auf diesem Konto ohne Passkey-Bestätigung (ausser mit Code aus der Authenticator-App)."));
  if (pw === null) return false;
  const r = await fetch(`/api/passkeys/${id}`, { method: "DELETE", credentials: "same-origin", headers: { "content-type": "application/json", "x-voss": "1" }, body: JSON.stringify({ passwort: pw }) });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.fehler ?? tr("Fehler {n}", { n: r.status }));
  return true;
}

/* ---------- Push ---------- */
export type PushStand = "aktiv" | "aus" | "gesperrt" | "nicht-installiert" | "nicht-moeglich";

const swBereit = async () => ("serviceWorker" in navigator ? navigator.serviceWorker.getRegistration() : undefined);

export async function pushStand(): Promise<PushStand> {
  if (!("Notification" in window) || !("PushManager" in window) || !("serviceWorker" in navigator)) return istIos() && !alsAppGestartet() ? "nicht-installiert" : "nicht-moeglich";
  if (Notification.permission === "denied") return "gesperrt";
  const reg = await swBereit();
  if (!reg) return "nicht-moeglich";
  return (await reg.pushManager.getSubscription()) ? "aktiv" : "aus";
}

const schluesselBytes = (b64: string) => {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, c => c.charCodeAt(0));
};

export async function pushEinschalten(): Promise<PushStand> {
  if ((await Notification.requestPermission()) !== "granted") return "gesperrt";
  const reg = await swBereit();
  if (!reg) return "nicht-moeglich";
  const { schluessel } = await api<{ schluessel: string }>("GET", "/api/push/schluessel");
  const abo = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: schluesselBytes(schluessel) }));
  await api("POST", "/api/push/abo", { ...abo.toJSON(), geraet: geraeteName() });
  return "aktiv";
}

export async function pushAusschalten(): Promise<PushStand> {
  const abo = await (await swBereit())?.pushManager.getSubscription();
  if (abo) {
    await fetch("/api/push/abo", { method: "DELETE", credentials: "same-origin", headers: { "content-type": "application/json", "x-voss": "1" }, body: JSON.stringify({ endpoint: abo.endpoint }) }).catch(() => undefined);
    await abo.unsubscribe();
  }
  return "aus";
}

export const PUSH_TEXT: Record<PushStand, string> = {
  aktiv: "Eingeschaltet: Sie erfahren sofort, wenn eine Freigabe auf Sie wartet.",
  aus: "Ausgeschaltet.",
  gesperrt: "Im Browser blockiert. In den Einstellungen des Handys für diese App erlauben.",
  "nicht-installiert": "Auf dem iPhone zuerst über Teilen → „Zum Home-Bildschirm“ installieren, dann hier einschalten.",
  "nicht-moeglich": "Auf diesem Gerät oder in diesem Browser nicht verfügbar."
};
