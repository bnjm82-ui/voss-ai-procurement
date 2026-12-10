/**
 * Produkt-Tour: hebt nacheinander die wichtigsten Bedienelemente hervor und erklärt sie in einem Satz.
 * Läuft im Browser, als Handy-App und in der Desktop-App. Tasten: Pfeile, Enter, Esc.
 * Elemente, die auf dem aktuellen Gerät nicht sichtbar sind, werden übersprungen.
 */
import { tr } from "../i18n";
import { esc } from "../ui";

interface Schritt { sel: string; titel: string; text: string; nurServer?: boolean; }

const SCHRITTE: Schritt[] = [
  { sel: '#nav a[href="#/home"]', titel: "Übersicht", text: "Die Lage Ihres Projekts auf einen Blick, zugeschnitten auf Ihre Rolle: Kosten, Risiken, offene Freigaben und Fristen." },
  { sel: '#nav a[href="#/flow"]', titel: "Live-Ablauf", text: "Ein BKP-Paket von der Anfrage über die Agenten bis zu Ihrer Freigabe. Hier entscheiden Menschen, nicht die KI." },
  { sel: '#nav a[href="#/port"]', titel: "Beschaffung", text: "Alle Pakete mit Budget, Angebot, Freigabestufe A, B oder C und Status." },
  { sel: '#nav a[href="#/bim"]', titel: "Gebäudemodell", text: "Grundrisse, Schnitt und 3D. Ein Klick auf ein Bauteil öffnet das zugehörige Paket." },
  { sel: '#nav a[href="#/kpi"]', titel: "KPI & Governance", text: "Kennzahlen und das Regelwerk: ab welchem Betrag welche Stufe gilt." },
  { sel: '#nav a[href="#/data"]', titel: "Daten & Import", text: "Bieterlisten und Leistungsverzeichnisse als CSV einlesen." },
  { sel: ".askbtn", titel: "Frag das Projekt", text: "Fragen in Alltagssprache, z. B. „Welche Pakete sind über Budget?“. Jede Antwort nennt ihre Quellen. Kurzbefehl ⌘K oder /." },
  { sel: "#demo", titel: "Live-Demo", text: "Spielt den Ablauf automatisch vor, ideal für Präsentationen. Im Firmenbetrieb wird dabei nichts gespeichert." },
  { sel: ".userbox", titel: "Ihr Konto", text: "Ihr Name, Ihre Rolle, das Projekt wechseln und abmelden.", nurServer: true },
  { sel: '#nav a[href="#/admin"]', titel: "Verwaltung", text: "Konto und Zwei-Faktor, Benutzer, Projekte, KI-Protokoll und Prüfprotokoll, je nach Rolle.", nurServer: true },
  { sel: '#nav a[href="#/hilfe"]', titel: "Hilfe & Support", text: "Anleitungen mit Suche, Support-Anfrage, Statusseite und diese Tour. Viel Erfolg!" }
];

const sichtbar = (el: Element | null): el is HTMLElement => {
  if (!el) return false;
  const r = el.getBoundingClientRect(), s = getComputedStyle(el);
  return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
};

let aktiv: (() => void) | null = null;

