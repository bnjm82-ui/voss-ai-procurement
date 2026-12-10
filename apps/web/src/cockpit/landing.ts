/**
 * Landingpage: erklärt das Produkt in 30 Sekunden (automatische Produkt-Tour statt Video),
 * spricht die Zielgruppen der Bauwelt einzeln an und zeigt die Vertrauenssignale.
 * Keine Kundenlogos oder Referenzen: das Referenzprojekt ist fiktiv und so gekennzeichnet.
 */
import { ch, ico } from "./icons";
import { MARKE_HTML } from "../marke";
import { VD, VE, esc, fmt, lage } from "./kennzahlen";
import { tr, umschalterHTML } from "../i18n";

const w = window as any;
const ZIEL_DE = [
  ["investor", "bank", "Investoren & Banken", "Investoren, Banken, Pensionskassen", ["Prognose gegen Budget, jederzeit belegt", "Mittelabfluss je Woche für die Finanzierung", "Risiken mit Begründung und Quelle"]],
  ["investor", "com", "Versicherer & Institute", "Versicherer, Institute, Gesellschaften", ["Prüfprotokoll, das sich nicht ändern lässt", "Klare Freigabestufen und Verantwortungen", "Nachweis jeder Abweichung von der KI-Empfehlung"]],
  ["bauherr", "building", "Bauherren & Entwickler", "Bauherrschaften, Projektentwickler", ["Entscheidungsreife Vergaben statt Ordnerstapel", "Einsparungen und Mehrkosten je Paket", "Freigabe mit einem Klick, protokolliert"]],
  ["planer", "plan", "Architektur & Planung", "Architektur, Fachplanung, Bauleitung", ["Mengen direkt aus dem Gebäudemodell (IFC)", "Leistungsverzeichnisse nach BKP und NPK", "Bestellfristen aus dem Bauprogramm"]],
  ["gu", "helmet", "GU / TU & Bauunternehmen", "General- und Totalunternehmen, Bauunternehmen", ["Durchlaufzeit je Vergabe stark verkürzt", "Preisspiegel mit Auffälligkeiten und Nachverhandlung", "Vergabeerfolg und Marge je Paket"]],
  ["einkauf", "cart", "Einkauf & Projektsteuerung", "Einkauf, Projektsteuerung", ["Routinevergaben autonom mit Protokoll", "Bieterlisten und Angebote einlesen", "Fristen überwacht, nichts geht vergessen"]]
] as const;
const ZIEL = ZIEL_DE.map(z => [z[0], z[1], tr(z[2]), tr(z[3]), z[4].map(x => tr(x))] as const);

