/** Anmeldemaske. Löst auf, sobald die Anmeldung erfolgreich war. */
import { api, ApiFehler } from "./api";
import { esc } from "./ui";

export function anmelden(): Promise<void> {
  return new Promise(resolve => {
    const box = document.createElement("div");
    box.className = "login";
    box.innerHTML = `<form class="card" id="loginform" novalidate>
      <div class="brand"><div class="logo"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5l8 14 8-14"/><circle cx="12" cy="19" r="1.2" fill="#fff"/></svg></div><div><b>VOSS AI</b><small>Procurement</small></div></div>
      <h1>Anmelden</h1>
      <label>E-Mail<input name="email" type="email" autocomplete="username" required autofocus></label>
      <label>Passwort<input name="passwort" type="password" autocomplete="current-password" required></label>
      <p class="err" id="loginerr" role="alert"></p>
      <button class="btn pri" type="submit">Anmelden</button>
    </form>`;
    document.body.appendChild(box);
    const form = box.querySelector("form")!, err = box.querySelector("#loginerr")!;
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(form);
      err.textContent = "";
      try {
        await api("POST", "/api/auth/login", { email: fd.get("email"), passwort: fd.get("passwort") });
        box.remove();
        resolve();
      } catch (x) {
        err.innerHTML = esc(x instanceof ApiFehler && x.status === 429 ? "Zu viele Versuche. Bitte eine Minute warten." : x instanceof Error ? x.message : "Anmeldung fehlgeschlagen");
      }
    });
  });
}
