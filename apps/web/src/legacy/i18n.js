/* Voss AI Cockpit: Sprachen (DE Standard, EN für internationale Investoren). Fachbegriffe (BKP, LV) bleiben erhalten. */
(function () {
  const D = {
    de: {
      nav_home: "Übersicht", nav_flow: "Live-Ablauf", nav_port: "Beschaffung", nav_bieter: "Bieter", nav_bim: "Gebäudemodell", nav_kpi: "KPI & Governance", nav_data: "Daten & Import", nav_admin: "Verwaltung",
      agentsOnline: "6 Agenten aktiv", footNote: "Referenzszenario, synthetische Daten", fiktiv: "Fiktive Beispieldaten", liveDemo: "Live-Demo starten", stopDemo: "Demo stoppen",
      s1: "Anfrage", s1s: "Bedarf aus dem Modell", s2: "Agenten", s2s: "Ausschreiben & prüfen", s3: "Freigabe", s3s: "Mensch entscheidet", s4: "Wirkung", s4s: "KPI & Lerneffekt",
      crumb: "Projekt · Business-Apartments", budget: "Budget", offers: "Angebote", autonomy: "Autonomiegrad", lead: "Durchlaufzeit je Vergabe"
    },
    en: {
      nav_home: "Overview", nav_flow: "Live flow", nav_port: "Procurement", nav_bieter: "Bidders", nav_bim: "Building model", nav_kpi: "KPI & governance", nav_data: "Data & import", nav_admin: "Administration",
      agentsOnline: "6 agents active", footNote: "Reference scenario, synthetic data", fiktiv: "Fictitious sample data", liveDemo: "Start live demo", stopDemo: "Stop demo",
      s1: "Request", s1s: "Demand from the model", s2: "Agents", s2s: "Tender & check", s3: "Approval", s3s: "Human decides", s4: "Impact", s4s: "KPI & learning",
      crumb: "Project · Business apartments", budget: "Budget", offers: "Offers", autonomy: "Autonomy level", lead: "Lead time per award"
    }
  };
  let lang = (window.VSTORE && VSTORE.get("lang", "de")) || "de";
  window.I18N = {
    t: k => (D[lang] && D[lang][k]) || D.de[k] || k,
    get lang() { return lang; },
    set(l) { lang = l; window.VSTORE && VSTORE.set("lang", l); document.documentElement.lang = l; },
    apply() { document.querySelectorAll("[data-i18n]").forEach(e => e.textContent = window.I18N.t(e.dataset.i18n)); }
  };
})();