function tour() {
  const VB = w.VB, ve = VE(), P = VD().P, p = P.find((x: any) => x.k === "281") ?? P[0];
  const m = ve.vergleich(p.k), R = ve.bewertung(m), win = m.bid[R[0].i], lv = ve.level(p), pf = ve.portfolio();
  VB.st.floor = 1;
  const AG = [["bim", tr("BIM-Agent"), tr("Menge aus dem Modell: {q}", { q: p.q })], ["lv", tr("LV-Agent"), tr("{n} Positionen erzeugt", { n: m.pos.length })], ["src", tr("Sourcing-Agent"), tr("{n} Bieter angefragt", { n: m.bid.length })], ["ana", tr("Analyse-Agent"), tr("Bestbieter: {w}", { w: win.name })], ["neg", tr("Verhandlungs-Agent"), tr("Skonto und Termin geklärt")], ["com", tr("Compliance-Agent"), tr("Stufe {s}: {wer}", { s: ve.STUFE[lv.l], wer: ve.STUFE_WER[lv.l] })]] as [string, string, string][];
  return `<div class="tour" id="tour">
    <div class="bar"><i></i><i></i><i></i><span>${tr("Produkt-Tour")} · ${tr("BKP {k}", { k: p.k })} ${esc(p.n)} · ${tr("fiktives Referenzprojekt")}</span></div>
    <div class="steps">${[["Modell", "Bedarf aus dem IFC-Modell"], ["Agenten", "Ausschreiben und prüfen"], ["Freigabe", "Mensch entscheidet"], ["Wirkung", "Gemessen, nicht behauptet"]].map((s, i) => `<button data-t="${i}"><b>${i + 1} · ${tr(s[0]!)}</b><small>${tr(s[1]!)}</small><span class="pg"></span></button>`).join("")}</div>
    <div class="stage">
      <div class="scene" data-s="0"><div class="cols"><div class="sheet" id="tsheet"><svg viewBox="${VB.planVB()}">${VB.planSVG(1)}</svg></div>
        <div class="mini"><span class="tag acc">${tr("BIM-Agent")}</span><h3 style="margin:12px 0 6px;font-size:20px">${tr("Mengen zählt das Modell, nicht ein Mensch mit Massstab.")}</h3><p class="muted" style="margin:0 0 14px">${tr("Jede Farbe ist ein Beschaffungspaket nach BKP. Die Mengen gehen direkt ins Leistungsverzeichnis.")}</p><div class="info" id="tinfo">${infoHTML(p)}</div></div></div></div>
      <div class="scene" data-s="1"><div class="cols"><div class="mini">${AG.map((a, i) => `<div class="ag" style="--i:${i}"><span class="av">${ico(a[0])}</span><div><b>${a[1]}</b><br><small class="muted">${esc(a[2])}</small></div><span class="pgb"><i></i></span><span class="ok">${tr("fertig")}</span></div>`).join("")}</div>
        <div class="mini"><span class="tag acc">${tr("Sechs Agenten")}</span><h3 style="margin:12px 0 6px;font-size:20px">${tr("Die Routinearbeit ist in Minuten erledigt.")}</h3><p class="muted" style="margin:0">${tr("Leistungsverzeichnis, Bieterwahl, Preisspiegel, Plausibilitätsprüfung und Regelprüfung. Jeder Schritt wird protokolliert.")}</p>
        <div class="kv" style="margin-top:18px"><span>${tr("Angebote")}</span><b>${m.bid.length}</b><span>${tr("LV-Positionen")}</span><b>${m.pos.length}</b><span>${tr("Auffälligkeiten markiert")}</span><b>${m.bid.reduce((a: number, b: any) => a + b.flags.length, 0)}</b></div></div></div></div>
      <div class="scene" data-s="2"><div class="cols"><div class="mini"><span class="tag okk">${tr("Empfehlung des Agenten")}</span><div style="font-size:26px;font-weight:650;letter-spacing:-.02em;margin:10px 0 2px">${esc(win.name)}</div><div class="muted">${fmt.chf(win.total)} · ${tr("{s} von 5 Punkten · Rang 1 von {n}", { s: fmt.n(R[0].s, 2), n: m.bid.length })}</div>
          <div class="quellen" style="margin-top:16px"><b>${tr("Quellen")}</b><ol><li>${tr("Preisspiegel aus {n} Angeboten", { n: m.bid.length })}</li><li>${tr("Bewertung Preis 60 · Termin 20 · Qualität 15 · Nachhaltigkeit 5")}</li><li>${tr("Mengen")}: ${esc(p.src)}</li><li>${tr("Regelwerk")}: ${tr("Stufe {s}", { s: ve.STUFE[lv.l] })}</li></ol></div>
          <div style="display:flex;gap:10px"><span class="btn ok">${ico("check")} ${tr("Freigeben")}</span><span class="btn">${tr("Nachverhandeln")}</span></div></div>
        <div class="mini"><span class="tag">${tr("Stufe {s}", { s: ve.STUFE[lv.l] })}</span><h3 style="margin:12px 0 6px;font-size:20px">${tr("{wer} entscheidet. Mit einem Klick, belegt.", { wer: ve.STUFE_WER[lv.l] })}</h3><p class="muted" style="margin:0">${tr("Kleine Routinekäufe vergibt der Agent selbst, alles Wesentliche geben Menschen frei. Weicht die Freigabe von der Empfehlung ab, steht das im Prüfprotokoll.")}</p></div></div></div>
      <div class="scene" data-s="3"><div class="cols"><div class="mini"><span class="tag acc">${tr("Durchlaufzeit je Vergabe")}</span><div style="display:flex;gap:28px;align-items:flex-end;margin-top:18px"><div><div class="big" style="color:var(--acc)">${fmt.n(pf.da, 1)}</div><small class="muted">${tr("Tage mit Agenten")}</small></div><div><div class="big" style="color:var(--ink3)">${fmt.n(pf.dm, 1)}</div><small class="muted">${tr("Tage manuell (Annahme)")}</small></div></div>
          <div class="kv" style="margin-top:22px"><span>${tr("Autonom vergeben")}</span><b>${tr("{a} von {b}", { a: pf.st[0].n, b: pf.n })}</b><span>${tr("Durch Menschen freigegeben")}</span><b>${pf.n - pf.st[0].n}</b><span>${tr("Prüfprotokoll")}</span><b>100 %</b></div></div>
        <div class="mini"><span class="tag">${tr("Lerneffekt")}</span><h3 style="margin:12px 0 6px;font-size:20px">${tr("Jede Vergabe macht die nächste besser.")}</h3><p class="muted" style="margin:0">${tr("Lieferantenbewertung, Kennwerte und Regeln werden fortgeschrieben. Fristen werden überwacht.")}</p></div></div></div>
    </div></div>`;
}

