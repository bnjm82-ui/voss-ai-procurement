/**
 * Bestätigung eines Entscheids mit dem zweiten Faktor: Passkey (Face ID, Fingerabdruck, Windows Hello)
 * oder Code aus der Authenticator-App. Verlangt der Server eine Bestätigung (Antwort 428),
 * öffnet sich ein Fenster; danach wird der Entscheid mit der Bestätigung erneut gesendet.
 */
import { startAuthentication, type PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import { ApiFehler } from "../api";
import { tr, trText } from "../i18n";
import { esc } from "../ui";

export type Verfahren = "passkey" | "code";
export type Bestaetigung = { passkey?: unknown; code?: string };
interface Anforderung { verfahren: Verfahren[]; passkey?: PublicKeyCredentialRequestOptionsJSON | null }

const FINGER = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M12 11v3.5c0 2.4-.7 4.6-2 6.5"/><path d="M8.5 9.5A3.5 3.5 0 0 1 15.5 11v2c0 2.9-.8 5.6-2.3 8"/><path d="M5.5 16.5c.6-1.6 1-3.4 1-5.5a5.5 5.5 0 0 1 11 0v2c0 1.7-.2 3.4-.6 5"/><path d="M4 9.5A8.5 8.5 0 0 1 20 9.5"/><path d="M18.9 16.5c.1-.8.1-1.6.1-2.5"/></svg>`;
export const FINGERABDRUCK = FINGER;

/** Fenster für die Bestätigung. demo: nur Vorführung, es wird nichts geprüft. */
export function bestaetigungsFenster(o: { titel: string; text: string; anforderung: Anforderung; fehler?: string; demo?: boolean }): Promise<Bestaetigung | null> {
  return new Promise(resolve => {
    const box = document.createElement("div");
    box.className = "modal hb-sheet";
    const pk = o.demo || (o.anforderung.verfahren.includes("passkey") && o.anforderung.passkey);
    const code = !o.demo && o.anforderung.verfahren.includes("code");
    box.innerHTML = `<form class="card" role="dialog" aria-modal="true" aria-labelledby="hbt">
      <div class="hb-bio">${FINGER}</div>
      <h3 id="hbt">${esc(o.titel)}</h3><p class="sub">${esc(o.text)}</p>
      ${o.fehler ? `<p class="hb-fehler" role="alert">${esc(o.fehler)}</p>` : ""}
      ${pk ? `<button type="button" class="btn pri hb-gross" data-pk>${o.demo ? tr("Mit Face ID / Fingerabdruck bestätigen") : tr("Mit Passkey bestätigen")}</button>` : ""}
      ${pk && code ? `<div class="hb-oder"><span>${tr("oder")}</span></div>` : ""}
      ${code ? `<label class="hb-code">${tr("Code aus der Authenticator-App")}<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7" placeholder="123 456" ${pk ? "" : "required"}></label><button class="btn ${pk ? "" : "pri"} hb-gross">${tr("Mit Code bestätigen")}</button>` : ""}
      ${o.demo ? `<p class="hb-hinweis">${tr("Demo: Im echten Betrieb fragt das Handy hier nach Face ID, Fingerabdruck oder Geräte-PIN. Der Server prüft die Signatur, bevor der Entscheid gilt.")}</p>` : ""}
      <button type="button" class="btn hb-gross hb-ab" data-x>${tr("Abbrechen")}</button></form>`;
    document.body.appendChild(box);
    const zu = (v: Bestaetigung | null) => { box.remove(); resolve(v); };
    const fehler = (t: string) => {
      let p = box.querySelector(".hb-fehler");
      if (!p) { p = document.createElement("p"); p.className = "hb-fehler"; p.setAttribute("role", "alert"); box.querySelector(".sub")!.after(p); }
      p.textContent = t;
    };
    box.querySelector("[data-x]")!.addEventListener("click", () => zu(null));
    box.addEventListener("keydown", e => { if (e.key === "Escape") zu(null); });
    box.querySelector("form")!.addEventListener("submit", e => {
      e.preventDefault();
      const c = (box.querySelector<HTMLInputElement>("[name=code]")?.value ?? "").replace(/\s/g, "");
      if (!/^\d{6}$/.test(c)) { fehler(tr("Bitte den 6-stelligen Code eingeben.")); return; }
      zu({ code: c });
    });
    const knopf = box.querySelector<HTMLButtonElement>("[data-pk]");
    knopf?.addEventListener("click", async () => {
      if (o.demo) {
        box.querySelector(".hb-bio")!.classList.add("ok");
        knopf.disabled = true;
        setTimeout(() => zu({ passkey: "demo" }), 650);
        return;
      }
      knopf.disabled = true;
      try { zu({ passkey: await startAuthentication({ optionsJSON: o.anforderung.passkey! }) }); }
      catch (x) {
        knopf.disabled = false;
        fehler((x as Error).name === "NotAllowedError" ? tr("Abgebrochen oder Zeit abgelaufen. Bitte nochmals versuchen.") : tr("Passkey konnte nicht verwendet werden: {e}", { e: trText((x as Error).message) }));
      }
    });
    (knopf ?? box.querySelector<HTMLInputElement>("[name=code]"))?.focus();
  });
}

/**
 * Sendet einen Entscheid; verlangt der Server eine Bestätigung, fragt das Fenster danach und sendet erneut.
 * Liefert null, wenn die Person abbricht.
 */
export async function mitBestaetigung<T>(senden: (b?: Bestaetigung) => Promise<T>, titel: string, text: string): Promise<T | null> {
  let best: Bestaetigung | undefined, fehlerText: string | undefined;
  for (let versuch = 0; versuch < 4; versuch++) {
    try { return await senden(best); }
    catch (e) {
      const a = e instanceof ApiFehler ? (e.daten?.bestaetigung as Anforderung | undefined) : undefined;
      if (!a || !(e instanceof ApiFehler) || (e.status !== 428 && e.status !== 400)) throw e;
      // Falscher Code: Fenster erneut, mit frischer Passkey-Herausforderung
      if (e.status === 400) { fehlerText = e.message; best = undefined; continue; }
      const b = await bestaetigungsFenster({ titel, text, anforderung: a, fehler: fehlerText });
      if (!b) return null;
      best = b; fehlerText = undefined;
    }
  }
  throw new Error(tr("Bestätigung nicht möglich. Bitte später nochmals versuchen."));
}
