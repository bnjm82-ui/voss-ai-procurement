/** Anmeldemaske. Löst auf, sobald die Anmeldung erfolgreich war. */
import { api, ApiFehler } from "./api";
import { esc } from "./ui";
import { MARKE_HTML } from "./marke";
import { tr, umschalterHTML } from "./i18n";

export function anmelden(): Promise<void> {
  return new Promise(resolve => {
    const box = document.createElement("div");
    box.className = "login";
    box.innerHTML = `<form class="card" id="loginform" novalidate>
      ${MARKE_HTML}
      ${umschalterHTML("loginlang", "seg langsw")}
      <h1>${tr("Anmelden")}</h1>
      <label>${tr("E-Mail")}<input name="email" type="email" autocomplete="username" required autofocus></label>
      <label>${tr("Passwort")}<input name="passwort" type="password" autocomplete="current-password" required></label>
      <label id="codefeld" hidden>${tr("Code aus der Authenticator-App")}<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7"></label>
      <p class="err" id="loginerr" role="alert"></p>
      <button class="btn pri" type="submit">${tr("Anmelden")}</button>
    </form>`;
    document.body.appendChild(box);
    const form = box.querySelector("form")!, err = box.querySelector("#loginerr")!;
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(form);
      err.textContent = "";
      try {
        const code = String(fd.get("code") ?? "").trim();
        await api("POST", "/api/auth/login", { email: fd.get("email"), passwort: fd.get("passwort"), ...(code ? { code } : {}) });
        box.remove();
        resolve();
      } catch (x) {
        if (x instanceof ApiFehler && x.daten?.zweiFaktor) {
          const feld = box.querySelector<HTMLElement>("#codefeld")!;
          const neu = feld.hidden;
          feld.hidden = false;
          feld.querySelector("input")!.focus();
          if (neu) return;
        }
        err.innerHTML = esc(x instanceof ApiFehler && x.status === 429 ? tr("Zu viele Versuche. Bitte eine Minute warten.") : x instanceof Error ? x.message : tr("Anmeldung fehlgeschlagen"));
      }
    });
  });
}