const infoHTML = (p: any) => `<span>${tr("Paket")}</span><b>${tr("BKP {k}", { k: p.k })} ${esc(p.n)}</b><span>${tr("Menge")}</span><b>${esc(p.q)}</b><span>${tr("Quelle")}</span><b>${esc(p.src)}</b><span>${tr("Budget")}</span><b>${fmt.chf(p.b)}</b>`;

export function landingHTML() {
  const x = lage(), pf = x.pf;
  return `<div class="lp">
  <nav id="lpnav"><div class="wrap">${MARKE_HTML}
    <span class="sp"></span><a class="l" href="#lp-tour">${tr("Produkt")}</a><a class="l" href="#lp-fuer">${tr("Für wen")}</a><a class="l" href="#lp-vertrauen">${tr("Vertrauen")}</a>
    ${umschalterHTML("lplang", "seg langsw")}<button class="btn sm" id="lptheme" title="${tr("Hell/Dunkel")}">${ico("eye")}</button><a class="btn pri" href="#/home">${tr("Cockpit öffnen")} ${ico("arrow")}</a></div></nav>
  <header class="hero2"><div class="wrap">
    <span class="eyebrow"><i></i>${tr("KI-Beschaffung für die Schweizer Bauwelt · BKP · SIA 118")}</span>
    <h1>${tr("Bauprojekte beschaffen.<br><em>Von KI vorbereitet,</em> von Menschen entschieden.")}</h1>
    <p class="lead">${tr("Voss AI liest Mengen aus dem Gebäudemodell, schreibt Leistungsverzeichnisse, vergleicht Angebote und empfiehlt mit Begründung und Quelle. Freigegeben wird nach Ihren Regeln, jeder Schritt steht im Prüfprotokoll.")}</p>
    <div class="cta"><a class="btn pri lg" href="#/home">${tr("Cockpit ansehen")} ${ico("arrow")}</a><a class="btn lg" href="#/home?demo=1">${ico("play")} ${tr("Live-Demo starten")}</a></div>
    <p class="fine">${tr("Interaktive Demo mit einem fiktiven Referenzprojekt. Keine Anmeldung nötig.")}</p>
    <div id="lp-tour">${tour()}</div></div></header>

  <section id="lp-fuer"><div class="wrap">
    <h2 class="reveal">${tr("Eine Plattform, die jede Rolle am Bau versteht.")}</h2>
    <p class="h2sub reveal">${tr("Jede Rolle sieht zuerst, was für sie zählt. Dahinter liegen dieselben Daten, dieselben Regeln und dasselbe Protokoll.")}</p>
    <div class="aud">${ZIEL.map(z => `<a class="c reveal" href="#/home?rolle=${z[0]}" style="text-decoration:none;color:inherit"><div class="ico">${ico(z[1])}</div><h3>${z[2]}</h3><div class="who">${z[3]}</div><ul>${z[4].map(t => `<li>${t}</li>`).join("")}</ul><div class="go">${tr("Ansicht öffnen")} →</div></a>`).join("")}</div></div></section>

  <section class="alt"><div class="wrap">
    <h2 class="reveal">${tr("So funktioniert es.")}</h2><p class="h2sub reveal">${tr("Vom Modell bis zur Wirkung in vier Schritten, für jedes BKP-Paket.")}</p>
    <div class="how reveal"><div><b>${tr("Bedarf aus dem Modell")}</b><p>${tr("Der BIM-Agent leitet Mengen aus dem IFC-Modell ab. Keine Abmessungen von Hand.")}</p></div><div><b>${tr("Agenten bereiten vor")}</b><p>${tr("Leistungsverzeichnis, Bieterwahl, Preisspiegel, Plausibilitäts- und Regelprüfung.")}</p></div><div><b>${tr("Mensch entscheidet")}</b><p>${tr("Empfehlung mit Begründung und Quellen. Freigabe nach Stufe A, B oder C.")}</p></div><div><b>${tr("Wirkung wird gemessen")}</b><p>${tr("Durchlaufzeit, Preis zum Budget, Autonomiegrad und ein lückenloses Protokoll.")}</p></div></div>
    <div class="band reveal" style="margin-top:44px">
      <div><div class="v">${pf.n}</div><small>${tr("BKP-Pakete im Referenzprojekt")}</small></div>
      <div><div class="v">${fmt.n(pf.da, 1)} <span style="font-size:18px;color:var(--ink3)">${tr("statt {n}", { n: fmt.n(pf.dm, 1) })}</span></div><small>${tr("Arbeitstage je Vergabe")}</small></div>
      <div><div class="v">${VD().BIETER.length}</div><small>${tr("Bieter, je Paket automatisch gewählt")}</small></div>
      <div><div class="v">${fmt.pct(x.abw)}</div><small>${tr("Prognose zum Budget")}</small></div></div>
    <p class="band-note reveal">${tr("Fiktives Referenzprojekt (Umnutzung Bürogebäude, {n} Apartments). Durchlaufzeiten sind Annahmen und im Cockpit offengelegt.", { n: VD().projekt.whg ?? 28 })}</p></div></section>

  <section id="lp-vertrauen"><div class="wrap">
    <h2 class="reveal">${tr("Gebaut für Vertrauen.")}</h2><p class="h2sub reveal">${tr("Banken, Versicherer und Bauherren müssen jede Entscheidung belegen können. Darauf ist Voss AI ausgelegt.")}</p>
    <div class="tr">
      <div class="reveal"><b>${ch()} ${tr("Datenhaltung in der Schweiz")}</b><p>${tr("Betrieb in einem Schweizer Rechenzentrum vorgesehen. Alternativ läuft das Cockpit lokal als Desktop-App im eigenen Netz.")}</p></div>
      <div class="reveal"><b>${ico("law")} ${tr("Ausgelegt auf das revDSG")}</b><p>${tr("Mandantentrennung, Datenexport je Mandant, Löschkonzept und dokumentierte Auftragsbearbeitung.")}</p></div>
      <div class="reveal"><b>${ico("audit")} ${tr("Unveränderbares Prüfprotokoll")}</b><p>${tr("Jede Freigabe, Regeländerung und Anmeldung, per SHA-256 verkettet. Die Datenbank verbietet Änderungen.")}</p></div>
      <div class="reveal"><b>${ico("person")} ${tr("Der Mensch entscheidet")}</b><p>${tr("Freigabestufen nach Wertgrenze und Regeln. Weicht eine Freigabe von der KI-Empfehlung ab, wird das festgehalten.")}</p></div>
      <div class="reveal"><b>${ico("layers")} ${tr("Schweizer Normen")}</b><p>${tr("Baukostenplan BKP SN 506 500, SIA 118 und NPK-Struktur der Leistungsverzeichnisse.")}</p></div>
      <div class="reveal"><b>${ico("lock")} ${tr("Sicherheit")}</b><p>${tr("Zwei-Faktor-Anmeldung, Rollen und Rechte, Anmeldebremse und verschlüsselte Verbindung.")}</p></div>
    </div></div></section>

  <section style="padding-top:0"><div class="wrap"><div class="final reveal">
    <h2>${tr("Sehen Sie es an Ihrem eigenen Projekt.")}</h2>
    <p>${tr("BKP-Pakete als CSV importieren, Bieterliste einlesen, erste Vergabe vorbereiten. Das Cockpit rechnet sofort mit Ihren Daten.")}</p>
    <div class="cta"><a class="btn pri lg" href="#/home">${tr("Cockpit öffnen")} ${ico("arrow")}</a><a class="btn lg" href="#/home?demo=1">${ico("play")} ${tr("Live-Demo")}</a></div></div></div></section>

  <footer><div class="wrap"><span>© 2026 Voss AI Procurement</span><span>${tr("Alle Projekt-, Bieter- und Plandaten in dieser Demo sind fiktiv.")}</span></div></footer>
  </div>`;
}

