/* Voss AI Cockpit: Ansichten */
(function () {
  const VD = window.VD, VE = window.VE, VB = window.VB, t = k => window.I18N.t(k), tr = (s, p) => window.VT(s, p), trx = s => window.VTX(s), L = () => "de-CH", LD = () => window.VLOC(), DZ = () => window.VDEZ();
  const KW = kw => tr("KW {kw}", { kw }), STF = i => tr("Stufe {s}", { s: VE.STUFE[i] }), KR = k => tr(k), kom = v => String(v).replace(".", DZ());
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const P = () => VD.P;
  const VP = () => window.VPRUEF, PR = () => VE.pruefung();
  const pk = k => VD.P.find(p => p.k === k);
  const stTag = l => `<span class="tag ${VE.STUFE[l]}">${STF(l)}</span>`;
  const SC = ["var(--sA)", "var(--sB)", "var(--sC)"];
  const KC = { Routine: "var(--k1)", Hebel: "var(--k2)", Engpass: "var(--k3)", Strategisch: "var(--k4)" };
  const IC = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    flow: '<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M7.5 6h9M6.5 8.2l4.2 7.6M17.5 8.2l-4.2 7.6"/>',
    port: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    bieter: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M16 14.6c2.6.1 4.6 1.8 5.3 4.9"/>',
    bim: '<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M3 7l9 5 9-5M12 12v10"/>',
    kpi: '<path d="M3 20h18"/><rect x="5" y="11" width="3" height="7" rx="1"/><rect x="10.5" y="6" width="3" height="12" rx="1"/><rect x="16" y="13" width="3" height="5" rx="1"/>',
    admin: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.9-3.8 3.7-6 7-6s6.1 2.2 7 6"/><path d="M19 3l1.2 2.4 2.6.4-1.9 1.8.5 2.6L19 9l-2.4 1.2.5-2.6-1.9-1.8 2.6-.4z"/>',
    data: '<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6M4 11.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>'
  };
  const NAV = [["home", "nav_home"], ["flow", "nav_flow"], ["port", "nav_port"], ["bieter", "nav_bieter"], ["bim", "nav_bim"], ["kpi", "nav_kpi"], ["sep"], ["data", "nav_data"], ["admin", "nav_admin"]];
  const VI = k => (window.VICO ? window.VICO(k) : "");
  const ico = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${IC[k]}</svg>`;

  /* ---------- Bausteine ---------- */
  function donut(parts, size, label, sub) {
    const tot = parts.reduce((a, p) => a + p.v, 0) || 1, r = 42, c = 2 * Math.PI * r; let off = 0, s = "";
    parts.forEach(p => { const len = p.v / tot * c, gap = parts.length > 1 ? 1.6 : 0;
      s += `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${p.c}" stroke-width="14" stroke-dasharray="${Math.max(0, len - gap)} ${c}" stroke-dashoffset="${-off}" transform="rotate(-90 60 60)" data-tip="${esc(p.tip || "")}"/>`; off += len; });
    return `<svg viewBox="0 0 120 120" width="${size}" height="${size}"><circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--s3)" stroke-width="14"/>${s}<text x="60" y="58" text-anchor="middle" font-size="18" font-weight="800" fill="var(--ink)">${label}</text><text x="60" y="76" text-anchor="middle" font-size="9.5" fill="var(--ink3)">${sub}</text></svg>`;
  }
  const kpiCard = (lb, v, d, tip) => `<div class="card kpi" ${tip ? `data-tip="${esc(tip)}"` : ""}><div class="lb">${lb}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;
  const explain = (h, txt) => `<div class="explain"><div class="ic">i</div><div><b>${h}</b> ${txt}</div></div>`;

  function gantt(list, now) {
    const kmin = 1, kmax = 38, X = k => ((k - kmin) / (kmax - kmin) * 100).toFixed(2) + "%";
    let s = `<div class="gantt"><div class="row" style="height:18px"><div></div><div class="lane" style="border:0">${[1, 6, 11, 16, 21, 26, 31, 36].map(k => `<span style="position:absolute;left:${X(k)};font-size:10.5px;color:var(--ink3)">${KW(k)}</span>`).join("")}</div></div>`;
    list.forEach(p => { const b = VE.bestellKW(p), l = VE.level(p).l;
      s += `<div class="row" data-tip="${tr("BKP {k}", { k: p.k })} ${esc(p.n)}<br>${tr("Bestellung KW {b} · Lieferzeit {lz} Wo. · Montage ab KW {mk}", { b, lz: p.lz, mk: p.mk })}<br>${tr("Freigabe Stufe {s}", { s: VE.STUFE[l] })}"><div class="nw" style="overflow:hidden;text-overflow:ellipsis;color:var(--ink2)"><b style="color:var(--ink)">${p.k}</b> ${esc(p.n)}</div><div class="lane"><i class="bar2" style="left:${X(b)};width:calc(${X(p.mk)} - ${X(b)})"></i><i class="bar1" style="left:${X(b)};width:calc(${X(b + 1)} - ${X(b)});background:${SC[l]}"></i><i class="bar1" style="left:${X(p.mk)};width:6px;background:var(--ink3)"></i></div></div>`; });
    s += `<i class="now" style="left:calc(190px + (100% - 190px) * ${(now - kmin) / (kmax - kmin)})"></i></div>`;
    return s;
  }

  /* ---------- Übersicht ---------- */
  const FEED = [];
  function feedItem() {
    const p = P()[Math.floor(Math.random() * P().length)], l = VE.level(p).l, B = VE.bieterFuer(p.k);
    const T = [
      ["bim", tr("BIM-Agent"), tr("Mengen für BKP {k} aus {src} extrahiert: {q}", { k: p.k, src: p.src, q: p.q })],
      ["lv", tr("LV-Agent"), tr("Leistungsverzeichnis BKP {k} „{n}“ erstellt ({z} Positionen)", { k: p.k, n: p.n, z: (VD.LV[p.k] || []).length })],
      ["src", tr("Sourcing-Agent"), tr("{n} Bieter für BKP {k} angefragt, {pq} präqualifiziert", { n: B.length, k: p.k, pq: B.filter(b => b.praeq).length })],
      ["ana", tr("Analyse-Agent"), tr("Angebote BKP {k} verglichen: Bestbieter {d} zum Budget", { k: p.k, d: VE.pct((p.o / p.b - 1) * 100) })],
      ["com", tr("Compliance-Agent"), l ? tr("BKP {k} braucht Freigabe Stufe {s} ({r})", { k: p.k, s: VE.STUFE[l], r: VE.level(p).f.map(f => VE.REGELN.find(r => r.id === f).kurz).join(", ") || tr("Wertgrenze") }) : tr("BKP {k} innerhalb der Autonomiegrenze, Vergabe protokolliert", { k: p.k })],
      ["log", tr("Logistik-Agent"), tr("Bestellfenster BKP {k}: spätestens KW {kw} bestellen (Lieferzeit {lz} Wo.)", { k: p.k, kw: VE.bestellKW(p), lz: p.lz })]
    ][Math.floor(Math.random() * 6)];
    FEED.unshift({ ic: T[0], a: T[1], m: T[2], ts: new Date() }); FEED.length = Math.min(FEED.length, 12);
  }
  const feedHTML = () => FEED.map(f => `<div class="it"><div class="dot">${VI(f.ic)}</div><div><b>${f.a}</b> · <span class="muted">${f.ts.toLocaleTimeString(LD(), { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span><small>${esc(f.m)}</small></div></div>`).join("");

  function vHome() {
    const pf = VE.portfolio();
    const parts = pf.st.map((s, i) => ({ v: s.n, c: SC[i], tip: tr("Stufe {s}: {n} Pakete, {v}", { s: VE.STUFE[i], n: s.n, v: VE.chfk(s.v) }) }));
    if (!FEED.length) for (let i = 0; i < 7; i++) feedItem();
    const html = `
    <div class="hero">
      <div class="card big">
        <span class="tag">${tr("Projekt")} · ${esc(VD.projekt.name)} · ${tr("fiktiv")}</span>
        <h2>${tr("Beschaffung, die <span>selbst vorarbeitet</span>.<br>Entscheiden, wo es zählt.")}</h2>
        <p>${tr("{n} Gewerke nach BKP, {b} Bieter, ein Gebäudemodell. Sechs KI-Agenten lesen die Mengen aus dem IFC-Modell, schreiben Leistungsverzeichnisse, holen Angebote ein und prüfen sie. Freigegeben wird nach klaren Regeln: kleine Routinekäufe autonom, alles Wesentliche durch Menschen.", { n: pf.n, b: VD.BIETER.length })}</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn pri" data-go="flow">▶ ${tr("Geführten Ablauf zeigen")}</button><button class="btn" data-go="bim">${tr("Gebäudemodell öffnen")}</button><button class="btn" data-go="port">${tr("Alle {n} Pakete", { n: pf.n })}</button></div>
      </div>
      <div class="card"><div class="hd"><div><h3>${t("autonomy")}</h3><p class="sub">${tr("Wer entscheidet über die {n} Vergaben?", { n: pf.n })}</p></div></div>
        <div style="display:flex;align-items:center;gap:18px">${donut(parts, 170, pf.st[0].n + " / " + pf.n, tr("autonom"))}
        <div style="flex:1">${pf.st.map((s, i) => `<div style="display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px dashed var(--line)"><i style="width:10px;height:10px;border-radius:3px;background:${SC[i]}"></i><div style="flex:1"><b>${STF(i)}</b> <span class="muted">· ${VE.STUFE_TXT[i]}</span></div><b>${s.n}</b></div>`).join("")}
        <p class="foot-note">${tr("Der Nutzen liegt in der Vorbereitung: {n} Pakete bereitet der Agent entscheidungsreif vor.", { n: pf.vorb })}</p></div></div>
      </div>
    </div>
    <div class="grid g4" style="margin-bottom:18px">
      ${kpiCard(t("budget"), VE.chfk(pf.tb), tr("{n} BKP-Pakete · {w} Apartments", { n: pf.n, w: VD.projekt.whg }))}
      ${kpiCard(t("offers") + " (" + tr("Bestbieter") + ")", VE.chfk(pf.to), `<b class="${pf.abw > 0 ? "dn" : "up"}">${VE.pct(pf.abw)}</b> ${tr("zum Budget")}`)}
      ${kpiCard(t("lead"), tr("{n} Tage", { n: kom(pf.da.toFixed(1)) }), tr("statt <b class=\"dn\">{n} Tage</b> manuell (Annahme)", { n: kom(pf.dm.toFixed(1)) }), tr("Annahmen Kapitel 3.4: manuell 12/21/30 Arbeitstage, mit Agent 1,5/4/7 je Stufe A/B/C"))}
      ${kpiCard(tr("Menschliche Freigaben"), pf.n - pf.st[0].n, tr("{n} davon durch die Geschäftsleitung", { n: pf.st[2].n }))}
    </div>
    <div class="grid g21">
      <div class="card"><div class="hd"><div><h3>${tr("Bestellfenster 2027")}</h3><p class="sub">${tr("Farbiger Punkt = späteste Bestellung (Farbe = Freigabestufe), Balken = Lieferzeit + Puffer, grauer Strich = Montagebeginn. Rosa Linie = heute in der Demo.")}</p></div>
        <div class="legend" style="margin:0">${["A", "B", "C"].map((s, i) => `<span><i style="background:${SC[i]}"></i>${STF(i)}</span>`).join("")}</div></div>
        ${gantt(P().slice().sort((a, b) => VE.bestellKW(a) - VE.bestellKW(b)), 6)}</div>
      <div class="card"><div class="hd"><div><h3><span class="pulse"></span>${tr("Agenten live")}</h3><p class="sub">${tr("Was die Agenten gerade tun (Simulation)")}</p></div></div><div class="feed" id="feed">${feedHTML()}</div></div>
    </div>`;
    return { title: t("nav_home"), html, mount() { const iv = setInterval(() => { if (!$("#feed")) return clearInterval(iv); feedItem(); $("#feed").innerHTML = feedHTML(); }, 2600); return () => clearInterval(iv); } };
  }

  /* ---------- Geführter Ablauf ---------- */
  const F = window.VFLOW = { step: 0, k: "281", ran: {}, dec: {}, timer: null };
  const AG = [
    { id: "bim", ic: "bim", n: tr("BIM-Agent"), d: tr("liest Mengen aus dem IFC-Modell") },
    { id: "lv", ic: "lv", n: tr("LV-Agent"), d: tr("schreibt das Leistungsverzeichnis") },
    { id: "src", ic: "src", n: tr("Sourcing-Agent"), d: tr("wählt und fragt Bieter an") },
    { id: "ana", ic: "ana", n: tr("Analyse-Agent"), d: tr("vergleicht und prüft Angebote") },
    { id: "neg", ic: "neg", n: tr("Verhandlungs-Agent"), d: tr("verhandelt Termine und Preise") },
    { id: "com", ic: "com", n: tr("Compliance-Agent"), d: tr("prüft Regeln und Freigabestufe") }
  ];
  function agentLines(p, m, R) {
    const B = m.bid, w = B[R[0].i], fl = B.flatMap(b => b.flags.map(f => b.name + ": " + trx(f.t)));
    const lv = VE.level(p);
    return {
      bim: [tr("IFC geladen: Referenzgebäude, {l} × {d} m, 3 Geschosse", { l: VB.M.L, d: VB.M.D }), tr("Elemente gefiltert: {s}", { s: p.src }), tr("Menge übernommen: {q}", { q: p.q })],
      lv: [tr("{n} Positionen nach NPK-Struktur erzeugt", { n: m.pos.length }), tr("Kostenvoranschlag {v} aus Kennwerten", { v: VE.chf(m.kv) }), tr("Leistungsbeschrieb an Mengen gekoppelt")],
      src: [tr("{n} Bieter in Bieterliste für BKP {k}", { n: VE.bieterFuer(p.k).length, k: p.k }), tr("{n} angefragt, Frist 10 Arbeitstage", { n: B.length }), tr("{n} Angebote erhalten und eingelesen", { n: B.length })],
      ana: [tr("Preisspiegel erstellt ({b} × {p} Einheitspreise)", { b: B.length, p: m.pos.length }), ...(fl.length ? fl.map(x => "⚠ " + x) : [tr("Keine Auffälligkeiten")]),
        tr("Bonität geprüft: {g} gut, {y} eingeschränkt, {r} kritisch", { g: m.bid.filter(b => b.boniAmpel === "gruen").length, y: m.bid.filter(b => b.boniAmpel === "gelb").length, r: m.bid.filter(b => b.boniAmpel === "rot").length }),
        ...m.bid.filter(b => b.boniAmpel === "rot").map(b => "⚠ " + tr("{b}: Bonität kritisch, nicht empfohlen", { b: b.name })),
        tr("Performance aus früheren Aufträgen als Qualitätsnote berücksichtigt ({n} von {t} Bietern bewertet)", { n: m.bid.filter(b => b.perf).length, t: m.bid.length }),
        tr("Bestbieter nach Punkten: {w}", { w: w.name })],
      neg: p.kr === "Strategisch" ? [tr("Strategisches Gut: Verhandlung durch Menschen"), tr("Verhandlungsmappe mit Argumenten vorbereitet")] : p.kr === "Engpass" ? [tr("Termin bestätigt: Lieferung bis KW {kw}", { kw: p.mk - 1 }), tr("Preisverhandlung bleibt beim Menschen")] : p.kr === "Routine" ? [tr("Katalogpreis, keine Verhandlung nötig")] : [tr("Runde 1: Skonto 2 % angefragt"), tr("Runde 2: Nachlass auf Bestbieter {v}", { v: VE.chf(w.total * 0.015) })],
      com: [tr(p.o <= VE.state.A ? "Wertgrenze: {o} → unter {a}" : "Wertgrenze: {o} → über {a}", { o: VE.chf(p.o), a: VE.chf(VE.state.A) }), ...(lv.f.length ? lv.f.map(f => "⚠ " + tr("Regel ausgelöst: {r}", { r: VE.REGELN.find(r => r.id === f).t })) : [tr("Keine Eskalationsregel ausgelöst")]), tr("Freigabe Stufe {s}: {wer}", { s: VE.STUFE[lv.l], wer: VE.STUFE_WER[lv.l] })]
    };
  }
  function bidTable(m, R) {
    const fehlt = (b, j) => (b.fehlend ? b.fehlend.includes(j) : b.missing === j);
    const win = R[0].i, mins = m.pos.map((x, j) => Math.min(...m.bid.filter(b => !fehlt(b, j)).map(b => b.ep[j])));
    return `<div class="tbl"><table><thead><tr><th>${tr("Pos.")}</th><th>${tr("Beschrieb")}</th><th class="r">${tr("Menge")}</th><th>${tr("Einh.")}</th><th class="r">${tr("KV EP")}</th>${m.bid.map((b, i) => `<th class="r ${i === win ? "win" : ""}">${esc(b.name)}</th>`).join("")}</tr></thead><tbody>
      ${m.pos.map((x, j) => `<tr><td class="muted">${x.nr}</td><td>${esc(x.t)}</td><td class="r">${x.q.toLocaleString(L())}</td><td>${tr(x.u)}</td><td class="r muted">${VE.n2(x.kv)}</td>${m.bid.map((b, i) => { const fl = b.flags.find(f => f.j === j); return fehlt(b, j) ? `<td class="r flag" data-tip="${esc(fl ? trx(fl.t) : tr("Position nicht angeboten"))}">${tr("fehlt")}</td>` : `<td class="r ${i === win ? "win" : ""} ${b.ep[j] === mins[j] ? "min" : ""} ${fl ? "flag" : ""}" ${fl ? `data-tip="${esc(trx(fl.t))}"` : ""}>${VE.n2(b.ep[j])}${fl ? " ⚠" : ""}</td>`; }).join("")}</tr>`).join("")}
      <tr class="sum"><td></td><td>${tr("Total netto")}</td><td></td><td></td><td class="r">${VE.chf(m.kv).replace("CHF ", "")}</td>${m.bid.map((b, i) => `<td class="r ${i === win ? "win" : ""}">${Math.round(b.total).toLocaleString(L())}</td>`).join("")}</tr>
      <tr><td></td><td class="muted">${tr("Abweichung zum Kostenvoranschlag")}</td><td></td><td></td><td></td>${m.bid.map(b => { const d = (b.total / m.kv - 1) * 100; return `<td class="r" style="color:${d > 0 ? "var(--bad)" : "var(--ok)"}">${VE.pct(d)}</td>`; }).join("")}</tr>
      <tr><td></td><td class="muted">${tr("Bonität")}</td><td></td><td></td><td></td>${m.bid.map(b => `<td class="r" ${b.b.id ? `data-bieter="${esc(b.b.id)}" data-wert="${Math.round(b.total)}"` : ""}>${VP().ampelTag(b.boniAmpel, b.boni, true)}</td>`).join("")}</tr>
      <tr><td></td><td class="muted" data-tip="${esc(tr("Gesamtnote aus Termintreue, Qualität, Kostentreue, Nachträgen und Mängeln früherer Aufträge; ohne Bewertungen gilt die pauschale Bewertung der Bieterliste."))}">${tr("Performance (Qualitätsnote)")}</td><td></td><td></td><td></td>${m.bid.map(b => `<td class="r" ${b.b.id ? `data-bieter="${esc(b.b.id)}" data-wert="${Math.round(b.total)}"` : ""}>${b.perf ? VP().perfTag(b.perf) : `<span class="muted" data-tip="${esc(tr("Pauschale Bewertung aus der Bieterliste"))}">${kom(b.quali.toFixed(1))}</span>`}</td>`).join("")}</tr>
      <tr><td></td><td class="muted">${tr("Punkte (Preis 60 · Termin 20 · Qualität 15 · Nachh. 5)")}</td><td></td><td></td><td></td>${m.bid.map((b, i) => { const x = R.find(r => r.i === i); return `<td class="r ${i === win ? "win" : ""}"${x.gesperrt ? ` data-tip="${esc(tr("Bonität kritisch: wird nicht empfohlen und steht am Ende der Rangliste"))}"` : ""}><b>${kom(x.s.toFixed(2))}</b>${i === win ? " 🏆" : ""}${x.gesperrt ? " ⛔" : ""}</td>`; }).join("")}</tr></tbody></table></div>`;
  }
  function vFlow() {
    const p = pk(F.k), m = VE.vergleich(F.k), R = VE.bewertung(m), lv = VE.level(p), w = m.bid[R[0].i];
    const steps = [["s1", "s1s"], ["s2", "s2s"], ["s3", "s3s"], ["s4", "s4s"]];
    let body = "";
    if (F.step === 0) {
      body = explain(tr("Schritt 1 · Was wird gebraucht?"), tr("Der Bedarf entsteht direkt aus dem digitalen Gebäudemodell (IFC). Der BIM-Agent zählt und misst, statt dass jemand Pläne abmisst. Gewählt: <b>BKP {k} {n}</b>.", { k: p.k, n: esc(p.n) })) +
        `<div class="grid g21"><div class="card"><div class="hd"><div><h3>${tr("Bedarf aus dem Gebäudemodell · 1.OG")}</h3><p class="sub">${tr("Farbig: betroffene Bauteile und Flächen. Quelle: {s}", { s: esc(p.src) })}</p></div><select class="sel" id="fk">${P().map(x => `<option value="${x.k}" ${x.k === F.k ? "selected" : ""}>${tr("BKP {k}", { k: x.k })} · ${esc(x.n)}</option>`).join("")}</select></div>
         <div class="sheet"><svg viewBox="${VB.planVB()}">${(VB.st.floor = 1, VB.planSVG(1))}</svg></div></div>
         <div class="card"><h3>${tr("Steckbrief")}</h3><p class="sub">${tr("vom Agenten vorbelegt")}</p><div class="info">
          <span>${tr("Umfang")}</span><b>${esc(p.q)}</b><span>${tr("Art")}</span><b>${VE.ART[p.a]}</b><span>${tr("Beschaffungsmuster")}</span><b>${VE.MUSTER[p.kr]}</b>
          <span>Kraljic</span><b>${KR(p.kr)}</b><span>${tr("Budget (KV)")}</span><b>${VE.chf(p.b)}</b><span>${tr("Bestellen bis")}</span><b>${KW(VE.bestellKW(p))} / 2027</b><span>${tr("Montage ab")}</span><b>${KW(p.mk)} / 2027</b>
          <span>${tr("Bieter in Liste")}</span><b>${VE.bieterFuer(p.k).length}</b><span>${tr("Freigabe (Prognose)")}</span><b>${stTag(lv.l)}</b></div>
          <h3 style="margin-top:18px">${tr("Leistungsverzeichnis (Entwurf)")}</h3><table><tbody>${m.pos.map(x => `<tr><td class="muted">${x.nr}</td><td>${esc(x.t)}</td><td class="r nw">${x.q.toLocaleString(L())} ${tr(x.u)}</td></tr>`).join("")}</tbody></table>
          <div style="margin-top:16px;display:flex;justify-content:flex-end"><button class="btn pri" data-step="1">${tr("Agenten starten")} →</button></div></div></div>`;
    } else if (F.step === 1) {
      const done = F.ran[F.k];
      body = explain(tr("Schritt 2 · Die Agenten arbeiten."), tr("Sechs spezialisierte Agenten übernehmen die Routinearbeit: Leistungsverzeichnis, Bieterwahl, Preisspiegel, Plausibilitätsprüfung und Regelprüfung. Alles wird protokolliert und ist nachvollziehbar.")) +
        `<div class="grid g21" style="margin-bottom:18px;align-items:start"><div class="agents">${AG.map(a => `<div class="agent ${done ? "ok" : ""}" id="ag-${a.id}"><div class="t"><div class="av">${VI(a.ic)}</div><div><b>${a.n}</b><small>${a.d}</small></div><span class="st">${done ? tr("fertig") : tr("wartet")}</span></div><div class="pg"><i style="width:${done ? 100 : 0}%"></i></div><div class="out">${done ? esc(agentLines(p, m, R)[a.id].slice(-1)[0]) : ""}</div></div>`).join("")}</div>
         <div class="card"><h3>${tr("Zeit für diese Vergabe")}</h3><p class="sub">${tr("Agent (Simulation, beschleunigt) gegenüber manuellem Prozess")}</p>
          <div class="cmp"><div class="box ai"><small class="muted">${tr("mit Agenten")}</small><div class="num" id="tAI">${done ? VE.AGT[lv.l].toString().replace(".", DZ()) : "0"}</div><small>${tr("Arbeitstage")}</small></div><div class="box"><small class="muted">${tr("manuell")}</small><div class="num">${VE.MAN[lv.l]}</div><small>${tr("Arbeitstage")}</small></div></div>
          <div class="log" id="log" style="margin-top:14px">${done ? F.log || Object.entries(agentLines(p, m, R)).flatMap(([id, ls]) => ls.map(l => `<div><span class="ts">[${AG.find(a => a.id === id).n}]</span> <span class="${l.startsWith("⚠") ? "w" : ""}">${esc(l)}</span></div>`)).join("") : `<span class="ts">${tr("bereit …")}</span>`}</div>
          <div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end">${done ? `<button class="btn" id="rerun">↻ ${tr("Nochmals abspielen")}</button><button class="btn pri" data-step="2">${tr("Zur Freigabe")} →</button>` : `<button class="btn pri" id="run">▶ ${tr("Agenten starten")}</button>`}</div></div></div>
        <div class="card" id="bids" style="${done ? "" : "display:none"}"><div class="hd"><div><h3>${tr("Preisspiegel BKP {k}", { k: p.k })}</h3><p class="sub">${tr("Grün = tiefster Einheitspreis, ⚠ = Auffälligkeit (Maus darüber für Begründung)")}</p></div><span class="tag okk">${tr("Bestbieter: {w}", { w: esc(w.name) })}</span></div>${bidTable(m, R)}</div>`;
    } else if (F.step === 2) {
      const d = F.dec[F.k];
      const sav = m.kv - w.total;
      body = explain(tr("Schritt 3 · Der Mensch entscheidet."), tr("Die Regeln legen fest, wer freigibt. Für dieses Paket gilt <b>Stufe {s}: {wer}</b>. Der Agent liefert eine begründete Empfehlung; entschieden wird mit einem Klick, alles landet im Prüfprotokoll.", { s: VE.STUFE[lv.l], wer: VE.STUFE_WER[lv.l] })) +
        `<div class="decision"><div class="reco"><span class="tag okk">${tr("Empfehlung des Agenten")}</span><div class="big">${esc(w.name)}</div><div class="muted">${esc(w.b.ort)} · ${w.perf ? tr("Performance {g} / 5 aus {n} Aufträgen", { g: kom(w.perf.gesamt.toFixed(1)), n: w.perf.anzahl }) : tr("Bewertung") + " " + w.b.rating.toFixed(1).replace(".", DZ()) + " / 5"} · ${w.b.praeq ? tr("präqualifiziert") : tr("nicht präqualifiziert")}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${VP().ampelTag(w.boniAmpel, w.boni)}${w.b.id ? `<button class="btn sm" data-bieter="${esc(w.b.id)}" data-wert="${Math.round(w.total)}">${tr("Bieterblatt")}</button>` : ""}</div>
          ${R[0].gesperrt ? explain(tr("Bonität aller Bieter kritisch."), tr("Kein Angebot kann empfohlen werden. Eine Freigabe ist nur mit Begründung möglich; besser neu ausschreiben.")) : w.boniAmpel === "gelb" ? `<div class="boni-warn">${explain(tr("Bonität eingeschränkt."), w.boni && w.boni.limite_chf != null && w.total > w.boni.limite_chf ? tr("Der Auftragswert {v} liegt über der empfohlenen Kreditlimite von {l}. Vor der Vergabe eine Sicherheit verlangen (z. B. Erfüllungsgarantie 10 %).", { v: VE.chf(w.total), l: VE.chf(w.boni.limite_chf) }) : tr("Vor der Vergabe eine Sicherheit verlangen (z. B. Erfüllungsgarantie 10 %)."))}</div>` : !w.boni ? `<div class="boni-warn">${explain(tr("Bonität nicht geprüft."), tr("Für den Bestbieter liegt keine Bonitätsauskunft vor. Im Bieterblatt einholen."))}</div>` : ""}
          <div class="grid g3" style="margin:18px 0">${kpiCard(tr("Vergabesumme"), VE.chf(w.total), `<b class="${sav >= 0 ? "up" : "dn"}">${VE.pct(-sav / m.kv * 100)}</b> ${tr("zum Budget")}`)}${kpiCard(tr("Punkte"), R[0].s.toFixed(2).replace(".", DZ()), tr("von 5,00 · Rang 1 von {n}", { n: m.bid.length }))}${kpiCard(tr("Bestellen bis"), KW(VE.bestellKW(p)), tr("Lieferzeit {n} Wochen", { n: p.lz }))}</div>
          <b>${tr("Begründung")}</b><p class="muted" style="margin:6px 0 16px">${tr("Bestes Verhältnis aus Preis, Termin und Qualität.")} ${w.perf ? tr("Die Qualitätsnote stammt aus {n} bewerteten Aufträgen.", { n: w.perf.anzahl }) + " " : ""}${m.bid.some(b => b.flags.length) ? tr("Auffällige Angebote wurden markiert und nicht bevorzugt.") + " " : ""}${R.some(r => r.gesperrt) && !R[0].gesperrt ? tr("Bieter mit kritischer Bonität wurden nicht empfohlen.") + " " : ""}${tr("Mengen stimmen mit dem Gebäudemodell überein.")}</p>
          ${(() => { const r2 = R[1], gap = r2 ? R[0].s - r2.s : 1, wf = w.flags.length, conf = Math.max(35, Math.min(96, Math.round(62 + gap * 70 - wf * 15))), stufe = conf >= 80 ? tr("hoch") : conf >= 60 ? tr("mittel") : tr("tief");
            return `<div class="quellen"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><b>${tr("Quellen dieser Empfehlung")}</b><span class="conf" data-tip="${tr("Abstand zum zweitplatzierten Angebot und Auffälligkeiten beim Bestbieter")}">${tr("Sicherheit")} ${stufe}<span class="m"><i style="width:${conf}%"></i></span>${conf} %</span></div><ol>
              <li>${tr("Preisspiegel BKP {k}: {b} Angebote × {p} LV-Positionen, Kostenvoranschlag {kv}", { k: p.k, b: m.bid.length, p: m.pos.length, kv: VE.chf(m.kv) })}</li>
              <li>${tr("Bewertung nach Preis 60 · Termin 20 · Qualität 15 · Nachhaltigkeit 5: {s} Punkte", { s: R[0].s.toFixed(2).replace(".", DZ()) })}${r2 ? ", " + tr("Abstand zu Rang 2 ({n}) {g}", { n: esc(m.bid[r2.i].name), g: gap.toFixed(2).replace(".", DZ()) }) : ""}</li>
              <li>${tr("Bieterliste")}: ${esc(w.name)}, ${tr("Bewertung")} ${w.b.rating.toFixed(1).replace(".", DZ())} / 5, ${w.b.praeq ? tr("präqualifiziert") : tr("nicht präqualifiziert")}, ${wf ? tr("{n} Auffälligkeit(en) im Angebot", { n: wf }) : tr("keine Auffälligkeiten")}</li>
              <li>${tr("Bieterprüfung")}: ${w.boni ? tr("Bonitätsindex {s} von 100, Stand {d}", { s: w.boni.score, d: new Date(w.boni.stand).toLocaleDateString(LD()) }) : tr("keine Bonitätsauskunft")}, ${w.perf ? tr("Performance {g} / 5 (Termintreue {t}, Nachträge Ø {p} %)", { g: kom(w.perf.gesamt.toFixed(1)), t: kom(w.perf.termintreue.toFixed(1)), p: kom(w.perf.nachtraege_prozent.toFixed(1)) }) : tr("keine bewerteten Aufträge")}</li>
              <li>${tr("Mengen aus dem Gebäudemodell")}: ${esc(p.src)} (${esc(p.q)})</li>
              <li>${tr("Regelwerk")}: ${STF(lv.l)} (${lv.f.length ? lv.f.map(f => VE.REGELN.find(r => r.id === f).kurz).join(", ") : tr("Wertgrenze")})</li></ol></div>`; })()}
          ${d ? `<div class="stamp">✓ ${d.txt}</div><ul class="audit">${d.log.map(x => `<li>${x}</li>`).join("")}</ul><div style="margin-top:14px;text-align:right"><button class="btn pri" data-step="3">${tr("Wirkung ansehen")} →</button></div>`
            : `<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn ok" id="approve">✓ ${lv.l ? tr("Freigeben") : tr("Autonome Vergabe bestätigen")}</button><button class="btn" id="nego">↺ ${tr("Nachverhandeln")}</button><button class="btn bad" id="reject">✕ ${tr("Ablehnen")}</button></div>`}</div>
         <div class="card"><h3>${tr("Regelprüfung")}</h3><p class="sub">${tr("Warum diese Freigabestufe?")}</p>
          <div class="chk"><div class="ic ${p.o > VE.state.A ? "y" : "n"}">${p.o > VE.state.A ? "!" : "✓"}</div><div><b>${tr("Wertgrenze")}</b><br><span class="muted">${VE.chf(p.o)} · ${tr("Stufe A bis {a}, B bis {b}", { a: VE.chf(VE.state.A), b: VE.chf(VE.state.B) })}</span></div></div>
          ${VE.REGELN.map(r => { const on = lv.f.includes(r.id); return `<div class="chk"><div class="ic ${on ? "y" : "n"}">${on ? "!" : "✓"}</div><div><b>${r.t}</b><br><span class="muted">${on ? tr("ausgelöst → mindestens Stufe B") : tr("nicht ausgelöst")}</span></div></div>`; }).join("")}
          <div style="margin-top:14px;display:flex;align-items:center;gap:10px">${tr("Ergebnis")}: ${stTag(lv.l)} <span class="muted">${VE.STUFE_TXT[lv.l]}</span></div></div></div>`;
    } else {
      const pf = VE.portfolio(), saveD = VE.MAN[lv.l] - VE.AGT[lv.l];
      const rows = [[tr("Durchlaufzeit (Arbeitstage)"), VE.MAN[lv.l], VE.AGT[lv.l]], [tr("Portfolio Ø je Vergabe"), +pf.dm.toFixed(1), +pf.da.toFixed(1)]];
      body = explain(tr("Schritt 4 · Was hat es gebracht?"), tr("Die Wirkung wird gemessen, nicht behauptet: Durchlaufzeit, Preis gegenüber Budget, Anteil autonomer Vergaben und lückenloses Protokoll. Aus jeder Entscheidung lernt das System für die nächste Vergabe.")) +
        `<div class="grid g4" style="margin-bottom:18px">${kpiCard(tr("Zeitgewinn dieses Paket"), tr("{n} Tage", { n: saveD.toString().replace(".", DZ()) }), tr("{a} → {b} Arbeitstage", { a: VE.MAN[lv.l], b: String(VE.AGT[lv.l]).replace(".", DZ()) }))}${kpiCard(tr("Preis zum Budget"), VE.pct((w.total / m.kv - 1) * 100), VE.chf(w.total))}${kpiCard(tr("Freigabe"), STF(lv.l), VE.STUFE_WER[lv.l])}${kpiCard(tr("Protokoll"), "100 %", tr("jeder Schritt nachvollziehbar"))}</div>
         <div class="grid g2"><div class="card"><h3>${tr("Manuell gegenüber Agent")}</h3><p class="sub">${tr("Arbeitstage je Vergabe (Annahmen Kapitel 3.4)")}</p><div class="bars">${rows.map(r => `<div class="brow"><span>${r[0]}<br><small class="muted">${tr("manuell")}</small></span><div class="btrack"><i style="width:${r[1] / 30 * 100}%;background:var(--ink3)"></i></div><b class="r">${tr("{n} T.", { n: String(r[1]).replace(".", DZ()) })}</b></div><div class="brow"><span><small class="muted">${tr("mit Agenten")}</small></span><div class="btrack"><i style="width:${r[2] / 30 * 100}%;background:var(--grad)"></i></div><b class="r">${tr("{n} T.", { n: String(r[2]).replace(".", DZ()) })}</b></div>`).join("")}</div>
          <div class="legend"><span><i style="background:var(--ink3)"></i>${tr("manuell")}</span><span><i style="background:var(--acc)"></i>${tr("mit Agenten")}</span></div></div>
          <div class="card"><h3>${tr("Lerneffekt für die nächste Vergabe")}</h3><p class="sub">${tr("Was das System behält")}</p><div class="feed">
           ${[["star", tr("Lieferantenbewertung"), tr("{w}: Termin- und Qualitätsbewertung nach Abnahme aktualisieren", { w: esc(w.name) })], ["trend", tr("Kennwerte"), tr("Einheitspreise BKP {k} in die Kostendatenbank übernommen", { k: p.k })], ["com", tr("Regeln"), lv.l ? (lv.f.length ? tr("Ausgelöste Regeln dokumentiert, Schwellen bleiben unverändert") : tr("Freigabe nach Wertgrenze dokumentiert")) : tr("Autonome Vergabe ohne Beanstandung, Vertrauen steigt")], ["compass", tr("Nächstes Paket"), tr("Bestellfenster überwacht, Erinnerung 2 Wochen vor Frist")]].map(x => `<div class="it"><div class="dot">${VI(x[0])}</div><div><b>${x[1]}</b><small>${x[2]}</small></div></div>`).join("")}</div>
           <div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end"><button class="btn" id="nextpk">${tr("Nächstes Paket")}</button><button class="btn pri" data-go="kpi">${tr("Portfolio-KPI")} →</button></div></div></div>`;
    }
    const html = `<div class="stepper">${steps.map((s, i) => `<div class="step ${i === F.step ? "on" : ""} ${i < F.step ? "done" : ""}" data-step="${i}"><div class="n">${i < F.step ? "✓" : i + 1}</div><div><b>${t(s[0])}</b><small>${t(s[1])}</small></div><i class="bar"></i></div>`).join("")}</div>${body}`;
    return { title: t("nav_flow"), crumb: `${tr("BKP {k}", { k: p.k })} · ${p.n}`, html, mount() { if (F.step === 1 && F.auto && !F.ran[F.k]) setTimeout(() => runAgents(), 400); } };
  }
  function runAgents(cb) {
    const p = pk(F.k), m = VE.vergleich(F.k), R = VE.bewertung(m), lv = VE.level(p), L = agentLines(p, m, R);
    const log = $("#log"); if (!log) return; log.innerHTML = ""; let out = "";
    const btn = $("#run"); if (btn) btn.disabled = true;
    const add = (s, cls) => { const ts = new Date().toLocaleTimeString(LD()); out += `<div><span class="ts">${ts}</span> <span class="${cls || ""}">${esc(s)}</span></div>`; log.innerHTML = out; log.scrollTop = 1e6; };
    let i = 0; const speed = F.auto ? 1100 : 900;
    const next = () => {
      if (!$("#log")) return;
      if (i >= AG.length) { F.ran[F.k] = true; F.log = out; add(tr("Alle Agenten fertig. Empfehlung bereit zur Freigabe."), "i"); setTimeout(() => { window.VAPP.render(); cb && cb(); }, 700); return; }
      const a = AG[i], el = $("#ag-" + a.id); el.classList.add("run"); el.querySelector(".st").textContent = tr("arbeitet");
      const lines = L[a.id]; let j = 0;
      const tick = () => {
        if (!$("#log")) return;
        if (j < lines.length) { add(`[${a.n}] ${lines[j]}`, lines[j].startsWith("⚠") ? "w" : ""); el.querySelector(".out").textContent = lines[j]; el.querySelector(".pg i").style.width = ((j + 1) / lines.length * 100) + "%"; j++; setTimeout(tick, speed / lines.length); }
        else { el.classList.remove("run"); el.classList.add("ok"); el.querySelector(".st").textContent = tr("fertig"); $("#tAI").textContent = (VE.AGT[lv.l] * (i + 1) / AG.length).toFixed(1).replace(".", DZ()); i++; setTimeout(next, 150); }
      };
      tick();
    };
    next();
  }
  function decide(kind) {
    const p = pk(F.k), lv = VE.level(p), m = VE.vergleich(F.k), R = VE.bewertung(m), w = m.bid[R[0].i];
    const ts = new Date().toLocaleString(LD());
    const who = VE.STUFE_WER[lv.l];
    const txt = kind === "ok" ? (lv.l ? tr("Freigegeben durch {wer}", { wer: who }) : tr("Autonom vergeben, protokolliert")) : kind === "neg" ? tr("Zurück an Verhandlungs-Agent") : tr("Abgelehnt, Neuausschreibung");
    F.dec[F.k] = { kind, txt, log: [`${ts} · ${tr("Empfehlung erstellt (Analyse-Agent)")}`, `${ts} · ${tr("Regelprüfung Stufe {s} (Compliance-Agent)", { s: VE.STUFE[lv.l] })}`, `${ts} · ${txt}${kind === "ok" ? ": " + esc(w.name) + ", " + VE.chf(w.total) : ""}`] };
    window.VAPP.render();
  }

  /* ---------- Beschaffung (Portfolio) ---------- */
  const PF = { f: "all", q: "" };
  function vPort() {
    const rows = P().map(p => ({ p, lv: VE.level(p) })).filter(r => (PF.f === "all" || VE.STUFE[r.lv.l] === PF.f || r.p.kr === PF.f) && (!PF.q || (r.p.k + " " + r.p.n).toLowerCase().includes(PF.q.toLowerCase())));
    const quad = [["Strategisch", VE.MUSTER.Strategisch, tr("hohes Risiko, hoher Wert")], ["Engpass", VE.MUSTER.Engpass, tr("hohes Risiko, tiefer Wert")], ["Hebel", VE.MUSTER.Hebel, tr("tiefes Risiko, hoher Wert")], ["Routine", VE.MUSTER.Routine, tr("tiefes Risiko, tiefer Wert")]];
    const quadOrder = [quad[1], quad[0], quad[3], quad[2]];
    const html = `<div class="grid g21" style="margin-bottom:18px"><div class="card"><div class="hd"><div><h3>${tr("Beschaffungsportfolio nach BKP")}</h3><p class="sub">${tr("Klick auf eine Zeile öffnet den geführten Ablauf für dieses Paket.")}</p></div>
      <input class="search" id="pq" placeholder="${tr("Suchen: BKP oder Gewerk")}" value="${esc(PF.q)}"><div class="seg" id="pf">${["all", "A", "B", "C"].map(x => `<button data-f="${x}" class="${PF.f === x ? "on" : ""}">${x === "all" ? tr("Alle") : tr("Stufe {s}", { s: x })}</button>`).join("")}</div></div>
      <div class="tbl" style="max-height:640px"><table><thead><tr><th>${tr("BKP")}</th><th>${tr("Gewerk")}</th><th>${tr("Art")}</th><th>${tr("Muster")}</th><th class="r">${tr("Budget")}</th><th class="r">${tr("Angebot")}</th><th class="r">Δ</th><th class="r">${tr("Bestellen")}</th><th>${tr("Freigabe")}</th></tr></thead><tbody>
      ${rows.map(({ p, lv }) => { const d = (p.o / p.b - 1) * 100; return `<tr class="click" data-open="${p.k}"><td><b>${p.k}</b></td><td>${esc(p.n)}<br><small class="muted">${esc(p.q)}</small></td><td>${tr(p.a)}</td><td><span class="nw"><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${KC[p.kr]};margin-right:6px"></i>${VE.MUSTER[p.kr]}</span></td><td class="r">${Math.round(p.b).toLocaleString(L())}</td><td class="r">${Math.round(p.o).toLocaleString(L())}</td><td class="r nw" style="color:${d > 0 ? "var(--bad)" : "var(--ok)"}">${VE.pct(d)}</td><td class="r nw">${KW(VE.bestellKW(p))}</td><td data-tip="${esc(lv.f.map(f => VE.REGELN.find(r => r.id === f).t).join("<br>") || tr("nur Wertgrenze"))}">${stTag(lv.l)}</td></tr>`; }).join("")}</tbody></table></div>
      <p class="foot-note">${tr("{a} von {b} Paketen · Beträge in CHF netto · Art: L Lieferung, W Werkleistung, LW Lieferung mit Montage", { a: rows.length, b: P().length })}</p></div>
      <div class="card"><h3>${tr("Kraljic-Matrix")}</h3><p class="sub">${tr("Vier Beschaffungsmuster steuern, wie viel der Agent selbst tun darf.")}</p>
       <div class="quad">${quadOrder.map(q => { const L = P().filter(p => p.kr === q[0]); return `<div style="border-top:3px solid ${KC[q[0]]}"><b>${q[1]}</b><small>${KR(q[0])} · ${q[2]} · ${tr("{n} Pakete", { n: L.length })}</small><div class="chips">${L.map(p => `<span class="chip" data-open="${p.k}" data-tip="${esc(p.n)} · ${VE.chf(p.o)}">${p.k}</span>`).join("")}</div></div>`; }).join("")}</div>
       <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--ink3);margin-top:6px"><span>← ${tr("Versorgungsrisiko hoch (oben)")}</span><span>${tr("Einkaufsvolumen hoch (rechts)")} →</span></div>
       <h3 style="margin-top:18px">${tr("Verhandlung je Muster")}</h3><table><tbody>${Object.keys(VE.MUSTER).map(k => `<tr><td class="nw"><b>${VE.MUSTER[k]}</b></td><td class="muted">${tr({ Routine: "keine, Bestpreis aus Katalog", Hebel: "Agent verhandelt, 2 Runden", Engpass: "Agent sichert Termin, Mensch den Preis", Strategisch: "Mensch verhandelt, Agent bereitet vor" }[k])}</td></tr>`).join("")}</tbody></table></div></div>`;
    return { title: t("nav_port"), html, mount() {
      const q = $("#pq"); q.addEventListener("input", () => { PF.q = q.value; const pos = q.selectionStart; window.VAPP.render(); const n = $("#pq"); n.focus(); n.setSelectionRange(pos, pos); });
    } };
  }

  /* ---------- Bieter ---------- */
  const BF = { q: "", bkp: "", boni: "" };
  function vBieter() {
    const imp = window.VSTORE.bieter(), ALL = imp || VD.BIETER;
    const PX = PR(), BO = id => PX.bonitaet[id], SC = id => PX.performance[id];
    const L = ALL.filter(b => (!BF.bkp || b.bkp.includes(BF.bkp)) && (!BF.q || (b.name + " " + b.ort).toLowerCase().includes(BF.q.toLowerCase())) && (!BF.boni || (BF.boni === "offen" ? !BO(b.id) : BO(b.id)?.ampel === BF.boni)));
    const nA = a => ALL.filter(b => BO(b.id)?.ampel === a).length, mitSc = ALL.filter(b => SC(b.id));
    const stars = r => `<span style="color:var(--warn)">${"★".repeat(Math.round(r))}</span><span style="color:var(--line2)">${"★".repeat(5 - Math.round(r))}</span>`;
    const html = (imp ? explain(tr("Importierte Bieterliste aktiv."), tr("{n} Bieter aus Ihrer Datei. Zurücksetzen unter „Daten & Import“.", { n: imp.length })) : explain(tr("Platzhalter-Bieterliste."), tr("Fiktive Firmennamen, damit der Ablauf vorführbar ist. Sobald die echte Bieterliste im Projektordner liegt, wird sie importiert und ersetzt diese Liste."))) +
      `<div class="grid g4" style="margin-bottom:18px">${kpiCard(tr("Bieter"), ALL.length, tr("{n} BKP abgedeckt", { n: new Set(ALL.flatMap(b => b.bkp)).size }) + " · " + tr("{n} neue Lieferanten", { n: ALL.filter(b => b.neu).length }))}${kpiCard(tr("Präqualifiziert"), Math.round(ALL.filter(b => b.praeq).length / ALL.length * 100) + " %", tr("Eignung geprüft, Unterlagen aktuell"))}${kpiCard(tr("Ø Performance"), mitSc.length ? (mitSc.reduce((a, b) => a + SC(b.id).gesamt, 0) / mitSc.length).toFixed(1).replace(".", DZ()) + " / 5" : "–", tr("{n} Bieter mit bewerteten Aufträgen", { n: mitSc.length }), tr("Termintreue, Qualität, Kostentreue, Nachträge und Mängel nach Abnahme"))}${kpiCard(tr("Bonität"), `<span style="color:var(--ok)">${nA("gruen")}</span> · <span style="color:var(--warn)">${nA("gelb")}</span> · <span style="color:var(--bad)">${nA("rot")}</span>`, tr("gut · eingeschränkt · kritisch"), tr("Neueste Auskunft je Bieter; rot wird nie empfohlen"))}</div>
      <div class="card"><div class="hd"><div><h3>${tr("Bieterliste")}</h3><p class="sub">${tr("Der Sourcing-Agent wählt daraus je Paket bis zu vier Bieter.")}</p></div><input class="search" id="bq" placeholder="${tr("Firma oder Ort suchen")}" value="${esc(BF.q)}"><select class="sel" id="bbkp"><option value="">${tr("Alle BKP")}</option>${P().map(p => `<option value="${p.k}" ${BF.bkp === p.k ? "selected" : ""}>${tr("BKP {k}", { k: p.k })} · ${esc(p.n)}</option>`).join("")}</select><select class="sel" id="bboni"><option value="">${tr("Alle Bonitäten")}</option>${[["gruen", tr("Bonität gut")], ["gelb", tr("Bonität eingeschränkt")], ["rot", tr("Bonität kritisch")], ["offen", tr("nicht geprüft")]].map(([v, l]) => `<option value="${v}" ${BF.boni === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div class="tbl" style="max-height:620px"><table><thead><tr><th>${tr("Firma")}</th><th>${tr("Ort")}</th><th>${tr("BKP")}</th><th>${tr("Präqualifiziert")}</th><th>${tr("Bewertung")}</th><th>${tr("Performance")}</th><th>${tr("Bonität")}</th><th>ISO 9001</th><th>${tr("Nachhaltigkeit")}</th><th class="r">${tr("Antwort (Tage)")}</th><th class="r">${tr("Aufträge")}</th></tr></thead><tbody>
      ${L.map(b => `<tr data-bieter="${esc(b.id)}" title="${tr("Bieterblatt öffnen")}"><td><b>${esc(b.name)}</b>${b.neu ? ` <span class="tag warn">${tr("neu")}</span>` : ""}</td><td>${esc(b.ort)}${b.kt ? " " + esc(b.kt) : ""}</td><td>${b.bkp.map(k => `<span class="chip" data-open="${k}">${k}</span>`).join(" ")}</td><td>${b.praeq ? `<span class="tag okk">${tr("ja")}</span>` : `<span class="tag warn">${tr("offen")}</span>`}</td><td class="nw">${stars(b.rating)} <small class="muted">${b.rating.toFixed(1).replace(".", DZ())}</small></td><td>${VP().perfTag(SC(b.id))}</td><td>${VP().ampelTag(BO(b.id)?.ampel, BO(b.id), true)}</td><td>${b.iso ? "✓" : "–"}</td><td><span class="tag">${b.nachh}</span></td><td class="r">${b.reakt}</td><td class="r">${b.auftr}</td></tr>`).join("")}</tbody></table></div><p class="foot-note">${tr("{n} Einträge", { n: L.length })} · ${tr("Klick auf eine Zeile öffnet das Bieterblatt mit Bonität, Performance und Bewertungen.")}</p></div>`;
    return { title: t("nav_bieter"), html, mount() {
      const q = $("#bq"); q.addEventListener("input", () => { BF.q = q.value; const pos = q.selectionStart; window.VAPP.render(); const n = $("#bq"); n.focus(); n.setSelectionRange(pos, pos); });
      $("#bbkp").addEventListener("change", e => { BF.bkp = e.target.value; window.VAPP.render(); });
      $("#bboni").addEventListener("change", e => { BF.boni = e.target.value; window.VAPP.render(); });
    } };
  }

  /* ---------- Gebäudemodell ---------- */
  const BM = { tab: "plan" };
  const LEG = ["271", "221", "273", "281", "282", "251", "258", "90", "283", "228"];
  function vBim() {
    const st = VB.st, mg = VB.mengen();
    const tabs = [["plan", tr("Grundrisse")], ["sec", tr("Schnitt")], ["elev", tr("Ansichten")], ["det", tr("Details")], ["3d", tr("3D-Modell")], ["ifc", tr("Eigenes IFC")]];
    let sheet = "", tools = "", side = "";
    const legend = `<div class="legend">${LEG.map(k => `<span class="chip" data-open="${k}"><i style="background:${VB.COL[k]}"></i>${k} ${VB.LBL[k]}</span>`).join("")}<span><i style="background:var(--d-bestand);border:1px solid #999"></i>${tr("Bestand")}</span></div>`;
    const colSw = `<label class="sw"><input type="checkbox" id="bcol" ${st.col ? "checked" : ""}> ${tr("BKP-Farben")}</label>`;
    if (BM.tab === "plan") {
      tools = `<div class="seg" id="bfl">${VB.FN.map((n, i) => `<button data-fl="${i}" class="${st.floor === i ? "on" : ""}">${n}</button>`).join("")}</div>${colSw}<span class="muted" style="font-size:12px">${tr("Klick auf ein Apartment zeigt Raumdaten")}</span>`;
      sheet = `<div class="sheet"><svg viewBox="${VB.planVB()}" id="plansvg">${VB.planSVG(st.floor)}</svg></div>`;
      const r = st.sel && VB.rooms(+st.sel.split(".")[0]).find(x => x.id === st.sel);
      side = r ? `<h3>${tr("Apartment {id}", { id: r.id })}</h3><p class="sub">${r.b === "N" ? tr("Nordseite") : tr("Südseite")} · ${VB.FN[r.f]}</p><div class="info"><span>${tr("Nettofläche")}</span><b>${VB.nf(r).toFixed(1).replace(".", DZ())} m²</b><span>${tr("Raumhöhe")}</span><b>3${DZ()}01 m</b><span>${tr("Bodenbelag")}</span><b>${tr("Vinyl (BKP 281)")}</b><span>${tr("Bad")}</span><b>${tr("Feinsteinzeug (BKP 282)")}</b><span>${tr("Küche")}</span><b>${tr("Küchenzeile (BKP 258)")}</b><span>${tr("Möblierung")}</span><b>${tr("Set (BKP 90)")}</b><span>${tr("Fenster")}</span><b>2 × F1 1${DZ()}60 × 1${DZ()}60 m</b></div>`
        : `<h3>${tr("Mengen aus dem Modell")}</h3><p class="sub">${tr("automatisch abgeleitet, Basis für die Leistungsverzeichnisse")}</p><div class="info"><span>${tr("Apartmentfläche")}</span><b>${Math.round(mg.flaeche).toLocaleString(L())} m²</b><span>${tr("Neue Trennwände")}</span><b>${Math.round(mg.wand).toLocaleString(L())} m²</b><span>${tr("Innentüren")}</span><b>${mg.tueren} ${tr("Stk")}</b><span>${tr("Fensteröffnungen")}</span><b>${mg.fenster} ${tr("Stk")}</b><span>${tr("Apartments")}</span><b>${VD.projekt.whg}</b><span>${tr("Geschosse")}</span><b>${tr("EG + 2 OG")}</b></div>`;
    } else if (BM.tab === "sec") {
      tools = colSw + `<span class="muted" style="font-size:12px">${tr("Schnittführung A-A siehe Grundriss (rote Linie)")}</span>`;
      sheet = `<div class="sheet"><svg viewBox="${VB.secVB()}">${VB.sectionSVG()}</svg></div>`;
      side = `<h3>${tr("Höhen")}</h3><p class="sub">${tr("aus dem Modell")}</p><div class="info"><span>${tr("Geschosshöhe")}</span><b>3${DZ()}40 m</b><span>${tr("Rohdecke")}</span><b>${tr("30 cm (Bestand)")}</b><span>${tr("Bodenaufbau")}</span><b>9${DZ()}5 cm</b><span>${tr("Lichte Höhe")}</span><b>3${DZ()}01 m</b><span>${tr("Brüstung")}</span><b>0${DZ()}90 m</b><span>${tr("Fenstersturz")}</span><b>2${DZ()}50 m</b><span>${tr("OK Attika")}</span><b>+11${DZ()}16 m</b></div>`;
    } else if (BM.tab === "elev") {
      tools = `<div class="seg" id="bel">${[["sued", tr("Süd")], ["nord", tr("Nord")], ["ost", tr("Ost")], ["west", tr("West")]].map(x => `<button data-el="${x[0]}" class="${st.view === x[0] ? "on" : ""}">${x[1]}</button>`).join("")}</div>${colSw}`;
      sheet = `<div class="sheet"><svg viewBox="${VB.elevVB(st.view)}">${VB.elevSVG(st.view)}</svg></div>`;
      side = `<h3>${tr("Fassade")}</h3><p class="sub">${tr("Bestand mit neuen Fenstern und Storen")}</p><div class="info"><span>${tr("Fenster")}</span><b>${tr("Typ F1")}, 1${DZ()}60 × 1${DZ()}60 m</b><span>${tr("Anzahl")}</span><b>${tr("66 + 6 Fenstertüren")}</b><span>${tr("Storen")}</span><b>${tr("Lamellen 90 mm, motorisiert")}</b><span>${tr("Achsraster")}</span><b>6${DZ()}60 m</b><span>${tr("Länge × Tiefe")}</span><b>44${DZ()}00 × 16${DZ()}30 m</b></div>`;
    } else if (BM.tab === "det") {
      tools = `<div class="seg" id="bdt">${[["boden", tr("Bodenaufbau")], ["fassade", tr("Fassade / Fensteranschluss")], ["fenster", tr("Fenster")]].map(x => `<button data-dt="${x[0]}" class="${st.det === x[0] ? "on" : ""}">${x[1]}</button>`).join("")}</div>${st.det === "boden" ? `<div class="seg" id="bdv">${[["wohnen", tr("Wohnen")], ["bad", tr("Bad")]].map(x => `<button data-dv="${x[0]}" class="${st.detVar === x[0] ? "on" : ""}">${x[1]}</button>`).join("")}</div>` : ""}${colSw}`;
      const svg = st.det === "boden" ? [VB.detBodenVB(), VB.detBoden()] : st.det === "fassade" ? [VB.detFassadeVB(), VB.detFassade()] : [VB.detFensterVB(), VB.detFenster()];
      sheet = `<div class="sheet mm"><svg viewBox="${svg[0]}">${svg[1]}</svg></div>`;
      side = st.det === "boden" ? `<h3>${tr("Schichten")}</h3><p class="sub">${tr("von oben nach unten, mit BKP")}</p><table><tbody>${VB.BODEN[st.detVar].map(l => `<tr><td class="nw"><b>${l[1] === "Bestand" ? tr("Bestand") : tr("BKP {k}", { k: l[1] })}</b></td><td>${esc(tr(l[2]))}</td><td class="r nw">${l[0]} mm</td></tr>`).join("")}</tbody></table>`
        : st.det === "fassade" ? `<h3>${tr("Fensteranschluss")}</h3><p class="sub">${tr("Prinzip: innen dichter als aussen")}</p><div class="info"><span>${tr("Aussen")}</span><b>${tr("Kompriband, schlagregendicht")}</b><span>${tr("Innen")}</span><b>${tr("Dampfbremsband, luftdicht")}</b><span>${tr("Montage")}</span><b>${tr("in der Dämmebene, vor Beton")}</b><span>${tr("Storen")}</span><b>${tr("Kasten im Sturz, 280 mm")}</b><span>${tr("Fensterbank")}</span><b>${tr("Alu, Gefälle ≥ 3 %")}</b></div>`
          : `<h3>${tr("Fenster F1")}</h3><p class="sub">${tr("Leistungswerte für die Ausschreibung BKP 221")}</p><div class="info"><span>Uw</span><b>≤ 0${DZ()}9 W/m²K</b><span>${tr("Glas")}</span><b>${tr("3-fach")}, 4/16/4/16/4</b><span>${tr("g-Wert")}</span><b>0${DZ()}50</b><span>${tr("Schall")}</span><b>Rw ≥ 38 dB</b><span>${tr("Öffnung")}</span><b>${tr("Dreh-Kipp, Stulp")}</b></div><div style="margin-top:14px"><button class="btn sm" data-open="221">${tr("Ausschreibung BKP 221 öffnen")} →</button></div>`;
    } else if (BM.tab === "ifc") {
      tools = `<span class="muted" style="font-size:12px">${tr("Ziehen = drehen · Mausrad = zoomen · Klick = Bauteil")}</span>`;
      sheet = `<div class="m3d" id="ifc3d"></div>`;
      side = `<div id="ifcside"></div>`;
    } else {
      tools = `<div class="seg" id="b3f">${[["0", tr("EG")], ["1", tr("bis 1.OG")], ["2", tr("bis 2.OG")], ["3", tr("mit Dach")]].map(x => `<button data-u="${x[0]}" class="${st.upto == x[0] ? "on" : ""}">${x[1]}</button>`).join("")}</div><label class="sw">${tr("Geschosse auseinanderziehen")} <input type="range" id="bexp" min="0" max="6" step="0.2" value="${st.expl}"></label><label class="sw"><input type="checkbox" id="b3c" ${st.col3 ? "checked" : ""}> ${tr("BKP-Farben")}</label><span class="muted" style="font-size:12px">${tr("Ziehen = drehen · Mausrad = zoomen")}</span>`;
      sheet = `<div class="m3d" id="m3d"></div>`;
      side = `<h3>${tr("Modell")}</h3><p class="sub">${tr("vereinfachtes IFC-Abbild")}</p><div class="info"><span>${tr("Format")}</span><b>${tr("IFC 4 (Ableitung)")}</b><span>${tr("Geschosse")}</span><b>${tr("3 + Dach")}</b><span>${tr("Bauteile")}</span><b>${tr("Wände, Öffnungen, Böden, Ausstattung")}</b><span>${tr("Farben")}</span><b>${tr("nach BKP-Paket")}</b></div>`;
    }
    const html = explain(tr("Gebäudemodell."), tr("Pläne, Schnitte, Ansichten und Details werden aus einem einzigen Modell abgeleitet. Jede Farbe ist ein Beschaffungspaket nach BKP: ein Klick auf die Legende öffnet die zugehörige Ausschreibung. <b>Fiktive Beispielplanung, nicht für die Ausführung.</b>")) +
      `<div class="tools"><div class="seg" id="btab">${tabs.map(x => `<button data-t="${x[0]}" class="${BM.tab === x[0] ? "on" : ""}">${x[1]}</button>`).join("")}</div><span class="sp" style="flex:1"></span>${tools}</div>
      <div class="grid" style="grid-template-columns:1fr ${BM.tab === "ifc" ? 360 : 300}px;align-items:start"><div>${sheet}${BM.tab !== "det" && BM.tab !== "ifc" ? legend : ""}</div><div class="card">${side}</div></div>`;
    return { title: t("nav_bim"), crumb: BM.tab === "ifc" ? tr("Eigenes IFC-Modell") : tr("IFC-Referenzgebäude · fiktiv"), html, mount() {
      if (BM.tab === "ifc" && window.VIFC) window.VIFC.mount($("#ifc3d"), $("#ifcside"));
      if (BM.tab === "3d") requestAnimationFrame(() => { const h = $("#m3d"); if (!window.THREE) { h.innerHTML = `<p style="padding:20px">${tr("3D braucht WebGL.")}</p>`; return; } const R = VB.init3d(h); if (R) { VB.place3d(); if (!document.body.classList.contains("shot")) { const spin = () => { if (!$("#m3d") || !VB.R3) return; if (VB.R3.spin < 220) { VB.R3.yaw += 0.004; VB.R3.spin++; VB.draw3d(); requestAnimationFrame(spin); } }; spin(); } } });
    } };
  }

  /* ---------- KPI & Governance ---------- */
  function vKpi() {
    const pf = VE.portfolio(), S = VE.state;
    const saved = pf.lv.reduce((a, l) => a + VE.MAN[l] - VE.AGT[l], 0);
    const stb = pf.st.map((s, i) => `<i style="width:${s.n / pf.n * 100}%;background:${SC[i]};display:inline-block;height:100%;border-right:2px solid var(--s1)" data-tip="${tr("Stufe {s}: {n} Pakete · {v}", { s: VE.STUFE[i], n: s.n, v: VE.chfk(s.v) })}"></i>`).join("");
    const html = explain(tr("Governance zum Ausprobieren."), tr("Schwellenwerte und Eskalationsregeln lassen sich hier live verändern. So wird sichtbar, wie viel Autonomie das Unternehmen den Agenten gibt und was das für Tempo und Kontrolle bedeutet.")) +
      `<div class="grid g4" style="margin-bottom:18px">${kpiCard(tr("Autonome Vergaben"), pf.st[0].n + " / " + pf.n, tr("{v} Volumen", { v: VE.chfk(pf.st[0].v) }))}${kpiCard(tr("Ø Durchlaufzeit"), tr("{n} Tage", { n: pf.da.toFixed(1).replace(".", DZ()) }), `${tr("manuell {n} Tage", { n: pf.dm.toFixed(1).replace(".", DZ()) })} · <b class="up">−${Math.round((1 - pf.da / pf.dm) * 100)} %</b>`)}${kpiCard(tr("Eingesparte Arbeitstage"), Math.round(saved), tr("über alle {n} Vergaben (Annahme)", { n: pf.n }))}${kpiCard(tr("Freigabeschritte"), pf.frei, tr("Summe der Eskalationsstufen"))}</div>
      <div class="grid g2"><div class="card"><h3>${tr("Regeln & Schwellen")}</h3><p class="sub">${tr("Änderungen wirken sofort auf alle Pakete")}</p>
        <div class="brow" style="grid-template-columns:200px 1fr 110px"><span>${tr("Stufe A (autonom) bis")}</span><input type="range" id="ga" min="5000" max="100000" step="5000" value="${S.A}"><b class="r">${VE.chf(S.A)}</b></div>
        <div class="brow" style="grid-template-columns:200px 1fr 110px;margin-top:10px"><span>${tr("Stufe B (Einkaufsleitung) bis")}</span><input type="range" id="gb" min="50000" max="400000" step="10000" value="${S.B}"><b class="r">${VE.chf(S.B)}</b></div>
        <div style="margin-top:16px">${VE.REGELN.map(r => `<label class="chk" style="cursor:pointer"><input type="checkbox" data-rule="${r.id}" ${S.regeln[r.id] ? "checked" : ""}><div><b>${r.t}</b><br><span class="muted">${tr("eskaliert mindestens auf Stufe B")}</span></div></label>`).join("")}</div>
        <button class="btn sm" id="greset" style="margin-top:12px">${tr("Standard wiederherstellen")}</button></div>
       <div class="card"><h3>${tr("Verteilung der Freigaben")}</h3><p class="sub">${tr("Anzahl Pakete je Stufe")}</p><div style="height:26px;border-radius:8px;overflow:hidden;background:var(--s3);display:flex">${stb}</div>
        <div class="legend">${pf.st.map((s, i) => `<span><i style="background:${SC[i]}"></i>${tr("Stufe {s}", { s: VE.STUFE[i] })} · ${tr("{n} Pakete", { n: s.n })} · ${VE.chfk(s.v)}</span>`).join("")}</div>
        <h3 style="margin-top:22px">${tr("Arbeitstage je Stufe")}</h3><p class="sub">${tr("manuell gegenüber mit Agenten (Annahmen Kapitel 3.4)")}</p><div class="bars">${[0, 1, 2].map(i => `<div class="brow"><span>${STF(i)} · ${tr("manuell")}</span><div class="btrack"><i style="width:${VE.MAN[i] / 30 * 100}%;background:var(--ink3)"></i></div><b class="r">${tr("{n} T.", { n: VE.MAN[i] })}</b></div><div class="brow"><span>${STF(i)} · ${tr("Agent")}</span><div class="btrack"><i style="width:${VE.AGT[i] / 30 * 100}%;background:${SC[i]}"></i></div><b class="r">${tr("{n} T.", { n: String(VE.AGT[i]).replace(".", DZ()) })}</b></div>`).join("")}</div>
        <h3 style="margin-top:22px">${tr("Akzeptanz durch Gestaltung")}</h3><div class="feed">${[["eye", "Transparenz", "Jede Empfehlung mit Begründung und Quellen"], ["person", "Kontrolle", "Mensch entscheidet ab klaren Schwellen"], ["audit", "Nachvollziehbarkeit", "Lückenloses Prüfprotokoll je Vergabe"], ["lock", "Datenhoheit", "Datenhaltung in der Schweiz oder lokal als Desktop-App"]].map(x => `<div class="it"><div class="dot">${VI(x[0])}</div><div><b>${tr(x[1])}</b><small>${tr(x[2])}</small></div></div>`).join("")}</div></div></div>`;
    return { title: t("nav_kpi"), html, mount() {
      const upd = () => { VE.clear(); window.VAPP.render(); };
      $("#ga").addEventListener("change", e => { S.A = +e.target.value; upd(); });
      $("#gb").addEventListener("change", e => { S.B = +e.target.value; upd(); });
      $$("[data-rule]").forEach(c => c.addEventListener("change", () => { S.regeln[c.dataset.rule] = c.checked; upd(); }));
      $("#greset").onclick = () => { S.A = VD.schwellen.A; S.B = VD.schwellen.B; for (const k in S.regeln) S.regeln[k] = true; upd(); };
    } };
  }

  /* ---------- Daten & Import ---------- */
  function vData() {
    const inf = window.VSTORE.info();
    const tplB = "Firma;Ort;Kanton;Land;BKP;Praequalifiziert;Bewertung;ISO;Nachhaltigkeit;Neu\nMuster AG;Zürich;ZH;CH;281 282;ja;4,5;ja;A;nein\n";
    const tplL = "BKP;Text;Menge;Einheit;Gewicht\n281;Vinyl-Designbelag verklebt;1640;m²;70\n281;Sockelleisten;1900;m;10\n";
    const html = explain(tr("Eigene Daten einspielen."), tr("Bieterlisten und Leistungsverzeichnisse lassen sich als CSV (Excel: „Speichern unter… CSV“) hineinziehen. Die App erkennt die Spalten selbst und rechnet sofort mit den neuen Daten. Die Daten bleiben lokal auf diesem Gerät.")) +
      `<div class="grid g2"><div class="card"><h3>${tr("Bieterliste")}</h3><p class="sub">${tr("Aktiv")}: ${inf.bieter ? tr("{n} importierte Bieter", { n: inf.bieter }) : tr("Platzhalter ({n} fiktive Bieter)", { n: VD.BIETER.length })}</p><div class="drop" data-kind="bieter">${tr("CSV hier ablegen oder")} <label class="btn sm" style="display:inline-flex">${tr("Datei wählen")}<input type="file" accept=".csv,.txt" hidden data-kind="bieter"></label></div><p class="foot-note">${tr("Spalten: Firma, Ort, Kanton, Land, BKP (mehrere mit Leerzeichen), Praequalifiziert, Bewertung, ISO, Nachhaltigkeit, Neu")} · <a href="#" data-tpl="b">${tr("Vorlage herunterladen")}</a></p></div>
      <div class="card"><h3>${tr("Leistungsverzeichnisse")}</h3><p class="sub">${tr("Aktiv")}: ${inf.lv ? tr("{n} BKP mit eigenem LV", { n: inf.lv }) : tr("Beispiel-LV für alle {n} BKP", { n: P().length })}</p><div class="drop" data-kind="lv">${tr("CSV hier ablegen oder")} <label class="btn sm" style="display:inline-flex">${tr("Datei wählen")}<input type="file" accept=".csv,.txt" hidden data-kind="lv"></label></div><p class="foot-note">${tr("Spalten: BKP, Text, Menge, Einheit, Gewicht (Kostenanteil)")} · <a href="#" data-tpl="l">${tr("Vorlage herunterladen")}</a></p></div></div>
      <div class="card" style="margin-top:18px"><div class="hd"><div><h3>${tr("BKP-Struktur im Projekt")}</h3><p class="sub">${tr("Baukostenplan SN 506 500 (Vergabeeinheiten), {n} Arbeitsgattungen", { n: P().length })}</p></div>${window.VSTORE.reset ? `<button class="btn sm bad" id="dreset">${tr("Importe zurücksetzen")}</button>` : ""}</div>
      <div class="grid g3">${[["1", tr("Vorbereitungsarbeiten")], ["2", tr("Gebäude")], ["9", tr("Ausstattung")]].map(g => `<div><b>${tr("BKP {k}", { k: g[0] })} · ${g[1]}</b><table><tbody>${P().filter(p => p.k[0] === g[0]).map(p => `<tr class="click" data-open="${p.k}"><td><b>${p.k}</b></td><td>${esc(p.n)}</td></tr>`).join("")}</tbody></table></div>`).join("")}</div></div>
      <p class="foot-note" id="dmsg"></p>`;
    return { title: t("nav_data"), html, mount() {
      const handle = (kind, file) => { const r = new FileReader(); r.onload = async () => { const m = $("#dmsg"); m.textContent = tr("Wird importiert …"); try { const n = await window.VSTORE.importDatei(kind, r.result, file.name); VE.clear(); window.VAPP.render(); $("#dmsg").textContent = kind === "bieter" ? tr("{n} Bieter importiert.", { n }) : tr("{n} BKP-Leistungsverzeichnisse importiert.", { n }); } catch (e) { m.textContent = tr("Import fehlgeschlagen: {e}", { e: trx(e.message) }); } }; r.readAsText(file, "utf-8"); };
      $$(".drop").forEach(d => { d.addEventListener("dragover", e => { e.preventDefault(); d.classList.add("hover"); }); d.addEventListener("dragleave", () => d.classList.remove("hover")); d.addEventListener("drop", e => { e.preventDefault(); d.classList.remove("hover"); if (e.dataTransfer.files[0]) handle(d.dataset.kind, e.dataTransfer.files[0]); }); });
      $$("input[type=file]").forEach(i => i.addEventListener("change", () => i.files[0] && handle(i.dataset.kind, i.files[0])));
      $$("[data-tpl]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); const b = new Blob(["﻿" + (a.dataset.tpl === "b" ? tplB : tplL)], { type: "text/csv" }); const u = URL.createObjectURL(b); const l = document.createElement("a"); l.href = u; l.download = a.dataset.tpl === "b" ? tr("Vorlage_Bieterliste.csv") : tr("Vorlage_LV.csv"); l.click(); }));
      if ($("#dreset")) $("#dreset").onclick = () => { window.VSTORE.reset(); VE.clear(); window.VAPP.render(); };
    } };
  }

  window.VVIEWS = { NAV, ico, home: vHome, flow: vFlow, port: vPort, bieter: vBieter, bim: vBim, kpi: vKpi, data: vData, runAgents, decide, BM, PF, F };
})();
