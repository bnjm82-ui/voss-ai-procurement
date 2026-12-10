/* Voss AI Cockpit: Sprachen DE, FR, IT, EN. Die Texte und die Umschaltung liegen in src/i18n (window.VT). Fachbegriffe (BKP/CFC/CCC, SIA) bleiben erhalten. */
(function () {
  const D = {
    nav_home: "Übersicht", nav_flow: "Live-Ablauf", nav_port: "Beschaffung", nav_bieter: "Bieter", nav_bim: "Gebäudemodell", nav_kpi: "KPI & Governance", nav_data: "Daten & Import", nav_admin: "Verwaltung",
    agentsOnline: "6 Agenten aktiv", footNote: "Referenzszenario, synthetische Daten", fiktiv: "Fiktive Beispieldaten", liveDemo: "Live-Demo starten", stopDemo: "Demo stoppen",
    s1: "Anfrage", s1s: "Bedarf aus dem Modell", s2: "Agenten", s2s: "Ausschreiben & prüfen", s3: "Freigabe", s3s: "Mensch entscheidet", s4: "Wirkung", s4s: "KPI & Lerneffekt",
    crumb: "Projekt · Business-Apartments", budget: "Budget", offers: "Angebote", autonomy: "Autonomiegrad", lead: "Durchlaufzeit je Vergabe"
  };
  window.I18N = {
    t: k => window.VT(D[k] || k),
    get lang() { return window.VSPRACHE(); },
    set(l) { if (l !== window.VSPRACHE()) window.VSETZE(l); else document.documentElement.lang = l; },
    apply() { document.querySelectorAll("[data-i18n]").forEach(e => e.textContent = window.I18N.t(e.dataset.i18n)); }
  };
})();
