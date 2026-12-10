/* Voss AI Cockpit: Ansichten */
(function () {
  const VD = window.VD, VE = window.VE, VB = window.VB, t = k => window.I18N.t(k);
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const P = () => VD.P;
  const pk = k => VD.P.find(p => p.k === k);
  const stTag = l => `<span class="tag ${VE.STUFE[l]}">Stufe ${VE.STUFE[l]}</span>`;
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
    let s = `<div class="gantt"><div class="row" style="height:18px"><div></div><div class="lane" style="border:0">${[1, 6, 11, 16, 21, 26, 31, 36].map(k => `<span style="position:absolute;left:${X(k)};font-size:10.5px;color:var(--ink3)">KW ${k}</span>`).join("")}</div></div>`;
    list.forEach(p => { const b = VE.bestellKW(p), l = VE.level(p).l;
      s += `<div class="row" data-tip="BKP ${p.k} ${esc(p.n)}<br>Bestellung KW ${b} · Lieferzeit ${p.lz} Wo. · Montage ab KW ${p.mk}<br>Freigabe Stufe ${VE.STUFE[l]}"><div class="nw" style="overflow:hidden;text-overflow:ellipsis;color:var(--ink2)"><b style="color:var(--ink)">${p.k}</b> ${esc(p.n)}</div><div class="lane"><i class="bar2" style="left:${X(b)};width:calc(${X(p.mk)} - ${X(b)})"></i><i class="bar1" style="left:${X(b)};width:calc(${X(b + 1)} - ${X(b)});background:${SC[l]}"></i><i class="bar1" style="left:${X(p.mk)};width:6px;background:var(--ink3)"></i></div></div>`; });
    s += `<i class="now" style="left:calc(190px + (100% - 190px) * ${(now - kmin) / (kmax - kmin)})"></i></div>`;
    return s;
  }

  /* ---------- Übersicht ---------- */
  const FEED = [];
  function feedItem() {
    const p = P()[Math.floor(Math.random() * P().length)], l = VE.level(p).l, B = VE.bieterFuer(p.k);
    const T = [
      ["bim", "BIM-Agent", `Mengen für BKP ${p.k} aus ${p.src} extrahiert: ${p.q}`],
      ["lv", "LV-Agent", `Leistungsverzeichnis BKP ${p.k} „${p.n}“ erstellt (${(VD.LV[p.k] || []).length} Positionen)`],
      ["src", "Sourcing-Agent", `${B.length} Bieter für BKP ${p.k} angefragt, ${B.filter(b => b.praeq).length} präqualifiziert`],
      ["ana", "Analyse-Agent", `Angebote BKP ${p.k} verglichen: Bestbieter ${VE.pct((p.o / p.b - 1) * 100)} zum Budget`],
      ["com", "Compliance-Agent", l ? `BKP ${p.k} braucht Freigabe Stufe ${VE.STUFE[l]} (${VE.level(p).f.map(f => VE.REGELN.find(r => r.id === f).kurz).join(", ") || "Wertgrenze"})` : `BKP ${p.k} innerhalb der Autonomiegrenze, Vergabe protokolliert`],
      ["log", "Logistik-Agent", `Bestellfenster BKP ${p.k}: spätestens KW ${VE.bestellKW(p)} bestellen (Lieferzeit ${p.lz} Wo.)`]
    ][Math.floor(Math.random() * 6)];
    FEED.unshift({ ic: T[0], a: T[1], m: T[2], ts: new Date() }); FEED.length = Math.min(FEED.length, 12);
  }
  const feedHTML = () => FEED.map(f => `<div class="it"><div class="dot">${VI(f.ic)}</div><div><b>${f.a}</b> · <span class="muted">${f.ts.toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span><small>${esc(f.m)}</small></div></div>`).join("");

  function vHome() {
    const pf = VE.portfolio();
    const parts = pf.st.map((s, i) => ({ v: s.n, c: SC[i], tip: `Stufe ${VE.STUFE[i]}: ${s.n} Pakete, ${VE.chfk(s.v)}` }));
    if (!FEED.length) for (let i = 0; i < 7; i++) feedItem();
    const html = `
    <div class="hero">
      <div class="card big">
        <span class="tag">Projekt · ${esc(VD.projekt.name)} · fiktiv</span>
        <h2>Beschaffung, die <span>selbst vorarbeitet</span>.<br>Entscheiden, wo es zählt.</h2>
        <p>${pf.n} Gewerke nach BKP, ${VE.bieterFuer ? VD.BIETER.length : ""} Bieter, ein Gebäudemodell. Sechs KI-Agenten lesen die Mengen aus dem IFC-Modell, schreiben Leistungsverzeichnisse, holen Angebote ein und prüfen sie. Freigegeben wird nach klaren Regeln: kleine Routinekäufe autonom, alles Wesentliche durch Menschen.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn pri" data-go="flow">▶ Geführten Ablauf zeigen</button><button class="btn" data-go="bim">Gebäudemodell öffnen</button><button class="btn" data-go="port">Alle 30 Pakete</button></div>
      </div>
      <div class="card"><div class="hd"><div><h3>${t("autonomy")}</h3><p class="sub">Wer entscheidet über die ${pf.n} Vergaben?</p></div></div>
        <div style="display:flex;align-items:center;gap:18px">${donut(parts, 170, pf.st[0].n + " / " + pf.n, "autonom")}
        <div style="flex:1">${pf.st.map((s, i) => `<div style="display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px dashed var(--line)"><i style="width:10px;height:10px;border-radius:3px;background:${SC[i]}"></i><div style="flex:1"><b>Stufe ${VE.STUFE[i]}</b> <span class="muted">· ${VE.STUFE_TXT[i]}</span></div><b>${s.n}</b></div>`).join("")}
        <p class="foot-note">Der Nutzen liegt in der Vorbereitung: ${pf.vorb} Pakete bereitet der Agent entscheidungsreif vor.</p></div></div>
      </div>
    </div>
    <div class="grid g4" style="margin-bottom:18px">
      ${kpiCard(t("budget"), VE.chfk(pf.tb), `${pf.n} BKP-Pakete · ${VD.projekt.whg} Apartments`)}
      ${kpiCard(t("offers") + " (Bestbieter)", VE.chfk(pf.to), `<b class="${pf.abw > 0 ? "dn" : "up"}">${VE.pct(pf.abw)}</b> zum Budget`)}
      ${kpiCard(t("lead"), pf.da.toFixed(1).replace(".", ",") + " Tage", `statt <b class="dn">${pf.dm.toFixed(1).replace(".", ",")} Tage</b> manuell (Annahme)`, "Annahmen Kapitel 3.4: manuell 12/21/30 Arbeitstage, mit Agent 1,5/4/7 je Stufe A/B/C")}
      ${kpiCard("Menschliche Freigaben", pf.n - pf.st[0].n, `${pf.st[2].n} davon durch die Geschäftsleitung`)}
    </div>
    <div class="grid g21">
      <div class="card"><div class="hd"><div><h3>Bestellfenster 2027</h3><p class="sub">Farbiger Punkt = späteste Bestellung (Farbe = Freigabestufe), Balken = Lieferzeit + Puffer, grauer Strich = Montagebeginn. Rosa Linie = heute in der Demo.</p></div>
        <div class="legend" style="margin:0">${["A", "B", "C"].map((s, i) => `<span><i style="background:${SC[i]}"></i>Stufe ${s}</span>`).join("")}</div></div>
        ${gantt(P().slice().sort((a, b) => VE.bestellKW(a) - VE.bestellKW(b)), 6)}</div>
      <div class="card"><div class="hd"><div><h3><span class="pulse"></span>Agenten live</h3><p class="sub">Was die Agenten gerade tun (Simulation)</p></div></div><div class="feed" id="feed">${feedHTML()}</div></div>
    </div>`;
    return { title: t("nav_home"), html, mount() { const iv = setInterval(() => { if (!$("#feed")) return clearInterval(iv); feedItem(); $("#feed").innerHTML = feedHTML(); }, 2600); return () => clearInterval(iv); } };
  }

  /* ---------- Geführter Ablauf ---------- */
  const F = window.VFLOW = { step: 0, k: "281", ran: {}, dec: {}, timer: null };
  const AG = [
    { id: "bim", ic: "bim", n: "BIM-Agent", d: "liest Mengen aus dem IFC-Modell" },
    { id: "lv", ic: "lv", n: "LV-Agent", d: "schreibt das Leistungsverzeichnis" },
    { id: "src", ic: "src", n: "Sourcing-Agent", d: "wählt und fragt Bieter an" },
    { id: "ana", ic: "ana", n: "Analyse-Agent", d: "vergleicht und prüft Angebote" },
    { id: "neg", ic: "neg", n: "Verhandlungs-Agent", d: "verhandelt Termine und Preise" },
    { id: "com", ic: "com", n: "Compliance-Agent", d: "prüft Regeln und Freigabestufe" }
  ];
  function agentLines(p, m, R) {
    const B = m.bid, w = B[R[0].i], fl = B.flatMap(b => b.flags.map(f => b.name + ": " + f.t));
    const lv = VE.level(p);
    return {
      bim: [`IFC geladen: Referenzgebäude, ${VB.M.L} × ${VB.M.D} m, 3 Geschosse`, `Elemente gefiltert: ${p.src}`, `Menge übernommen: ${p.q}`],
      lv: [`${m.pos.length} Positionen nach NPK-Struktur erzeugt`, `Kostenvoranschlag ${VE.chf(m.kv)} aus Kennwerten`, `Leistungsbeschrieb an Mengen gekoppelt`],
      src: [`${VE.bieterFuer(p.k).length} Bieter in Bieterliste für BKP ${p.k}`, `${B.length} angefragt, Frist 10 Arbeitstage`, `${B.length} Angebote erhalten und eingelesen`],
      ana: [`Preisspiegel erstellt (${B.length} × ${m.pos.length} Einheitspreise)`, ...(fl.length ? fl.map(x => "⚠ " + x) : ["Keine Auffälligkeiten"]), `Bestbieter nach Punkten: ${w.name}`],
      neg: p.kr === "Strategisch" ? ["Strategisches Gut: Verhandlung durch Menschen", "Verhandlungsmappe mit Argumenten vorbereitet"] : p.kr === "Engpass" ? [`Termin bestätigt: Lieferung bis KW ${p.mk - 1}`, "Preisverhandlung bleibt beim Menschen"] : p.kr === "Routine" ? ["Katalogpreis, keine Verhandlung nötig"] : ["Runde 1: Skonto 2 % angefragt", `Runde 2: Nachlass auf Bestbieter ${VE.chf(w.total * 0.015)}`],
      com: [`Wertgrenze: ${VE.chf(p.o)} → ${p.o <= VE.state.A ? "unter" : "über"} ${VE.chf(VE.state.A)}`, ...(lv.f.length ? lv.f.map(f => "Regel ausgelöst: " + VE.REGELN.find(r => r.id === f).t) : ["Keine Eskalationsregel ausgelöst"]), `Freigabe Stufe ${VE.STUFE[lv.l]}: ${VE.STUFE_WER[lv.l]}`]
    };
  }
  function bidTable(m, R) {
    const fehlt = (b, j) => (b.fehlend ? b.fehlend.includes(j) : b.missing === j);
    const win = R[0].i, mins = m.pos.map((x, j) => Math.min(...m.bid.filter(b => !fehlt(b, j)).map(b => b.ep[j])));
    return `<div class="tbl"><table><thead><tr><th>Pos.</th><th>Beschrieb</th><th class="r">Menge</th><th>Einh.</th><th class="r">KV EP</th>${m.bid.map((b, i) => `<th class="r ${i === win ? "win" : ""}">${esc(b.name)}</th>`).join("")}</tr></thead><tbody>
      ${m.pos.map((x, j) => `<tr><td class="muted">${x.nr}</td><td>${esc(x.t)}</td><td class="r">${x.q.toLocaleString("de-CH")}</td><td>${x.u}</td><td class="r muted">${VE.n2(x.kv)}</td>${m.bid.map((b, i) => { const fl = b.flags.find(f => f.j === j); return fehlt(b, j) ? `<td class="r flag" data-tip="${esc(fl ? fl.t : "Position nicht angeboten")}">fehlt</td>` : `<td class="r ${i === win ? "win" : ""} ${b.ep[j] === mins[j] ? "min" : ""} ${fl ? "flag" : ""}" ${fl ? `data-tip="${esc(fl.t)}"` : ""}>${VE.n2(b.ep[j])}${fl ? " ⚠" : ""}</td>`; }).join("")}</tr>`).join("")}
      <tr class="sum"><td></td><td>Total netto</td><td></td><td></td><td class="r">${VE.chf(m.kv).replace("CHF ", "")}</td>${m.bid.map((b, i) => `<td class="r ${i === win ? "win" : ""}">${Math.round(b.total).toLocaleString("de-CH")}</td>`).join("")}</tr>
      <tr><td></td><td class="muted">Abweichung zum Kostenvoranschlag</td><td></td><td></td><td></td>${m.bid.map(b => { const d = (b.total / m.kv - 1) * 100; return `<td class="r" style="color:${d > 0 ? "var(--bad)" : "var(--ok)"}">${VE.pct(d)}</td>`; }).join("")}</tr>
      <tr><td></td><td class="muted">Punkte (Preis 60 · Termin 20 · Qualität 15 · Nachh. 5)</td><td></td><td></td><td></td>${m.bid.map((b, i) => { const x = R.find(r => r.i === i); return `<td class="r ${i === win ? "win" : ""}"><b>${x.s.toFixed(2).replace(".", ",")}</b>${i === win ? " 🏆" : ""}</td>`; }).join("")}</tr></tbody></table></div>`;
  }
  function vFlow() {
    const p = pk(F.k), m = VE.vergleich(F.k), R = VE.bewertung(m), lv = VE.level(p), w = m.bid[R[0].i];
    const steps = [["s1", "s1s"], ["s2", "s2s"], ["s3", "s3s"], ["s4", "s4s"]];
    let body = "";
    if (F.step === 0) {
      body = explain("Schritt 1 · Was wird gebraucht?", `Der Bedarf entsteht direkt aus dem digitalen Gebäudemodell (IFC). Der BIM-Agent zählt und misst, statt dass jemand Pläne abmisst. Gewählt: <b>BKP ${p.k} ${esc(p.n)}</b>.`) +
        `<div class="grid g21"><div class="card"><div class="hd"><div><h3>Bedarf aus dem Gebäudemodell · 1.OG</h3><p class="sub">Farbig: betroffene Bauteile und Flächen. Quelle: ${esc(p.src)}</p></div><select class="sel" id="fk">${P().map(x => `<option value="${x.k}" ${x.k === F.k ? "selected" : ""}>BKP ${x.k} · ${esc(x.n)}</option>`).join("")}</select></div>
         <div class="sheet"><svg viewBox="${VB.planVB()}">${(VB.st.floor = 1, VB.planSVG(1))}</svg></div></div>
         <div class="card"><h3>Steckbrief</h3><p class="sub">vom Agenten vorbelegt</p><div class="info">
          <span>Umfang</span><b>${esc(p.q)}</b><span>Art</span><b>${VE.ART[p.a]}</b><span>Beschaffungsmuster</span><b>${VE.MUSTER[p.kr]}</b>
          <span>Kraljic</span><b>${p.kr}</b><span>Budget (KV)</span><b>${VE.chf(p.b)}</b><span>Bestellen bis</span><b>KW ${VE.bestellKW(p)} / 2027</b><span>Montage ab</span><b>KW ${p.mk} / 2027</b>
          <span>Bieter in Liste</span><b>${VE.bieterFuer(p.k).length}</b><span>Freigabe (Prognose)</span><b>${stTag(lv.l)}</b></div>
          <h3 style="margin-top:18px">Leistungsverzeichnis (Entwurf)</h3><table><tbody>${m.pos.map(x => `<tr><td class="muted">${x.nr}</td><td>${esc(x.t)}</td><td class="r nw">${x.q.toLocaleString("de-CH")} ${x.u}</td></tr>`).join("")}</tbody></table>
          <div style="margin-top:16px;display:flex;justify-content:flex-end"><button class="btn pri" data-step="1">Agenten starten →</button></div></div></div>`;
    } else if (F.step === 1) {
      const done = F.ran[F.k];
      body = explain("Schritt 2 · Die Agenten arbeiten.", "Sechs spezialisierte Agenten übernehmen die Routinearbeit: Leistungsverzeichnis, Bieterwahl, Preisspiegel, Plausibilitätsprüfung und Regelprüfung. Alles wird protokolliert und ist nachvollziehbar.") +
        `<div class="grid g21" style="margin-bottom:18px;align-items:start"><div class="agents">${AG.map(a => `<div class="agent ${done ? "ok" : ""}" id="ag-${a.id}"><div class="t"><div class="av">${VI(a.ic)}</div><div><b>${a.n}</b><small>${a.d}</small></div><span class="st">${done ? "fertig" : "wartet"}</span></div><div class="pg"><i style="width:${done ? 100 : 0}%"></i></div><div class="out">${done ? esc(agentLines(p, m, R)[a.id].slice(-1)[0]) : ""}</div></div>`).join("")}</div>
         <div class="card"><h3>Zeit für diese Vergabe</h3><p class="sub">Agent (Simulation, beschleunigt) gegenüber manuellem Prozess</p>
          <div class="cmp"><div class="box ai"><small class="muted">mit Agenten</small><div class="num" id="tAI">${done ? VE.AGT[lv.l].toString().replace(".", ",") : "0"}</div><small>Arbeitstage</small></div><div class="box"><small class="muted">manuell</small><div class="num">${VE.MAN[lv.l]}</div><small>Arbeitstage</small></div></div>
          <div class="log" id="log" style="margin-top:14px">${done ? F.log || Object.entries(agentLines(p, m, R)).flatMap(([id, ls]) => ls.map(l => `<div><span class="ts">[${AG.find(a => a.id === id).n}]</span> <span class="${l.startsWith("⚠") || l.startsWith("Regel") ? "w" : ""}">${esc(l)}</span></div>`)).join("") : '<span class="ts">bereit …</span>'}</div>
          <div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end">${done ? `<button class="btn" id="rerun">↻ Nochmals abspielen</button><button class="btn pri" data-step="2">Zur Freigabe →</button>` : `<button class="btn pri" id="run">▶ Agenten starten</button>`}</div></div></div>
        <div class="card" id="bids" style="${done ? "" : "display:none"}"><div class="hd"><div><h3>Preisspiegel BKP ${p.k}</h3><p class="sub">Grün = tiefster Einheitspreis, ⚠ = Auffälligkeit (Maus darüber für Begründung)</p></div><span class="tag okk">Bestbieter: ${esc(w.name)}</span></div>${bidTable(m, R)}</div>`;
    } else if (F.step === 2) {
      const d = F.dec[F.k];
      const sav = m.kv - w.total;
      body = explain("Schritt 3 · Der Mensch entscheidet.", `Die Regeln legen fest, wer freigibt. Für dieses Paket gilt <b>Stufe ${VE.STUFE[lv.l]}: ${VE.STUFE_WER[lv.l]}</b>. Der Agent liefert eine begründete Empfehlung; entschieden wird mit einem Klick, alles landet im Prüfprotokoll.`) +
        `<div class="decision"><div class="reco"><span class="tag okk">Empfehlung des Agenten</span><div class="big">${esc(w.name)}</div><div class="muted">${esc(w.b.ort)} · Bewertung ${w.b.rating.toFixed(1).replace(".", ",")} / 5 · ${w.b.praeq ? "präqualifiziert" : "nicht präqualifiziert"}</div>
          <div class="grid g3" style="margin:18px 0">${kpiCard("Vergabesumme", VE.chf(w.total), `<b class="${sav >= 0 ? "up" : "dn"}">${VE.pct(-sav / m.kv * 100)}</b> zum Budget`)}${kpiCard("Punkte", R[0].s.toFixed(2).replace(".", ","), "von 5,00 · Rang 1 von " + m.bid.length)}${kpiCard("Bestellen bis", "KW " + VE.bestellKW(p), "Lieferzeit " + p.lz + " Wochen")}</div>
          <b>Begründung</b><p class="muted" style="margin:6px 0 16px">Bestes Verhältnis aus Preis, Termin und Qualität. ${m.bid.some(b => b.flags.length) ? "Auffällige Angebote wurden markiert und nicht bevorzugt. " : ""}Mengen stimmen mit dem Gebäudemodell überein.</p>
          ${(() => { const r2 = R[1], gap = r2 ? R[0].s - r2.s : 1, wf = w.flags.length, conf = Math.max(35, Math.min(96, Math.round(62 + gap * 70 - wf * 15))), stufe = conf >= 80 ? "hoch" : conf >= 60 ? "mittel" : "tief";
            return `<div class="quellen"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><b>Quellen dieser Empfehlung</b><span class="conf" data-tip="Abstand zum zweitplatzierten Angebot und Auffälligkeiten beim Bestbieter">Sicherheit ${stufe}<span class="m"><i style="width:${conf}%"></i></span>${conf} %</span></div><ol>
              <li>Preisspiegel BKP ${p.k}: ${m.bid.length} Angebote × ${m.pos.length} LV-Positionen, Kostenvoranschlag ${VE.chf(m.kv)}</li>
              <li>Bewertung nach Preis 60 · Termin 20 · Qualität 15 · Nachhaltigkeit 5: ${R[0].s.toFixed(2).replace(".", ",")} Punkte${r2 ? `, Abstand zu Rang 2 (${esc(m.bid[r2.i].name)}) ${gap.toFixed(2).replace(".", ",")}` : ""}</li>
              <li>Bieterliste: ${esc(w.name)}, Bewertung ${w.b.rating.toFixed(1).replace(".", ",")} / 5, ${w.b.praeq ? "präqualifiziert" : "nicht präqualifiziert"}${wf ? `, ${wf} Auffälligkeit(en) im Angebot` : ", keine Auffälligkeiten"}</li>
              <li>Mengen aus dem Gebäudemodell: ${esc(p.src)} (${esc(p.q)})</li>
              <li>Regelwerk: Stufe ${VE.STUFE[lv.l]} (${lv.f.length ? lv.f.map(f => VE.REGELN.find(r => r.id === f).kurz).join(", ") : "Wertgrenze"})</li></ol></div>`; })()}
          ${d ? `<div class="stamp">✓ ${d.txt}</div><ul class="audit">${d.log.map(x => `<li>${x}</li>`).join("")}</ul><div style="margin-top:14px;text-align:right"><button class="btn pri" data-step="3">Wirkung ansehen →</button></div>`
            : `<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn ok" id="approve">✓ ${lv.l ? "Freigeben" : "Autonome Vergabe bestätigen"}</button><button class="btn" id="nego">↺ Nachverhandeln</button><button class="btn bad" id="reject">✕ Ablehnen</button></div>`}</div>
         <div class="card"><h3>Regelprüfung</h3><p class="sub">Warum diese Freigabestufe?</p>
          <div class="chk"><div class="ic ${p.o > VE.state.A ? "y" : "n"}">${p.o > VE.state.A ? "!" : "✓"}</div><div><b>Wertgrenze</b><br><span class="muted">${VE.chf(p.o)} · Stufe A bis ${VE.chf(VE.state.A)}, B bis ${VE.chf(VE.state.B)}</span></div></div>
          ${VE.REGELN.map(r => { const on = lv.f.includes(r.id); return `<div class="chk"><div class="ic ${on ? "y" : "n"}">${on ? "!" : "✓"}</div><div><b>${r.t}</b><br><span class="muted">${on ? "ausgelöst → mindestens Stufe B" : "nicht ausgelöst"}</span></div></div>`; }).join("")}
          <div style="margin-top:14px;display:flex;align-items:center;gap:10px">Ergebnis: ${stTag(lv.l)} <span class="muted">${VE.STUFE_TXT[lv.l]}</span></div></div></div>`;
    } else {
      const pf = VE.portfolio(), saveD = VE.MAN[lv.l] - VE.AGT[lv.l];
      const rows = [["Durchlaufzeit (Arbeitstage)", VE.MAN[lv.l], VE.AGT[lv.l]], ["Portfolio Ø je Vergabe", +pf.dm.toFixed(1), +pf.da.toFixed(1)]];
      body = explain("Schritt 4 · Was hat es gebracht?", "Die Wirkung wird gemessen, nicht behauptet: Durchlaufzeit, Preis gegenüber Budget, Anteil autonomer Vergaben und lückenloses Protokoll. Aus jeder Entscheidung lernt das System für die nächste Vergabe.") +
        `<div class="grid g4" style="margin-bottom:18px">${kpiCard("Zeitgewinn dieses Paket", saveD.toString().replace(".", ",") + " Tage", `${VE.MAN[lv.l]} → ${VE.AGT[lv.l]} Arbeitstage`)}${kpiCard("Preis zum Budget", VE.pct((w.total / m.kv - 1) * 100), VE.chf(w.total))}${kpiCard("Freigabe", "Stufe " + VE.STUFE[lv.l], VE.STUFE_WER[lv.l])}${kpiCard("Protokoll", "100 %", "jeder Schritt nachvollziehbar")}</div>
         <div class="grid g2"><div class="card"><h3>Manuell gegenüber Agent</h3><p class="sub">Arbeitstage je Vergabe (Annahmen Kapitel 3.4)</p><div class="bars">${rows.map(r => `<div class="brow"><span>${r[0]}<br><small class="muted">manuell</small></span><div class="btrack"><i style="width:${r[1] / 30 * 100}%;background:var(--ink3)"></i></div><b class="r">${String(r[1]).replace(".", ",")} T.</b></div><div class="brow"><span><small class="muted">mit Agenten</small></span><div class="btrack"><i style="width:${r[2] / 30 * 100}%;background:var(--grad)"></i></div><b class="r">${String(r[2]).replace(".", ",")} T.</b></div>`).join("")}</div>
          <div class="legend"><span><i style="background:var(--ink3)"></i>manuell</span><span><i style="background:var(--acc)"></i>mit Agenten</span></div></div>
          <div class="card"><h3>Lerneffekt für die nächste Vergabe</h3><p class="sub">Was das System behält</p><div class="feed">
           ${[["star", "Lieferantenbewertung", `${esc(w.name)}: Termin- und Qualitätsbewertung nach Abnahme aktualisieren`], ["trend", "Kennwerte", `Einheitspreise BKP ${p.k} in die Kostendatenbank übernommen`], ["com", "Regeln", lv.l ? (lv.f.length ? "Ausgelöste Regeln dokumentiert, Schwellen bleiben unverändert" : "Freigabe nach Wertgrenze dokumentiert") : "Autonome Vergabe ohne Beanstandung, Vertrauen steigt"], ["compass", "Nächstes Paket", "Bestellfenster überwacht, Erinnerung 2 Wochen vor Frist"]].map(x => `<div class="it"><div class="dot">${VI(x[0])}</div><div><b>${x[1]}</b><small>${x[2]}</small></div></div>`).join("")}</div>
           <div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end"><button class="btn" id="nextpk">Nächstes Paket</button><button class="btn pri" data-go="kpi">Portfolio-KPI →</button></div></div></div>`;
    }
    const html = `<div class="stepper">${steps.map((s, i) => `<div class="step ${i === F.step ? "on" : ""} ${i < F.step ? "done" : ""}" data-step="${i}"><div class="n">${i < F.step ? "✓" : i + 1}</div><div><b>${t(s[0])}</b><small>${t(s[1])}</small></div><i class="bar"></i></div>`).join("")}</div>${body}`;
    return { title: t("nav_flow"), crumb: `BKP ${p.k} · ${p.n}`, html, mount() { if (F.step === 1 && F.auto && !F.ran[F.k]) setTimeout(() => runAgents(), 400); } };
  }
  function runAgents(cb) {
    const p = pk(F.k), m = VE.vergleich(F.k), R = VE.bewertung(m), lv = VE.level(p), L = agentLines(p, m, R);
    const log = $("#log"); if (!log) return; log.innerHTML = ""; let out = "";
    const btn = $("#run"); if (btn) btn.disabled = true;
    const add = (s, cls) => { const ts = new Date().toLocaleTimeString("de-CH"); out += `<div><span class="ts">${ts}</span> <span class="${cls || ""}">${esc(s)}</span></div>`; log.innerHTML = out; log.scrollTop = 1e6; };
    let i = 0; const speed = F.auto ? 1100 : 900;
    const next = () => {
      if (!$("#log")) return;
      if (i >= AG.length) { F.ran[F.k] = true; F.log = out; add("Alle Agenten fertig. Empfehlung bereit zur Freigabe.", "i"); setTimeout(() => { window.VAPP.render(); cb && cb(); }, 700); return; }
      const a = AG[i], el = $("#ag-" + a.id); el.classList.add("run"); el.querySelector(".st").textContent = "arbeitet";
      const lines = L[a.id]; let j = 0;
      const tick = () => {
        if (!$("#log")) return;
        if (j < lines.length) { add(`[${a.n}] ${lines[j]}`, lines[j].startsWith("⚠") || lines[j].startsWith("Regel") ? "w" : ""); el.querySelector(".out").textContent = lines[j]; el.querySelector(".pg i").style.width = ((j + 1) / lines.length * 100) + "%"; j++; setTimeout(tick, speed / lines.length); }
        else { el.classList.remove("run"); el.classList.add("ok"); el.querySelector(".st").textContent = "fertig"; $("#tAI").textContent = (VE.AGT[lv.l] * (i + 1) / AG.length).toFixed(1).replace(".", ","); i++; setTimeout(next, 150); }
      };
      tick();
    };
    next();
  }
  function decide(kind) {
    const p = pk(F.k), lv = VE.level(p), m = VE.vergleich(F.k), R = VE.bewertung(m), w = m.bid[R[0].i];
    const ts = new Date().toLocaleString("de-CH");
    const who = VE.STUFE_WER[lv.l];
    const txt = kind === "ok" ? (lv.l ? `Freigegeben durch ${who}` : "Autonom vergeben, protokolliert") : kind === "neg" ? "Zurück an Verhandlungs-Agent" : "Abgelehnt, Neuausschreibung";
    F.dec[F.k] = { kind, txt, log: [`${ts} · Empfehlung erstellt (Analyse-Agent)`, `${ts} · Regelprüfung Stufe ${VE.STUFE[lv.l]} (Compliance-Agent)`, `${ts} · ${txt}${kind === "ok" ? ": " + esc(w.name) + ", " + VE.chf(w.total) : ""}`] };
    window.VAPP.render();
  }

  /* ---------- Beschaffung (Portfolio) ---------- */
  const PF = { f: "all", q: "" };
  function vPort() {
    const rows = P().map(p => ({ p, lv: VE.level(p) })).filter(r => (PF.f === "all" || VE.STUFE[r.lv.l] === PF.f || r.p.kr === PF.f) && (!PF.q || (r.p.k + " " + r.p.n).toLowerCase().includes(PF.q.toLowerCase())));
    const quad = [["Strategisch", "M4 Partner", "hohes Risiko, hoher Wert"], ["Engpass", "M3 Versorgung", "hohes Risiko, tiefer Wert"], ["Hebel", "M2 Wettbewerb", "tiefes Risiko, hoher Wert"], ["Routine", "M1 Katalog", "tiefes Risiko, tiefer Wert"]];
    const quadOrder = [quad[1], quad[0], quad[3], quad[2]];
    const html = `<div class="grid g21" style="margin-bottom:18px"><div class="card"><div class="hd"><div><h3>Beschaffungsportfolio nach BKP</h3><p class="sub">Klick auf eine Zeile öffnet den geführten Ablauf für dieses Paket.</p></div>
      <input class="search" id="pq" placeholder="Suchen: BKP oder Gewerk" value="${esc(PF.q)}"><div class="seg" id="pf">${["all", "A", "B", "C"].map(x => `<button data-f="${x}" class="${PF.f === x ? "on" : ""}">${x === "all" ? "Alle" : "Stufe " + x}</button>`).join("")}</div></div>
      <div class="tbl" style="max-height:640px"><table><thead><tr><th>BKP</th><th>Gewerk</th><th>Art</th><th>Muster</th><th class="r">Budget</th><th class="r">Angebot</th><th class="r">Δ</th><th class="r">Bestellen</th><th>Freigabe</th></tr></thead><tbody>
      ${rows.map(({ p, lv }) => { const d = (p.o / p.b - 1) * 100; return `<tr class="click" data-open="${p.k}"><td><b>${p.k}</b></td><td>${esc(p.n)}<br><small class="muted">${esc(p.q)}</small></td><td>${p.a}</td><td><span class="nw"><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${KC[p.kr]};margin-right:6px"></i>${VE.MUSTER[p.kr]}</span></td><td class="r">${Math.round(p.b).toLocaleString("de-CH")}</td><td class="r">${Math.round(p.o).toLocaleString("de-CH")}</td><td class="r nw" style="color:${d > 0 ? "var(--bad)" : "var(--ok)"}">${VE.pct(d)}</td><td class="r nw">KW ${VE.bestellKW(p)}</td><td data-tip="${esc(lv.f.map(f => VE.REGELN.find(r => r.id === f).t).join("<br>") || "nur Wertgrenze")}">${stTag(lv.l)}</td></tr>`; }).join("")}</tbody></table></div>
      <p class="foot-note">${rows.length} von ${P().length} Paketen · Beträge in CHF netto · Art: L Lieferung, W Werkleistung, LW Lieferung mit Montage</p></div>
      <div class="card"><h3>Kraljic-Matrix</h3><p class="sub">Vier Beschaffungsmuster steuern, wie viel der Agent selbst tun darf.</p>
       <div class="quad">${quadOrder.map(q => { const L = P().filter(p => p.kr === q[0]); return `<div style="border-top:3px solid ${KC[q[0]]}"><b>${q[1]}</b><small>${q[0]} · ${q[2]} · ${L.length} Pakete</small><div class="chips">${L.map(p => `<span class="chip" data-open="${p.k}" data-tip="${esc(p.n)} · ${VE.chf(p.o)}">${p.k}</span>`).join("")}</div></div>`; }).join("")}</div>
       <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--ink3);margin-top:6px"><span>← Versorgungsrisiko hoch (oben)</span><span>Einkaufsvolumen hoch (rechts) →</span></div>
       <h3 style="margin-top:18px">Verhandlung je Muster</h3><table><tbody>${Object.keys(VE.MUSTER).map(k => `<tr><td class="nw"><b>${VE.MUSTER[k]}</b></td><td class="muted">${{ Routine: "keine, Bestpreis aus Katalog", Hebel: "Agent verhandelt, 2 Runden", Engpass: "Agent sichert Termin, Mensch den Preis", Strategisch: "Mensch verhandelt, Agent bereitet vor" }[k]}</td></tr>`).join("")}</tbody></table></div></div>`;
    return { title: t("nav_port"), html, mount() {
      const q = $("#pq"); q.addEventListener("input", () => { PF.q = q.value; const pos = q.selectionStart; window.VAPP.render(); const n = $("#pq"); n.focus(); n.setSelectionRange(pos, pos); });
    } };
  }

  /* ---------- Bieter ---------- */
  const BF = { q: "", bkp: "" };
  function vBieter() {
    const imp = window.VSTORE.bieter(), ALL = imp || VD.BIETER;
    const L = ALL.filter(b => (!BF.bkp || b.bkp.includes(BF.bkp)) && (!BF.q || (b.name + " " + b.ort).toLowerCase().includes(BF.q.toLowerCase())));
    const stars = r => `<span style="color:var(--warn)">${"★".repeat(Math.round(r))}</span><span style="color:var(--line2)">${"★".repeat(5 - Math.round(r))}</span>`;
    const html = (imp ? explain("Importierte Bieterliste aktiv.", `${imp.length} Bieter aus Ihrer Datei. Zurücksetzen unter „Daten & Import“.`) : explain("Platzhalter-Bieterliste.", "Fiktive Firmennamen, damit der Ablauf vorführbar ist. Sobald die echte Bieterliste im Projektordner liegt, wird sie importiert und ersetzt diese Liste.")) +
      `<div class="grid g4" style="margin-bottom:18px">${kpiCard("Bieter", ALL.length, `${new Set(ALL.flatMap(b => b.bkp)).size} BKP abgedeckt`)}${kpiCard("Präqualifiziert", Math.round(ALL.filter(b => b.praeq).length / ALL.length * 100) + " %", "Eignung geprüft, Unterlagen aktuell")}${kpiCard("Ø Bewertung", (ALL.reduce((a, b) => a + b.rating, 0) / ALL.length).toFixed(1).replace(".", ",") + " / 5", "aus abgeschlossenen Aufträgen")}${kpiCard("Neue Lieferanten", ALL.filter(b => b.neu).length, "lösen Freigabe Stufe B aus")}</div>
      <div class="card"><div class="hd"><div><h3>Bieterliste</h3><p class="sub">Der Sourcing-Agent wählt daraus je Paket bis zu vier Bieter.</p></div><input class="search" id="bq" placeholder="Firma oder Ort suchen" value="${esc(BF.q)}"><select class="sel" id="bbkp"><option value="">Alle BKP</option>${P().map(p => `<option value="${p.k}" ${BF.bkp === p.k ? "selected" : ""}>BKP ${p.k} · ${esc(p.n)}</option>`).join("")}</select></div>
      <div class="tbl" style="max-height:620px"><table><thead><tr><th>Firma</th><th>Ort</th><th>BKP</th><th>Präqualifiziert</th><th>Bewertung</th><th>ISO 9001</th><th>Nachhaltigkeit</th><th class="r">Antwort (Tage)</th><th class="r">Aufträge</th></tr></thead><tbody>
      ${L.map(b => `<tr><td><b>${esc(b.name)}</b>${b.neu ? ' <span class="tag warn">neu</span>' : ""}</td><td>${esc(b.ort)}${b.kt ? " " + esc(b.kt) : ""}</td><td>${b.bkp.map(k => `<span class="chip" data-open="${k}">${k}</span>`).join(" ")}</td><td>${b.praeq ? '<span class="tag okk">ja</span>' : '<span class="tag warn">offen</span>'}</td><td class="nw">${stars(b.rating)} <small class="muted">${b.rating.toFixed(1).replace(".", ",")}</small></td><td>${b.iso ? "✓" : "–"}</td><td><span class="tag">${b.nachh}</span></td><td class="r">${b.reakt}</td><td class="r">${b.auftr}</td></tr>`).join("")}</tbody></table></div><p class="foot-note">${L.length} Einträge</p></div>`;
    return { title: t("nav_bieter"), html, mount() {
      const q = $("#bq"); q.addEventListener("input", () => { BF.q = q.value; const pos = q.selectionStart; window.VAPP.render(); const n = $("#bq"); n.focus(); n.setSelectionRange(pos, pos); });
      $("#bbkp").addEventListener("change", e => { BF.bkp = e.target.value; window.VAPP.render(); });
    } };
  }

  /* ---------- Gebäudemodell ---------- */
  const BM = { tab: "plan" };
  const LEG = ["271", "221", "273", "281", "282", "251", "258", "90", "283", "228"];
  function vBim() {
    const st = VB.st, mg = VB.mengen();
    const tabs = [["plan", "Grundrisse"], ["sec", "Schnitt"], ["elev", "Ansichten"], ["det", "Details"], ["3d", "3D-Modell"], ["ifc", "Eigenes IFC"]];
    let sheet = "", tools = "", side = "";
    const legend = `<div class="legend">${LEG.map(k => `<span class="chip" data-open="${k}"><i style="background:${VB.COL[k]}"></i>${k} ${VB.LBL[k]}</span>`).join("")}<span><i style="background:var(--d-bestand);border:1px solid #999"></i>Bestand</span></div>`;
    const colSw = `<label class="sw"><input type="checkbox" id="bcol" ${st.col ? "checked" : ""}> BKP-Farben</label>`;
    if (BM.tab === "plan") {
      tools = `<div class="seg" id="bfl">${VB.FN.map((n, i) => `<button data-fl="${i}" class="${st.floor === i ? "on" : ""}">${n}</button>`).join("")}</div>${colSw}<span class="muted" style="font-size:12px">Klick auf ein Apartment zeigt Raumdaten</span>`;
      sheet = `<div class="sheet"><svg viewBox="${VB.planVB()}" id="plansvg">${VB.planSVG(st.floor)}</svg></div>`;
      const r = st.sel && VB.rooms(+st.sel.split(".")[0]).find(x => x.id === st.sel);
      side = r ? `<h3>Apartment ${r.id}</h3><p class="sub">${r.b === "N" ? "Nordseite" : "Südseite"} · ${VB.FN[r.f]}</p><div class="info"><span>Nettofläche</span><b>${VB.nf(r).toFixed(1).replace(".", ",")} m²</b><span>Raumhöhe</span><b>3,01 m</b><span>Bodenbelag</span><b>Vinyl (BKP 281)</b><span>Bad</span><b>Feinsteinzeug (BKP 282)</b><span>Küche</span><b>Küchenzeile (BKP 258)</b><span>Möblierung</span><b>Set (BKP 90)</b><span>Fenster</span><b>2 × F1 1,60 × 1,60 m</b></div>`
        : `<h3>Mengen aus dem Modell</h3><p class="sub">automatisch abgeleitet, Basis für die Leistungsverzeichnisse</p><div class="info"><span>Apartmentfläche</span><b>${Math.round(mg.flaeche).toLocaleString("de-CH")} m²</b><span>Neue Trennwände</span><b>${Math.round(mg.wand).toLocaleString("de-CH")} m²</b><span>Innentüren</span><b>${mg.tueren} Stk</b><span>Fensteröffnungen</span><b>${mg.fenster} Stk</b><span>Apartments</span><b>${VD.projekt.whg}</b><span>Geschosse</span><b>EG + 2 OG</b></div>`;
    } else if (BM.tab === "sec") {
      tools = colSw + `<span class="muted" style="font-size:12px">Schnittführung A-A siehe Grundriss (rote Linie)</span>`;
      sheet = `<div class="sheet"><svg viewBox="${VB.secVB()}">${VB.sectionSVG()}</svg></div>`;
      side = `<h3>Höhen</h3><p class="sub">aus dem Modell</p><div class="info"><span>Geschosshöhe</span><b>3,40 m</b><span>Rohdecke</span><b>30 cm (Bestand)</b><span>Bodenaufbau</span><b>9,5 cm</b><span>Lichte Höhe</span><b>3,01 m</b><span>Brüstung</span><b>0,90 m</b><span>Fenstersturz</span><b>2,50 m</b><span>OK Attika</span><b>+11,16 m</b></div>`;
    } else if (BM.tab === "elev") {
      tools = `<div class="seg" id="bel">${[["sued", "Süd"], ["nord", "Nord"], ["ost", "Ost"], ["west", "West"]].map(x => `<button data-el="${x[0]}" class="${st.view === x[0] ? "on" : ""}">${x[1]}</button>`).join("")}</div>${colSw}`;
      sheet = `<div class="sheet"><svg viewBox="${VB.elevVB(st.view)}">${VB.elevSVG(st.view)}</svg></div>`;
      side = `<h3>Fassade</h3><p class="sub">Bestand mit neuen Fenstern und Storen</p><div class="info"><span>Fenster</span><b>Typ F1, 1,60 × 1,60 m</b><span>Anzahl</span><b>66 + 6 Fenstertüren</b><span>Storen</span><b>Lamellen 90 mm, motorisiert</b><span>Achsraster</span><b>6,60 m</b><span>Länge × Tiefe</span><b>44,00 × 16,30 m</b></div>`;
    } else if (BM.tab === "det") {
      tools = `<div class="seg" id="bdt">${[["boden", "Bodenaufbau"], ["fassade", "Fassade / Fensteranschluss"], ["fenster", "Fenster"]].map(x => `<button data-dt="${x[0]}" class="${st.det === x[0] ? "on" : ""}">${x[1]}</button>`).join("")}</div>${st.det === "boden" ? `<div class="seg" id="bdv">${[["wohnen", "Wohnen"], ["bad", "Bad"]].map(x => `<button data-dv="${x[0]}" class="${st.detVar === x[0] ? "on" : ""}">${x[1]}</button>`).join("")}</div>` : ""}${colSw}`;
      const svg = st.det === "boden" ? [VB.detBodenVB(), VB.detBoden()] : st.det === "fassade" ? [VB.detFassadeVB(), VB.detFassade()] : [VB.detFensterVB(), VB.detFenster()];
      sheet = `<div class="sheet mm"><svg viewBox="${svg[0]}">${svg[1]}</svg></div>`;
      side = st.det === "boden" ? `<h3>Schichten</h3><p class="sub">von oben nach unten, mit BKP</p><table><tbody>${VB.BODEN[st.detVar].map(l => `<tr><td class="nw"><b>${l[1] === "Bestand" ? "Bestand" : "BKP " + l[1]}</b></td><td>${esc(l[2])}</td><td class="r nw">${l[0]} mm</td></tr>`).join("")}</tbody></table>`
        : st.det === "fassade" ? `<h3>Fensteranschluss</h3><p class="sub">Prinzip: innen dichter als aussen</p><div class="info"><span>Aussen</span><b>Kompriband, schlagregendicht</b><span>Innen</span><b>Dampfbremsband, luftdicht</b><span>Montage</span><b>in der Dämmebene, vor Beton</b><span>Storen</span><b>Kasten im Sturz, 280 mm</b><span>Fensterbank</span><b>Alu, Gefälle ≥ 3 %</b></div>`
          : `<h3>Fenster F1</h3><p class="sub">Leistungswerte für die Ausschreibung BKP 221</p><div class="info"><span>Uw</span><b>≤ 0,9 W/m²K</b><span>Glas</span><b>3-fach, 4/16/4/16/4</b><span>g-Wert</span><b>0,50</b><span>Schall</span><b>Rw ≥ 38 dB</b><span>Öffnung</span><b>Dreh-Kipp, Stulp</b></div><div style="margin-top:14px"><button class="btn sm" data-open="221">Ausschreibung BKP 221 öffnen →</button></div>`;
    } else if (BM.tab === "ifc") {
      tools = `<span class="muted" style="font-size:12px">Ziehen = drehen · Mausrad = zoomen · Klick = Bauteil</span>`;
      sheet = `<div class="m3d" id="ifc3d"></div>`;
      side = `<div id="ifcside"></div>`;
    } else {
      tools = `<div class="seg" id="b3f">${[["0", "EG"], ["1", "bis 1.OG"], ["2", "bis 2.OG"], ["3", "mit Dach"]].map(x => `<button data-u="${x[0]}" class="${st.upto == x[0] ? "on" : ""}">${x[1]}</button>`).join("")}</div><label class="sw">Geschosse auseinanderziehen <input type="range" id="bexp" min="0" max="6" step="0.2" value="${st.expl}"></label><label class="sw"><input type="checkbox" id="b3c" ${st.col3 ? "checked" : ""}> BKP-Farben</label><span class="muted" style="font-size:12px">Ziehen = drehen · Mausrad = zoomen</span>`;
      sheet = `<div class="m3d" id="m3d"></div>`;
      side = `<h3>Modell</h3><p class="sub">vereinfachtes IFC-Abbild</p><div class="info"><span>Format</span><b>IFC 4 (Ableitung)</b><span>Geschosse</span><b>3 + Dach</b><span>Bauteile</span><b>Wände, Öffnungen, Böden, Ausstattung</b><span>Farben</span><b>nach BKP-Paket</b></div>`;
    }
    const html = explain("Gebäudemodell.", "Pläne, Schnitte, Ansichten und Details werden aus einem einzigen Modell abgeleitet. Jede Farbe ist ein Beschaffungspaket nach BKP: ein Klick auf die Legende öffnet die zugehörige Ausschreibung. <b>Fiktive Beispielplanung, nicht für die Ausführung.</b>") +
      `<div class="tools"><div class="seg" id="btab">${tabs.map(x => `<button data-t="${x[0]}" class="${BM.tab === x[0] ? "on" : ""}">${x[1]}</button>`).join("")}</div><span class="sp" style="flex:1"></span>${tools}</div>
      <div class="grid" style="grid-template-columns:1fr ${BM.tab === "ifc" ? 360 : 300}px;align-items:start"><div>${sheet}${BM.tab !== "det" && BM.tab !== "ifc" ? legend : ""}</div><div class="card">${side}</div></div>`;
    return { title: t("nav_bim"), crumb: BM.tab === "ifc" ? "Eigenes IFC-Modell" : "IFC-Referenzgebäude · fiktiv", html, mount() {
      if (BM.tab === "ifc" && window.VIFC) window.VIFC.mount($("#ifc3d"), $("#ifcside"));
      if (BM.tab === "3d") requestAnimationFrame(() => { const h = $("#m3d"); if (!window.THREE) { h.innerHTML = '<p style="padding:20px">3D braucht WebGL.</p>'; return; } const R = VB.init3d(h); if (R) { VB.place3d(); if (!document.body.classList.contains("shot")) { const spin = () => { if (!$("#m3d") || !VB.R3) return; if (VB.R3.spin < 220) { VB.R3.yaw += 0.004; VB.R3.spin++; VB.draw3d(); requestAnimationFrame(spin); } }; spin(); } } });
    } };
  }

  /* ---------- KPI & Governance ---------- */
  function vKpi() {
    const pf = VE.portfolio(), S = VE.state;
    const saved = pf.lv.reduce((a, l) => a + VE.MAN[l] - VE.AGT[l], 0);
    const stb = pf.st.map((s, i) => `<i style="width:${s.n / pf.n * 100}%;background:${SC[i]};display:inline-block;height:100%;border-right:2px solid var(--s1)" data-tip="Stufe ${VE.STUFE[i]}: ${s.n} Pakete · ${VE.chfk(s.v)}"></i>`).join("");
    const html = explain("Governance zum Ausprobieren.", "Schwellenwerte und Eskalationsregeln lassen sich hier live verändern. So wird sichtbar, wie viel Autonomie das Unternehmen den Agenten gibt und was das für Tempo und Kontrolle bedeutet.") +
      `<div class="grid g4" style="margin-bottom:18px">${kpiCard("Autonome Vergaben", pf.st[0].n + " / " + pf.n, VE.chfk(pf.st[0].v) + " Volumen")}${kpiCard("Ø Durchlaufzeit", pf.da.toFixed(1).replace(".", ",") + " Tage", `manuell ${pf.dm.toFixed(1).replace(".", ",")} Tage · <b class="up">−${Math.round((1 - pf.da / pf.dm) * 100)} %</b>`)}${kpiCard("Eingesparte Arbeitstage", Math.round(saved), "über alle 30 Vergaben (Annahme)")}${kpiCard("Freigabeschritte", pf.frei, "Summe der Eskalationsstufen")}</div>
      <div class="grid g2"><div class="card"><h3>Regeln & Schwellen</h3><p class="sub">Änderungen wirken sofort auf alle Pakete</p>
        <div class="brow" style="grid-template-columns:200px 1fr 110px"><span>Stufe A (autonom) bis</span><input type="range" id="ga" min="5000" max="100000" step="5000" value="${S.A}"><b class="r">${VE.chf(S.A)}</b></div>
        <div class="brow" style="grid-template-columns:200px 1fr 110px;margin-top:10px"><span>Stufe B (Einkaufsleitung) bis</span><input type="range" id="gb" min="50000" max="400000" step="10000" value="${S.B}"><b class="r">${VE.chf(S.B)}</b></div>
        <div style="margin-top:16px">${VE.REGELN.map(r => `<label class="chk" style="cursor:pointer"><input type="checkbox" data-rule="${r.id}" ${S.regeln[r.id] ? "checked" : ""}><div><b>${r.t}</b><br><span class="muted">eskaliert mindestens auf Stufe B</span></div></label>`).join("")}</div>
        <button class="btn sm" id="greset" style="margin-top:12px">Standard wiederherstellen</button></div>
       <div class="card"><h3>Verteilung der Freigaben</h3><p class="sub">Anzahl Pakete je Stufe</p><div style="height:26px;border-radius:8px;overflow:hidden;background:var(--s3);display:flex">${stb}</div>
        <div class="legend">${pf.st.map((s, i) => `<span><i style="background:${SC[i]}"></i>Stufe ${VE.STUFE[i]} · ${s.n} Pakete · ${VE.chfk(s.v)}</span>`).join("")}</div>
        <h3 style="margin-top:22px">Arbeitstage je Stufe</h3><p class="sub">manuell gegenüber mit Agenten (Annahmen Kapitel 3.4)</p><div class="bars">${[0, 1, 2].map(i => `<div class="brow"><span>Stufe ${VE.STUFE[i]} · manuell</span><div class="btrack"><i style="width:${VE.MAN[i] / 30 * 100}%;background:var(--ink3)"></i></div><b class="r">${VE.MAN[i]} T.</b></div><div class="brow"><span>Stufe ${VE.STUFE[i]} · Agent</span><div class="btrack"><i style="width:${VE.AGT[i] / 30 * 100}%;background:${SC[i]}"></i></div><b class="r">${String(VE.AGT[i]).replace(".", ",")} T.</b></div>`).join("")}</div>
        <h3 style="margin-top:22px">Akzeptanz durch Gestaltung</h3><div class="feed">${[["eye", "Transparenz", "Jede Empfehlung mit Begründung und Quellen"], ["person", "Kontrolle", "Mensch entscheidet ab klaren Schwellen"], ["audit", "Nachvollziehbarkeit", "Lückenloses Prüfprotokoll je Vergabe"], ["lock", "Datenhoheit", "Datenhaltung in der Schweiz oder lokal als Desktop-App"]].map(x => `<div class="it"><div class="dot">${VI(x[0])}</div><div><b>${x[1]}</b><small>${x[2]}</small></div></div>`).join("")}</div></div></div>`;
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
    const html = explain("Eigene Daten einspielen.", "Bieterlisten und Leistungsverzeichnisse lassen sich als CSV (Excel: „Speichern unter… CSV“) hineinziehen. Die App erkennt die Spalten selbst und rechnet sofort mit den neuen Daten. Die Daten bleiben lokal auf diesem Gerät.") +
      `<div class="grid g2"><div class="card"><h3>Bieterliste</h3><p class="sub">Aktiv: ${inf.bieter ? inf.bieter + " importierte Bieter" : "Platzhalter (" + VD.BIETER.length + " fiktive Bieter)"}</p><div class="drop" data-kind="bieter">CSV hier ablegen oder <label class="btn sm" style="display:inline-flex">Datei wählen<input type="file" accept=".csv,.txt" hidden data-kind="bieter"></label></div><p class="foot-note">Spalten: Firma, Ort, Kanton, Land, BKP (mehrere mit Leerzeichen), Praequalifiziert, Bewertung, ISO, Nachhaltigkeit, Neu · <a href="#" data-tpl="b">Vorlage herunterladen</a></p></div>
      <div class="card"><h3>Leistungsverzeichnisse</h3><p class="sub">Aktiv: ${inf.lv ? inf.lv + " BKP mit eigenem LV" : "Beispiel-LV für alle " + P().length + " BKP"}</p><div class="drop" data-kind="lv">CSV hier ablegen oder <label class="btn sm" style="display:inline-flex">Datei wählen<input type="file" accept=".csv,.txt" hidden data-kind="lv"></label></div><p class="foot-note">Spalten: BKP, Text, Menge, Einheit, Gewicht (Kostenanteil) · <a href="#" data-tpl="l">Vorlage herunterladen</a></p></div></div>
      <div class="card" style="margin-top:18px"><div class="hd"><div><h3>BKP-Struktur im Projekt</h3><p class="sub">Baukostenplan SN 506 500 (Vergabeeinheiten), 30 Arbeitsgattungen</p></div>${window.VSTORE.reset ? '<button class="btn sm bad" id="dreset">Importe zurücksetzen</button>' : ""}</div>
      <div class="grid g3">${[["1", "Vorbereitungsarbeiten"], ["2", "Gebäude"], ["9", "Ausstattung"]].map(g => `<div><b>BKP ${g[0]} · ${g[1]}</b><table><tbody>${P().filter(p => p.k[0] === g[0]).map(p => `<tr class="click" data-open="${p.k}"><td><b>${p.k}</b></td><td>${esc(p.n)}</td></tr>`).join("")}</tbody></table></div>`).join("")}</div></div>
      <p class="foot-note" id="dmsg"></p>`;
    return { title: t("nav_data"), html, mount() {
      const handle = (kind, file) => { const r = new FileReader(); r.onload = async () => { const m = $("#dmsg"); m.textContent = "Wird importiert …"; try { const n = await window.VSTORE.importDatei(kind, r.result, file.name); VE.clear(); window.VAPP.render(); $("#dmsg").textContent = `${n} ${kind === "bieter" ? "Bieter" : "BKP-Leistungsverzeichnisse"} importiert.`; } catch (e) { m.textContent = "Import fehlgeschlagen: " + e.message; } }; r.readAsText(file, "utf-8"); };
      $$(".drop").forEach(d => { d.addEventListener("dragover", e => { e.preventDefault(); d.classList.add("hover"); }); d.addEventListener("dragleave", () => d.classList.remove("hover")); d.addEventListener("drop", e => { e.preventDefault(); d.classList.remove("hover"); if (e.dataTransfer.files[0]) handle(d.dataset.kind, e.dataTransfer.files[0]); }); });
      $$("input[type=file]").forEach(i => i.addEventListener("change", () => i.files[0] && handle(i.dataset.kind, i.files[0])));
      $$("[data-tpl]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); const b = new Blob(["﻿" + (a.dataset.tpl === "b" ? tplB : tplL)], { type: "text/csv" }); const u = URL.createObjectURL(b); const l = document.createElement("a"); l.href = u; l.download = a.dataset.tpl === "b" ? "Vorlage_Bieterliste.csv" : "Vorlage_LV.csv"; l.click(); }));
      if ($("#dreset")) $("#dreset").onclick = () => { window.VSTORE.reset(); VE.clear(); window.VAPP.render(); };
    } };
  }

  window.VVIEWS = { NAV, ico, home: vHome, flow: vFlow, port: vPort, bieter: vBieter, bim: vBim, kpi: vKpi, data: vData, runAgents, decide, BM, PF, F };
})();
