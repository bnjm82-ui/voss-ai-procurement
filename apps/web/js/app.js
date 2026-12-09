/* Voss AI Cockpit: App-Rahmen (Navigation, Routing per URL-Hash, Live-Demo, Theme, Tooltips) */
(function () {
  const V = window.VVIEWS, F = V.F, VB = window.VB, t = k => window.I18N.t(k);
  const $ = s => document.querySelector(s);
  let cur = "home", cleanup = null;

  // Hash-Format: #/flow?k=281&s=2   (deep links für Demo und Screenshots)
  function parse() {
    const h = location.hash.replace(/^#\/?/, ""), [v, q] = h.split("?"), o = {};
    (q || "").split("&").filter(Boolean).forEach(x => { const [a, b] = x.split("="); o[a] = decodeURIComponent(b || ""); });
    return { v: v || "home", o };
  }
  function applyParams(o) {
    if (o.k && window.VD.P.some(p => p.k === o.k)) F.k = o.k;
    if (o.s != null) F.step = +o.s;
    if (o.ran) F.ran[F.k] = true;
    if (o.dec) F.pendDec = true;
    if (o.tab) V.BM.tab = o.tab;
    if (o.fl) VB.st.floor = +o.fl;
    if (o.el) VB.st.view = o.el;
    if (o.dt) VB.st.det = o.dt;
    if (o.dv) VB.st.detVar = o.dv;
    if (o.sel) VB.st.sel = o.sel;
    if (o.expl) VB.st.expl = +o.expl;
    if (o.theme) document.documentElement.dataset.theme = o.theme;
    if (o.shot) document.body.classList.add("shot");
  }
  function nav() {
    $("#nav").innerHTML = V.NAV.map(n => n[0] === "sep" ? '<div class="sep"></div>' : `<a href="#/${n[0]}" class="${cur === n[0] ? "on" : ""}">${V.ico(n[0])}<span>${t(n[1])}</span></a>`).join("");
  }
  function render() {
    if (cleanup) { try { cleanup(); } catch (e) {} cleanup = null; }
    const v = (V[cur] || V.home)();
    $("#title").textContent = v.title;
    $("#crumb").textContent = v.crumb || t("crumb");
    const el = $("#view"); el.innerHTML = v.html; el.style.animation = "none"; el.offsetHeight; el.style.animation = "";
    nav(); window.I18N.apply();
    $("#lang").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.l === window.I18N.lang));
    $("#demo").querySelector("span").textContent = F.auto ? t("stopDemo") : t("liveDemo");
    if (v.mount) cleanup = v.mount() || null;
    if (F.pendDec && cur === "flow") { F.pendDec = false; V.decide("ok"); }
  }
  function go(v, params) {
    const q = params ? "?" + Object.entries(params).map(([a, b]) => a + "=" + encodeURIComponent(b)).join("&") : "";
    if (location.hash === "#/" + v + q) { cur = v; render(); } else location.hash = "/" + v + q;
  }
  window.addEventListener("hashchange", () => { const r = parse(); cur = r.v; applyParams(r.o); render(); $("#main").scrollTop = 0; });

  // Live-Demo: geführter Durchlauf ohne Klicks (für Präsentation und Verteidigung)
  const DEMO = ["281", "275", "221"];
  function demo() {
    if (F.auto) { F.auto = false; clearTimeout(F.timer); render(); return; }
    F.auto = true; let idx = 0;
    const runPk = () => {
      if (!F.auto) return;
      F.k = DEMO[idx % DEMO.length]; F.ran[F.k] = false; F.dec[F.k] = null; F.step = 0; go("flow");
      F.timer = setTimeout(() => { if (!F.auto) return; F.step = 1; render();
        V.runAgents(() => { F.timer = setTimeout(() => { if (!F.auto) return; F.step = 2; render();
          F.timer = setTimeout(() => { if (!F.auto) return; const b = $("#approve"); b && b.animate([{ transform: "scale(1)" }, { transform: "scale(1.08)" }, { transform: "scale(1)" }], 500); setTimeout(() => { if (!F.auto) return; V.decide("ok");
            F.timer = setTimeout(() => { if (!F.auto) return; F.step = 3; render(); F.timer = setTimeout(() => { idx++; runPk(); }, 6000); }, 2600); }, 600); }, 3200); }, 2500); });
      }, 3500);
    };
    runPk();
  }

  // Ereignisse (delegiert)
  document.addEventListener("click", e => {
    const tg = e.target;
    const g = tg.closest("[data-go]"); if (g) { e.preventDefault(); go(g.dataset.go); return; }
    const op = tg.closest("[data-open]"); if (op) { e.preventDefault(); F.k = op.dataset.open; F.step = 0; F.auto = false; go("flow"); return; }
    const sp = tg.closest("[data-step]"); if (sp) { const s = +sp.dataset.step; if (s >= 2 && !F.ran[F.k]) { F.step = 1; } else F.step = s; render(); return; }
    if (tg.closest("#run")) { V.runAgents(); return; }
    if (tg.closest("#rerun")) { F.ran[F.k] = false; render(); setTimeout(() => V.runAgents(), 50); return; }
    if (tg.closest("#approve")) { V.decide("ok"); return; }
    if (tg.closest("#nego")) { V.decide("neg"); return; }
    if (tg.closest("#reject")) { V.decide("rej"); return; }
    if (tg.closest("#nextpk")) { const P = window.VD.P, i = P.findIndex(p => p.k === F.k); F.k = P[(i + 1) % P.length].k; F.step = 0; render(); return; }
    const pf = tg.closest("#pf button"); if (pf) { V.PF.f = pf.dataset.f; render(); return; }
    const bt = tg.closest("#btab button"); if (bt) { V.BM.tab = bt.dataset.t; render(); return; }
    const fl = tg.closest("#bfl button"); if (fl) { VB.st.floor = +fl.dataset.fl; VB.st.sel = null; render(); return; }
    const el = tg.closest("#bel button"); if (el) { VB.st.view = el.dataset.el; render(); return; }
    const dt = tg.closest("#bdt button"); if (dt) { VB.st.det = dt.dataset.dt; render(); return; }
    const dv = tg.closest("#bdv button"); if (dv) { VB.st.detVar = dv.dataset.dv; render(); return; }
    const u = tg.closest("#b3f button"); if (u) { VB.st.upto = +u.dataset.u; VB.place3d(); document.querySelectorAll("#b3f button").forEach(b => b.classList.toggle("on", b === u)); return; }
    const rm = tg.closest("#plansvg .rm"); if (rm && rm.dataset.id) { VB.st.sel = rm.dataset.id; render(); return; }
    const ly = tg.closest(".layer"); if (ly && ly.dataset.bkp && ly.dataset.bkp !== "Bestand" && window.VD.P.some(p => p.k === ly.dataset.bkp)) { F.k = ly.dataset.bkp; F.step = 0; go("flow"); return; }
    const lg = tg.closest("#lang button"); if (lg) { window.I18N.set(lg.dataset.l); render(); return; }
    if (tg.closest("#theme")) { const r = document.documentElement; r.dataset.theme = r.dataset.theme === "light" ? "dark" : "light"; window.VSTORE.set("theme", r.dataset.theme); return; }
    if (tg.closest("#demo")) { demo(); return; }
  });
  document.addEventListener("change", e => {
    if (e.target.id === "fk") { F.k = e.target.value; render(); }
    if (e.target.id === "bcol") { VB.st.col = e.target.checked; render(); }
    if (e.target.id === "b3c") { VB.st.col3 = e.target.checked; if (VB.R3) VB.build3d(); }
  });
  document.addEventListener("input", e => { if (e.target.id === "bexp") { VB.st.expl = +e.target.value; VB.place3d(); } });
  // Tooltips
  const tip = $("#tip");
  document.addEventListener("mousemove", e => {
    const el = e.target.closest && e.target.closest("[data-tip]");
    if (!el || !el.dataset.tip) { tip.style.display = "none"; return; }
    tip.innerHTML = el.dataset.tip; tip.style.display = "block";
    const x = Math.min(innerWidth - tip.offsetWidth - 12, e.clientX + 14), y = Math.min(innerHeight - tip.offsetHeight - 12, e.clientY + 14);
    tip.style.left = x + "px"; tip.style.top = y + "px";
  });
  document.addEventListener("keydown", e => { if (e.target.matches("input,select,textarea")) return;
    if (cur === "flow" && e.key === "ArrowRight" && F.step < 3) { F.step = F.step === 1 && !F.ran[F.k] ? 1 : F.step + 1; render(); }
    if (cur === "flow" && e.key === "ArrowLeft" && F.step > 0) { F.step--; render(); } });

  // Start
  document.documentElement.dataset.theme = window.VSTORE.get("theme", "dark");
  window.I18N.set(window.I18N.lang);
  const r = parse(); cur = r.v; applyParams(r.o);
  window.VAPP = { render, go };
  render();
  if (r.o.demo) setTimeout(demo, 400);
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
