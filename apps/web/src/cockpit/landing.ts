/**
 * Landingpage: erklärt das Produkt in 30 Sekunden (automatische Produkt-Tour statt Video),
 * spricht die Zielgruppen der Bauwelt einzeln an und zeigt die Vertrauenssignale.
 * Keine Kundenlogos oder Referenzen: das Referenzprojekt ist fiktiv und so gekennzeichnet.
 */
import { ch, ico } from "./icons";
import { VD, VE, esc, fmt, lage } from "./kennzahlen";

const w = window as any;
const ZIEL = [
  ["investor", "bank", "Investoren & Banken", "Investoren, Banken, Pensionskassen", ["Prognose gegen Budget, jederzeit belegt", "Mittelabfluss je Woche für die Finanzierung", "Risiken mit Begründung und Quelle"]],
  ["investor", "com", "Versicherer & Institute", "Versicherer, Institute, Gesellschaften", ["Prüfprotokoll, das sich nicht ändern lässt", "Klare Freigabestufen und Verantwortungen", "Nachweis jeder Abweichung von der KI-Empfehlung"]],
  ["bauherr", "building", "Bauherren & Entwickler", "Bauherrschaften, Projektentwickler", ["Entscheidungsreife Vergaben statt Ordnerstapel", "Einsparungen und Mehrkosten je Paket", "Freigabe mit einem Klick, protokolliert"]],
  ["planer", "plan", "Architektur & Planung", "Architektur, Fachplanung, Bauleitung", ["Mengen direkt aus dem Gebäudemodell (IFC)", "Leistungsverzeichnisse nach BKP und NPK", "Bestellfristen aus dem Bauprogramm"]],
  ["gu", "helmet", "GU / TU & Bauunternehmen", "General- und Totalunternehmen, Bauunternehmen", ["Durchlaufzeit je Vergabe stark verkürzt", "Preisspiegel mit Auffälligkeiten und Nachverhandlung", "Vergabeerfolg und Marge je Paket"]],
  ["einkauf", "cart", "Einkauf & Projektsteuerung", "Einkauf, Projektsteuerung", ["Routinevergaben autonom mit Protokoll", "Bieterlisten und Angebote einlesen", "Fristen überwacht, nichts geht vergessen"]]
] as const;

