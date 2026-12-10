/** Kontosicherheit: Zwei-Faktor-Anmeldung einrichten, Pflichtschritte nach Passwort-Reset oder bei 2FA-Pflicht. */
import QRCode from "qrcode";
import { api, type Ich } from "./api";
import { esc, meldung } from "./ui";
import { tr } from "./i18n";

/** Inhalt und Logik für die Einrichtung der Zwei-Faktor-Anmeldung in einem Container */
export function zweiFaktorBereich(el: HTMLElement, ich: Ich, fertig: () => void) {
  if (ich.zweiFaktor) {
    el.innerHTML = `<p class="sub"><span class="tag okk">${tr("aktiv")}</span> ${tr("Bei der Anmeldung wird ein Code aus der Authenticator-App verlangt.")}</p>
      ${ich.zweiFaktorPflicht ? `<p class="sub">${tr("In {m} ist sie Pflicht.", { m: esc(ich.mandant.name) })}</p>` : `<form id="tfaaus" class="form inline"><input type="password" name="passwort" placeholder="${tr("Passwort zur Bestätigung")}" autocomplete="current-password" required><button class="btn sm">${tr("Ausschalten")}</button></form>`}`;
    el.querySelector<HTMLFormElement>("#tfaaus")?.addEventListener("submit", async e => {
      e.preventDefault();
      try { await api("POST", "/api/auth/2fa/deaktivieren", Object.fromEntries(new FormData(e.target as HTMLFormElement))); meldung(tr("Zwei-Faktor-Anmeldung ausgeschaltet")); ich.zweiFaktor = false; fertig(); }
      catch (x) { meldung((x as Error).message, "fehler"); }
    });
    return;
  }
  el.innerHTML = `<p class="sub">${tr("Schützt das Konto zusätzlich mit einem Code aus einer Authenticator-App (z. B. Microsoft Authenticator, Google Authenticator, 1Password).")}</p>
    <button class="btn sm pri" id="tfastart">${tr("Einrichten")}</button><div id="tfaschritt"></div>`;
  el.querySelector("#tfastart")!.addEventListener("click", async () => {
    try {
      const r = await api<{ geheimnis: string; uri: string }>("POST", "/api/auth/2fa/einrichten");
      const svg = await QRCode.toString(r.uri, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
      el.querySelector("#tfastart")!.remove();
      el.querySelector("#tfaschritt")!.innerHTML = `<div class="tfa"><div class="qr">${svg}</div><div>
        <p class="sub">${tr("1. QR-Code mit der App scannen. Ohne Kamera den Schlüssel eintippen:")}<br><code id="tfageheim">${esc(r.geheimnis.replace(/(.{4})/g, "$1 ").trim())}</code></p>
        <form id="tfaform" class="form inline"><input name="code" inputmode="numeric" autocomplete="one-time-code" placeholder="${tr("2. Angezeigter Code")}" maxlength="7" required><button class="btn sm pri">${tr("Aktivieren")}</button></form></div></div>`;
      el.querySelector<HTMLFormElement>("#tfaform")!.addEventListener("submit", async e => {
        e.preventDefault();
        try { await api("POST", "/api/auth/2fa/aktivieren", Object.fromEntries(new FormData(e.target as HTMLFormElement))); meldung(tr("Zwei-Faktor-Anmeldung aktiv")); ich.zweiFaktor = true; fertig(); }
        catch (x) { meldung((x as Error).message, "fehler"); }
      });
    } catch (x) { meldung((x as Error).message, "fehler"); }
  });
}

/** Pflichtschritte vor dem Cockpit. Liefert true, wenn nichts zu tun ist. */
export function pflichtSchritte(ich: Ich): boolean {
  if (!ich.passwortWechsel && !(ich.zweiFaktorPflicht && !ich.zweiFaktor)) return true;
  const view = document.querySelector<HTMLElement>("#view")!;
  const abmelden = `<p class="sub"><a href="#" id="pflab">${tr("Abmelden")}</a></p>`;
  if (ich.passwortWechsel) {
    view.innerHTML = `<div class="card" style="max-width:560px"><h3>${tr("Eigenes Passwort setzen")}</h3><p class="sub">${tr("Ihr Passwort wurde von der Administration zurückgesetzt. Bitte jetzt ein eigenes wählen (mindestens 10 Zeichen).")}</p>
      <form id="pwpflicht" class="form"><label>${tr("Startpasswort")}<input type="password" name="alt" autocomplete="current-password" required></label>
      <label>${tr("Neues Passwort")}<input type="password" name="neu" minlength="10" autocomplete="new-password" required></label><button class="btn pri sm">${tr("Speichern")}</button></form>${abmelden}</div>`;
    view.querySelector<HTMLFormElement>("#pwpflicht")!.addEventListener("submit", async e => {
      e.preventDefault();
      try { await api("POST", "/api/auth/passwort", Object.fromEntries(new FormData(e.target as HTMLFormElement))); location.reload(); }
      catch (x) { meldung((x as Error).message, "fehler"); }
    });
  } else {
    view.innerHTML = `<div class="card" style="max-width:640px"><h3>${tr("Zwei-Faktor-Anmeldung einrichten")}</h3><p class="sub">${tr("In {m} ist die Zwei-Faktor-Anmeldung Pflicht.", { m: esc(ich.mandant.name) })}</p><div id="tfapflicht"></div>${abmelden}</div>`;
    zweiFaktorBereich(view.querySelector("#tfapflicht")!, ich, () => location.reload());
  }
  view.querySelector("#pflab")!.addEventListener("click", async e => { e.preventDefault(); await api("POST", "/api/auth/logout").catch(() => undefined); location.reload(); });
  return false;
}
