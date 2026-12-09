/* Voss AI Cockpit: Regelwerk und Rechenlogik (Freigabestufen, Bestellfenster, Angebotsvergleich, Bewertung, KPI).
   Alle Zahlen beruhen auf dem synthetischen Referenzszenario. */
(function () {
  const VD = window.VD;
  const MUSTER = { Routine: "M1 Katalog", Hebel: "M2 Wettbewerb", "Engpass": "M3 Versorgung", Strategisch: "M4 Partner" };
  const ART = { L: "Lieferung", W: "Werkleistung", LW: "Lieferung mit Montage" };
  const REGELN = [
    { id: "budget", t: "Angebot mehr als 10 % über Budget", kurz: "über Budget" },
    { id: "neu", t: "Neuer, nicht präqualifizierter Lieferant", kurz: "neuer Lieferant" },
    { id: "kraljic", t: "Engpass- oder strategisches Gut (Kraljic)", kurz: "Engpass/strategisch" },
    { id: "werk", t: "Werkvertrag (Haftung, SIA 118)", kurz: "Werkvertrag" }
  ];
  const state = { regeln: { budget: true, neu: true, kraljic: true, werk: true }, A: VD.schwellen.A, B: VD.schwellen.B };

  function level(p) {
    let l = p.o <= state.A ? 0 : p.o <= state.B ? 1 : 2;
    const f = [];
    if (state.regeln.budget && p.o > p.b * 1.1) { f.push("budget"); l = Math.max(l, 1); }
    if (state.regeln.neu && p.nw) { f.push("neu"); l = Math.max(l, 1); }
    if (state.regeln.kraljic && (p.kr === "Engpass" || p.kr === "Strategisch")) { f.push("kraljic"); l = Math.max(l, 1); }
    if (state.regeln.werk && p.a === "W") { f.push("werk"); l = Math.max(l, 1); }
    return { l, f };
  }
  const bestellKW = p => p.mk - p.lz - 2;
  const STUFE = ["A", "B", "C"];
  const STUFE_TXT = ["Agent vergibt autonom", "Einkaufsleitung gibt frei", "Geschäftsleitung gibt frei"];
  const STUFE_WER = ["Agent (mit Protokoll)", "Einkaufsleitung", "Geschäftsleitung"];
  // Aufwand in Arbeitstagen je Stufe (Annahmen Referenzszenario, Kapitel 3.4)
  const MAN = [12, 21, 30], AGT = [1.5, 4, 7];

  const rnd = seed => { let s = seed % 2147483647 || 7; return () => (s = s * 16807 % 2147483647) / 2147483647; };
  const bieterFuer = k => {
    const imp = (window.VSTORE && window.VSTORE.bieter()) || null;
    const L = (imp || VD.BIETER).filter(b => b.bkp.some(x => x === k || k.startsWith(x)));
    return L.length ? L : VD.BIETER.filter(b => b.bkp.includes(k));
  };
  const lvFuer = k => (window.VSTORE && window.VSTORE.lv(k)) || VD.LV[k] || [["Pauschale Leistung", 1, "psch", 100]];

  const cache = {};
  function vergleich(k) {
    if (cache[k]) return cache[k];
    const p = VD.P.find(x => x.k === k), L = lvFuer(k), r = rnd([...k].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) * 97);
    const sw = L.reduce((a, l) => a + l[3], 0);
    const pos = L.map((l, i) => ({ nr: `${k}.${String((i + 1) * 10).padStart(3, "0")}`, t: l[0], q: l[1], u: l[2], kv: l[3] / sw * p.b / l[1] }));
    const BL = bieterFuer(k).slice(0, 4);
    const n = BL.length;
    const bestI = Math.floor(r() * n);
    const tot = BL.map((_, i) => i === bestI ? p.o : p.o * (1.03 + r() * 0.14));
    const bid = BL.map((b, i) => {
      let f = pos.map(() => 0.86 + r() * 0.28);
      const raw = pos.reduce((a, x, j) => a + x.kv * x.q * f[j], 0); f = f.map(v => v * tot[i] / raw);
      return { b, name: b.name, ep: pos.map((x, j) => x.kv * f[j]), total: tot[i], flags: [], termin: 3 + Math.floor(r() * 3), quali: Math.min(5, Math.max(1, Math.round(b.rating))), nachh: { A: 5, B: 4, C: 3 }[b.nachh] || 3 };
    });
    const oth = bid.map((_, i) => i).filter(i => i !== bestI);
    if (oth.length && pos.length > 2) { const bi = oth[0], j = 1, old = bid[bi].ep[j]; bid[bi].ep[j] = old * 0.45; bid[bi].ep[0] += (old - bid[bi].ep[j]) * pos[j].q / pos[0].q; bid[bi].flags.push({ j, t: "Einheitspreis 55 % unter Median: Spekulationsverdacht, Mengenrisiko prüfen" }); }
    if (oth.length > 1 && n === 4) { const bi = oth[1], j = pos.length - 1; bid[bi].missing = j; bid[bi].flags.push({ j, t: "Position nicht angeboten: Angebot unvollständig" }); }
    bid.forEach(b => { b.total = b.ep.reduce((a, e, j) => a + (b.missing === j ? 0 : e * pos[j].q), 0); });
    return (cache[k] = { p, pos, bid, kv: p.b });
  }
  const W = { preis: 60, termin: 20, quali: 15, nachh: 5 };
  function bewertung(m) {
    const ws = W.preis + W.termin + W.quali + W.nachh || 1;
    const tots = m.bid.map(b => b.missing != null ? b.total + m.pos[b.missing].kv * m.pos[b.missing].q : b.total), mn = Math.min(...tots);
    return m.bid.map((b, i) => { const pr = 5 * mn / tots[i]; return { i, pr, s: (pr * W.preis + b.termin * W.termin + b.quali * W.quali + b.nachh * W.nachh) / ws, cmp: tots[i] }; }).sort((a, b) => b.s - a.s);
  }
  function portfolio() {
    const P = VD.P, lv = P.map(p => level(p).l);
    const tb = P.reduce((a, p) => a + p.b, 0), to = P.reduce((a, p) => a + p.o, 0);
    const st = [0, 1, 2].map(s => ({ n: lv.filter(l => l === s).length, v: P.filter((p, i) => lv[i] === s).reduce((a, p) => a + p.o, 0) }));
    const dm = lv.reduce((a, l) => a + MAN[l], 0) / lv.length, da = lv.reduce((a, l) => a + AGT[l], 0) / lv.length;
    const vorb = P.filter((p, i) => lv[i] > 0).length;
    return { tb, to, abw: (to / tb - 1) * 100, st, dm, da, frei: lv.reduce((a, l) => a + l, 0), n: P.length, vorb, lv };
  }
  const chf = v => "CHF " + Math.round(v).toLocaleString("de-CH");
  const chfk = v => v >= 1e6 ? "CHF " + (v / 1e6).toFixed(2).replace(".", ",") + " Mio." : "CHF " + Math.round(v / 1000).toLocaleString("de-CH") + "k";
  const n2 = v => v.toLocaleString("de-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\.(\d\d)$/, ",$1");
  const pct = (v, d = 1) => (v > 0 ? "+" : "") + v.toFixed(d).replace(".", ",") + " %";
  window.VE = { MUSTER, ART, REGELN, state, level, bestellKW, STUFE, STUFE_TXT, STUFE_WER, MAN, AGT, vergleich, bewertung, portfolio, bieterFuer, W, chf, chfk, n2, pct, clear: () => { for (const k in cache) delete cache[k]; } };
})();
