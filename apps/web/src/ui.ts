/** Kleine Oberflächenbausteine ausserhalb der Cockpit-Ansichten: Meldungen, Rückfragen, Escaping. */
import { tr } from "./i18n";

export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function meldung(text: string, art: "ok" | "fehler" = "ok") {
  let stapel = document.querySelector<HTMLElement>(".toasts");
  if (!stapel) { stapel = document.createElement("div"); stapel.className = "toasts"; document.body.appendChild(stapel); }
  const el = document.createElement("div");
  el.className = `toast ${art}`;
  el.setAttribute("role", art === "fehler" ? "alert" : "status");
  el.textContent = text;
  stapel.appendChild(el);
  setTimeout(() => el.classList.add("weg"), 4200);
  setTimeout(() => el.remove(), 4800);
}

/** Fragt nach einem Text (z. B. Begründung). Liefert null bei Abbruch. */
export function frage(titel: string, hinweis: string, pflicht = true): Promise<string | null> {
  return new Promise(resolve => {
    const box = document.createElement("div");
    box.className = "modal";
    box.innerHTML = `<form class="card" role="dialog" aria-modal="true" aria-labelledby="mtitel"><h3 id="mtitel">${esc(titel)}</h3><p class="sub">${esc(hinweis)}</p>
      <textarea name="t" rows="4" maxlength="2000" ${pflicht ? "required" : ""}></textarea>
      <div class="row-end"><button type="button" class="btn" data-x>${tr("Abbrechen")}</button><button class="btn pri">${tr("Bestätigen")}</button></div></form>`;
    document.body.appendChild(box);
    const form = box.querySelector("form")!, ta = box.querySelector("textarea")!;
    const zu = (v: string | null) => { box.remove(); resolve(v); };
    form.addEventListener("submit", e => { e.preventDefault(); zu(ta.value.trim()); });
    box.querySelector("[data-x]")!.addEventListener("click", () => zu(null));
    box.addEventListener("keydown", e => { if (e.key === "Escape") zu(null); });
    ta.focus();
  });
}

/** Ja/Nein-Rückfrage vor folgenreichen Aktionen */
export function bestaetige(titel: string, text: string, knopf: string): Promise<boolean> {
  return new Promise(resolve => {
    const box = document.createElement("div");
    box.className = "modal";
    box.innerHTML = `<form class="card" role="alertdialog" aria-modal="true" aria-labelledby="mtitel"><h3 id="mtitel">${esc(titel)}</h3><p class="sub">${esc(text)}</p>
      <div class="row-end"><button type="button" class="btn" data-x>${tr("Abbrechen")}</button><button class="btn pri">${esc(knopf)}</button></div></form>`;
    document.body.appendChild(box);
    const zu = (v: boolean) => { box.remove(); resolve(v); };
    box.querySelector("form")!.addEventListener("submit", e => { e.preventDefault(); zu(true); });
    box.querySelector("[data-x]")!.addEventListener("click", () => zu(false));
    box.addEventListener("keydown", e => { if (e.key === "Escape") zu(false); });
    box.querySelector<HTMLButtonElement>("[data-x]")!.focus();
  });
}