function tour() {
  const VB = w.VB, ve = VE(), P = VD().P, p = P.find((x: any) => x.k === "281") ?? P[0];
  const m = ve.vergleich(p.k), R = ve.bewertung(m), win = m.bid[R[0].i], lv = ve.level(p), pf = ve.portfolio();
  VB.st.floor = 1;
  const AG = [["bim", "BIM-Agent", `Menge aus dem Modell: ${p.q}`], ["lv", "LV-Agent", `${m.pos.length} Positionen erzeugt`], ["src", "Sourcing-Agent", `${m.bid.length} Bieter angefragt`], ["ana", "Analyse-Agent", `Bestbieter: ${win.name}`], ["neg", "Verhandlungs-Agent", "Skonto und Termin geklärt"], ["com", "Compliance-Agent", `Stufe ${ve.STUFE[lv.l]}: ${ve.STUFE_WER[lv.l]}`]] as [string, string, string][];
  return `<div class="tour" id="tour">
    <div class="bar"><i></i><i></i><i></i><span>Produkt-Tour · BKP ${p.k} ${esc(p.n)} · fiktives Referenzprojekt</span></div>
    <div class="steps">${[["Modell", "Bedarf aus dem IFC-Modell"], ["Agenten", "Ausschreiben und prüfen"], ["Freigabe", "Mensch entscheidet"], ["Wirkung", "Gemessen, nicht behauptet"]].map((s, i) => `<button data-t="${i}"><b>${i + 1} · ${s[0]}</b><small>${s[1]}</small><span class="pg"></span></button>`).join("")}</div>
    <div class="stage">
      <div class="scene" data-s="0"><div class="cols"><div class="sheet" id="tsheet"><svg viewBox="${VB.planVB()}">${VB.planSVG(1)}</svg></div>
        <div class="mini"><span class="tag acc">BIM-Agent</span><h3 style="margin:12px 0 6px;font-size:20px">Mengen zählt das Modell, nicht ein Mensch mit Massstab.</h3><p class="muted" style="margin:0 0 14px">Jede Farbe ist ein Beschaffungspaket nach BKP. Die Mengen gehen direkt ins Leistungsverzeichnis.</p><div class="info" id="tinfo"><span>Paket</span><b>BKP ${p.k} ${esc(p.n)}</b><span>Menge</span><b>${esc(p.q)}</b><span>Quelle</span><b>${esc(p.src)}</b><span>Budget</span><b>${fmt.chf(p.b)}</b></div></div></div></div>
      <div class="scene" data-s="1"><div class="cols"><div class="mini">${AG.map((a, i) => `<div class="ag" style="--i:${i}"><span class="av">${ico(a[0])}</span><div><b>${a[1]}</b><br><small class="muted">${esc(a[2])}</small></div><span class="pgb"><i></i></span><span class="ok">fertig</span></div>`).join("")}</div>
        <div class="mini"><span class="tag acc">Sechs Agenten</span><h3 style="margin:12px 0 6px;font-size:20px">Die Routinearbeit ist in Minuten erledigt.</h3><p class="muted" style="margin:0">Leistungsverzeichnis, Bieterwahl, Preisspiegel, Plausibilitätsprüfung und Regelprüfung. Jeder Schritt wird protokolliert.</p>
        <div class="kv" style="margin-top:18px"><span>Angebote</span><b>${m.bid.length}</b><span>LV-Positionen</span><b>${m.pos.length}</b><span>Auffälligkeiten markiert</span><b>${m.bid.reduce((a: number, b: any) => a + b.flags.length, 0)}</b></div></div></div></div>
      <div class="scene" data-s="2"><div class="cols"><div class="mini"><span class="tag okk">Empfehlung des Agenten</span><div style="font-size:26px;font-weight:650;letter-spacing:-.02em;margin:10px 0 2px">${esc(win.name)}</div><div class="muted">${fmt.chf(win.total)} · ${R[0].s.toFixed(2).replace(".", ",")} von 5 Punkten · Rang 1 von ${m.bid.length}</div>
          <div class="quellen" style="margin-top:16px"><b>Quellen</b><ol><li>Preisspiegel aus ${m.bid.length} Angeboten</li><li>Bewertung Preis 60 · Termin 20 · Qualität 15 · Nachhaltigkeit 5</li><li>Mengen: ${esc(p.src)}</li><li>Regelwerk: Stufe ${ve.STUFE[lv.l]}</li></ol></div>
          <div style="display:flex;gap:10px"><span class="btn ok">${ico("check")} Freigeben</span><span class="btn">Nachverhandeln</span></div></div>
        <div class="mini"><span class="tag">Stufe ${ve.STUFE[lv.l]}</span><h3 style="margin:12px 0 6px;font-size:20px">${ve.STUFE_WER[lv.l]} entscheidet. Mit einem Klick, belegt.</h3><p class="muted" style="margin:0">Kleine Routinekäufe vergibt der Agent selbst, alles Wesentliche geben Menschen frei. Weicht die Freigabe von der Empfehlung ab, steht das im Prüfprotokoll.</p></div></div></div>
      <div class="scene" data-s="3"><div class="cols"><div class="mini"><span class="tag acc">Durchlaufzeit je Vergabe</span><div style="display:flex;gap:28px;align-items:flex-end;margin-top:18px"><div><div class="big" style="color:var(--acc)">${fmt.n(pf.da, 1)}</div><small class="muted">Tage mit Agenten</small></div><div><div class="big" style="color:var(--ink3)">${fmt.n(pf.dm, 1)}</div><small class="muted">Tage manuell (Annahme)</small></div></div>
          <div class="kv" style="margin-top:22px"><span>Autonom vergeben</span><b>${pf.st[0].n} von ${pf.n}</b><span>Durch Menschen freigegeben</span><b>${pf.n - pf.st[0].n}</b><span>Prüfprotokoll</span><b>100 %</b></div></div>
        <div class="mini"><span class="tag">Lerneffekt</span><h3 style="margin:12px 0 6px;font-size:20px">Jede Vergabe macht die nächste besser.</h3><p class="muted" style="margin:0">Lieferantenbewertung, Kennwerte und Regeln werden fortgeschrieben. Fristen werden überwacht.</p></div></div></div>
    </div></div>`;
}