export function starteTour() {
  aktiv?.();
  const server = Boolean((window as any).VICH);
  const L = SCHRITTE.filter(s => (!s.nurServer || server) && sichtbar(document.querySelector(s.sel)));
  if (!L.length) return;
  let i = 0;
  const vorher = document.activeElement as HTMLElement | null;
  const box = document.createElement("div");
  box.className = "vt-tour";
  box.innerHTML = `<div class="vt-spot"></div><div class="vt-karte" role="dialog" aria-modal="true" aria-labelledby="vt-titel" aria-describedby="vt-text"></div>`;
  document.body.appendChild(box);
  const spot = box.querySelector<HTMLElement>(".vt-spot")!, karte = box.querySelector<HTMLElement>(".vt-karte")!;

  const lage = () => {
    const el = document.querySelector(L[i]!.sel);
    if (!sichtbar(el)) { spot.style.display = "none"; karte.style.cssText = "left:50%;top:50%;transform:translate(-50%,-50%)"; return; }
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    const r = el.getBoundingClientRect(), p = 6;
    spot.style.cssText = `display:block;left:${r.left - p}px;top:${r.top - p}px;width:${r.width + 2 * p}px;height:${r.height + 2 * p}px`;
    const kw = Math.min(340, innerWidth - 24), kh = karte.offsetHeight || 180;
    let x: number, y: number;
    if (r.right + 16 + kw < innerWidth) { x = r.right + 16; y = r.top; }            // rechts daneben (Seitenleiste)
    else if (r.bottom + 16 + kh < innerHeight) { x = r.left; y = r.bottom + 16; }   // darunter (Kopfzeile)
    else { x = r.left; y = r.top - 16 - kh; }                                       // darüber (Leiste unten am Handy)
    x = Math.max(12, Math.min(x, innerWidth - kw - 12)); y = Math.max(12, Math.min(y, innerHeight - kh - 12));
    karte.style.cssText = `left:${x}px;top:${y}px;width:${kw}px`;
  };
  const zeige = () => {
    const s = L[i]!;
    karte.innerHTML = `<div class="vt-n">${tr("{a} von {b}", { a: i + 1, b: L.length })}</div><h3 id="vt-titel">${esc(tr(s.titel))}</h3><p id="vt-text">${esc(tr(s.text))}</p>
      <div class="row-end"><button class="btn sm" data-x>${tr("Beenden")}</button>${i ? `<button class="btn sm" data-z>${tr("Zurück")}</button>` : ""}<button class="btn sm pri" data-w>${i === L.length - 1 ? tr("Fertig") : tr("Weiter")}</button></div>`;
    lage();
    karte.querySelector<HTMLButtonElement>("[data-w]")!.focus();
  };
  const ende = () => {
    box.remove(); removeEventListener("resize", lage); removeEventListener("keydown", taste, true); aktiv = null;
    try { localStorage.setItem("voss.tour.gesehen", "1"); } catch { /* privater Modus */ }
    vorher?.focus?.();
  };
  const weiter = () => { if (i < L.length - 1) { i++; zeige(); } else ende(); };
  const zurueck = () => { if (i) { i--; zeige(); } };
  const taste = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); ende(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); weiter(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); zurueck(); }
    else if (e.key === "Tab") { // Fokus in der Karte halten
      const f = [...karte.querySelectorAll<HTMLElement>("button")], a = f.indexOf(document.activeElement as HTMLElement);
      e.preventDefault(); f[(a + (e.shiftKey ? f.length - 1 : 1)) % f.length]?.focus();
    }
  };
  karte.addEventListener("click", e => {
    const t = e.target as Element;
    if (t.closest("[data-x]")) ende(); else if (t.closest("[data-w]")) weiter(); else if (t.closest("[data-z]")) zurueck();
  });
  box.addEventListener("click", e => { if (e.target === box) ende(); });
  addEventListener("resize", lage);
  addEventListener("keydown", taste, true);
  aktiv = ende;
  zeige();
}

/** Einmaliger, unaufdringlicher Hinweis beim ersten Besuch im Cockpit (nicht in automatisierten Tests). */
export function tourHinweis() {
  try { if (localStorage.getItem("voss.tour.gesehen") || navigator.webdriver) return; } catch { return; }
  const zeige = () => {
    if (document.querySelector(".vt-hinweis") || !sichtbar(document.querySelector("#nav a")) || document.body.classList.contains("landing")) return false;
    const h = document.createElement("div");
    h.className = "vt-hinweis card";
    h.setAttribute("role", "status");
    h.innerHTML = `<b>${tr("Neu hier?")}</b><span>${tr("Eine kurze Tour zeigt die wichtigsten Bereiche.")}</span><div class="row-end"><button class="btn sm" data-spaeter>${tr("Später")}</button><button class="btn sm pri" data-los>${tr("Tour starten")}</button></div>`;
    document.body.appendChild(h);
    const zu = () => { h.remove(); try { localStorage.setItem("voss.tour.gesehen", "1"); } catch { /* egal */ } };
    h.querySelector("[data-spaeter]")!.addEventListener("click", zu);
    h.querySelector("[data-los]")!.addEventListener("click", () => { zu(); starteTour(); });
    return true;
  };
  if (!zeige()) {
    const nochmal = () => { if (zeige()) removeEventListener("hashchange", nochmal); };
    addEventListener("hashchange", nochmal);
  }
}