/** Zeigt die Landingpage anstelle des Cockpits. Liefert eine Aufräumfunktion. */
export function zeigeLanding() {
  let el = document.getElementById("landing");
  if (!el) { el = document.createElement("div"); el.id = "landing"; document.body.appendChild(el); }
  el.innerHTML = landingHTML();
  document.body.classList.add("landing");
  el.scrollTop = 0;
  const shot = document.body.classList.contains("shot");
  // Navigation innerhalb der Seite (Anker), ohne das Hash-Routing zu stören
  const klick = (e: Event) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>("a[href^='#lp-']");
    if (a) { e.preventDefault(); el!.querySelector(a.getAttribute("href")!)?.scrollIntoView({ behavior: "smooth", block: "start" }); }
    if ((e.target as Element).closest("#lptheme")) { const r = document.documentElement; r.dataset.theme = r.dataset.theme === "dark" ? "light" : "dark"; w.VSTORE.set("theme", r.dataset.theme); }
    const tb = (e.target as Element).closest<HTMLElement>(".tour .steps button"); if (tb) zeige(+tb.dataset.t!, true);
  };
  el.addEventListener("click", klick);
  const nav = el.querySelector("#lpnav")!;
  const scroll = () => nav.classList.toggle("sc", el!.scrollTop > 8);
  el.addEventListener("scroll", scroll);
  // Einblenden beim Scrollen
  const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } }), { root: el, threshold: 0.12 });
  el.querySelectorAll(".reveal").forEach(r => (shot ? r.classList.add("in") : io.observe(r)));
  // Produkt-Tour: läuft automatisch durch, im Modell leuchten die Pakete nacheinander auf
  const DUR = 6000, VB = w.VB, HL = ["281", "221", "271", "258", "282"];
  let s = -1, timer: ReturnType<typeof setTimeout> | undefined, hlTimer: ReturnType<typeof setInterval> | undefined, hi = 0;
  const btns = [...el.querySelectorAll<HTMLElement>(".tour .steps button")], scenes = [...el.querySelectorAll<HTMLElement>(".tour .scene")];
  function zeige(i: number, manuell = false) {
    s = i; clearTimeout(timer);
    btns.forEach((b, j) => { b.classList.toggle("on", j === i); b.classList.toggle("done", j < i); b.style.setProperty("--dur", DUR + "ms"); const pg = b.querySelector<HTMLElement>(".pg")!; pg.style.animation = "none"; void pg.offsetWidth; pg.style.animation = ""; });
    scenes.forEach((sc, j) => { sc.classList.toggle("on", j === i); if (j === i) sc.querySelectorAll<HTMLElement>(".ag .pgb i, .ag .ok").forEach(z => { z.style.animation = "none"; void z.offsetWidth; z.style.animation = ""; }); });
    if (!shot) timer = setTimeout(() => zeige((s + 1) % 4), manuell ? DUR * 1.5 : DUR);
  }
  const sheet = el.querySelector<HTMLElement>("#tsheet svg"), info = el.querySelector<HTMLElement>("#tinfo");
  const leuchte = () => {
    if (!sheet || s !== 0) return;
    const k = HL[hi++ % HL.length], p = VD().P.find((q: any) => q.k === k); if (!p) return;
    VB.st.hl = k; VB.st.floor = 1; sheet.innerHTML = VB.planSVG(1); VB.st.hl = null;
    if (info) info.innerHTML = infoHTML(p);
  };
  zeige(0);
  if (!shot) { leuchte(); hlTimer = setInterval(leuchte, 1300); }
  return () => { clearTimeout(timer); clearInterval(hlTimer); io.disconnect(); el!.removeEventListener("click", klick); el!.removeEventListener("scroll", scroll); document.body.classList.remove("landing"); el!.innerHTML = ""; };
}