export function landingHTML() {
  const x = lage(), pf = x.pf;
  return `<div class="lp">
  <nav id="lpnav"><div class="wrap"><div class="brand"><div class="logo"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5l8 14 8-14"/><circle cx="12" cy="19" r="1.6"/></svg></div><div><b>VOSS AI</b><small>Procurement</small></div></div>
    <span class="sp"></span><a class="l" href="#lp-tour">Produkt</a><a class="l" href="#lp-fuer">Für wen</a><a class="l" href="#lp-vertrauen">Vertrauen</a>
    <button class="btn sm" id="lptheme" title="Hell/Dunkel">${ico("eye")}</button><a class="btn pri" href="#/home">Cockpit öffnen ${ico("arrow")}</a></div></nav>
  <header class="hero2"><div class="wrap">
    <span class="eyebrow"><i></i>KI-Beschaffung für die Schweizer Bauwelt · BKP · SIA 118</span>
    <h1>Bauprojekte beschaffen.<br><em>Von KI vorbereitet,</em> von Menschen entschieden.</h1>
    <p class="lead">Voss AI liest Mengen aus dem Gebäudemodell, schreibt Leistungsverzeichnisse, vergleicht Angebote und empfiehlt mit Begründung und Quelle. Freigegeben wird nach Ihren Regeln, jeder Schritt steht im Prüfprotokoll.</p>
    <div class="cta"><a class="btn pri lg" href="#/home">Cockpit ansehen ${ico("arrow")}</a><a class="btn lg" href="#/home?demo=1">${ico("play")} Live-Demo starten</a></div>
    <p class="fine">Interaktive Demo mit einem fiktiven Referenzprojekt. Keine Anmeldung nötig.</p>
    <div id="lp-tour">${tour()}</div></div></header>

  <section id="lp-fuer"><div class="wrap">
    <h2 class="reveal">Eine Plattform, die jede Rolle am Bau versteht.</h2>
    <p class="h2sub reveal">Jede Rolle sieht zuerst, was für sie zählt. Dahinter liegen dieselben Daten, dieselben Regeln und dasselbe Protokoll.</p>
    <div class="aud">${ZIEL.map(z => `<a class="c reveal" href="#/home?rolle=${z[0]}" style="text-decoration:none;color:inherit"><div class="ico">${ico(z[1])}</div><h3>${z[2]}</h3><div class="who">${z[3]}</div><ul>${z[4].map(t => `<li>${t}</li>`).join("")}</ul><div class="go">Ansicht öffnen →</div></a>`).join("")}</div></div></section>

  <section class="alt"><div class="wrap">
    <h2 class="reveal">So funktioniert es.</h2><p class="h2sub reveal">Vom Modell bis zur Wirkung in vier Schritten, für jedes BKP-Paket.</p>
    <div class="how reveal"><div><b>Bedarf aus dem Modell</b><p>Der BIM-Agent leitet Mengen aus dem IFC-Modell ab. Keine Abmessungen von Hand.</p></div><div><b>Agenten bereiten vor</b><p>Leistungsverzeichnis, Bieterwahl, Preisspiegel, Plausibilitäts- und Regelprüfung.</p></div><div><b>Mensch entscheidet</b><p>Empfehlung mit Begründung und Quellen. Freigabe nach Stufe A, B oder C.</p></div><div><b>Wirkung wird gemessen</b><p>Durchlaufzeit, Preis zum Budget, Autonomiegrad und ein lückenloses Protokoll.</p></div></div>
    <div class="band reveal" style="margin-top:44px">
      <div><div class="v">${pf.n}</div><small>BKP-Pakete im Referenzprojekt</small></div>
      <div><div class="v">${fmt.n(pf.da, 1)} <span style="font-size:18px;color:var(--ink3)">statt ${fmt.n(pf.dm, 1)}</span></div><small>Arbeitstage je Vergabe</small></div>
      <div><div class="v">${VD().BIETER.length}</div><small>Bieter, je Paket automatisch gewählt</small></div>
      <div><div class="v">${fmt.pct(x.abw)}</div><small>Prognose zum Budget</small></div></div>
    <p class="band-note reveal">Fiktives Referenzprojekt (Umnutzung Bürogebäude, ${VD().projekt.whg ?? 28} Apartments). Durchlaufzeiten sind Annahmen und im Cockpit offengelegt.</p></div></section>

  <section id="lp-vertrauen"><div class="wrap">
    <h2 class="reveal">Gebaut für Vertrauen.</h2><p class="h2sub reveal">Banken, Versicherer und Bauherren müssen jede Entscheidung belegen können. Darauf ist Voss AI ausgelegt.</p>
    <div class="tr">
      <div class="reveal"><b>${ch()} Datenhaltung in der Schweiz</b><p>Betrieb in einem Schweizer Rechenzentrum vorgesehen. Alternativ läuft das Cockpit lokal als Desktop-App im eigenen Netz.</p></div>
      <div class="reveal"><b>${ico("law")} Ausgelegt auf das revDSG</b><p>Mandantentrennung, Datenexport je Mandant, Löschkonzept und dokumentierte Auftragsbearbeitung.</p></div>
      <div class="reveal"><b>${ico("audit")} Unveränderbares Prüfprotokoll</b><p>Jede Freigabe, Regeländerung und Anmeldung, per SHA-256 verkettet. Die Datenbank verbietet Änderungen.</p></div>
      <div class="reveal"><b>${ico("person")} Der Mensch entscheidet</b><p>Freigabestufen nach Wertgrenze und Regeln. Weicht eine Freigabe von der KI-Empfehlung ab, wird das festgehalten.</p></div>
      <div class="reveal"><b>${ico("layers")} Schweizer Normen</b><p>Baukostenplan BKP SN 506 500, SIA 118 und NPK-Struktur der Leistungsverzeichnisse.</p></div>
      <div class="reveal"><b>${ico("lock")} Sicherheit</b><p>Zwei-Faktor-Anmeldung, Rollen und Rechte, Anmeldebremse und verschlüsselte Verbindung.</p></div>
    </div></div></section>

  <section style="padding-top:0"><div class="wrap"><div class="final reveal">
    <h2>Sehen Sie es an Ihrem eigenen Projekt.</h2>
    <p>BKP-Pakete als CSV importieren, Bieterliste einlesen, erste Vergabe vorbereiten. Das Cockpit rechnet sofort mit Ihren Daten.</p>
    <div class="cta"><a class="btn pri lg" href="#/home">Cockpit öffnen ${ico("arrow")}</a><a class="btn lg" href="#/home?demo=1">${ico("play")} Live-Demo</a></div></div></div></section>

  <footer><div class="wrap"><span>© 2026 Voss AI Procurement</span><span>Alle Projekt-, Bieter- und Plandaten in dieser Demo sind fiktiv.</span></div></footer>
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
    if (info) info.innerHTML = `<span>Paket</span><b>BKP ${p.k} ${esc(p.n)}</b><span>Menge</span><b>${esc(p.q)}</b><span>Quelle</span><b>${esc(p.src)}</b><span>Budget</span><b>${fmt.chf(p.b)}</b>`;
  };
  zeige(0);
  if (!shot) { leuchte(); hlTimer = setInterval(leuchte, 1300); }
  return () => { clearTimeout(timer); clearInterval(hlTimer); io.disconnect(); el!.removeEventListener("click", klick); el!.removeEventListener("scroll", scroll); document.body.classList.remove("landing"); el!.innerHTML = ""; };
}
