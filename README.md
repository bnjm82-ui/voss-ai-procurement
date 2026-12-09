# Voss AI Procurement

KI-gestützte Beschaffung für die Bauwirtschaft (Schweiz, BKP SN 506 500, SIA 118): Agenten bereiten Ausschreibung, Angebotsvergleich und Vergabeempfehlung vor, Menschen geben nach klaren Regeln frei.

Grundlage ist das **Cockpit 2.0** (Prototyp mit synthetischem Referenzszenario). Ziel ist ein marktreifes Produkt: zuerst als Web-App (SaaS), danach als Desktop-App aus demselben Code. Der Fahrplan steht in [docs/ROADMAP.md](docs/ROADMAP.md).

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `packages/core` | Fachlogik in TypeScript: Freigabestufen A/B/C, Eskalationsregeln, Bestellfenster, Preisspiegel, Bewertung, Portfolio-KPI, CSV-Import. Mit Tests, inkl. Paritätstest gegen Cockpit 2.0. |
| `apps/web` | Cockpit-Oberfläche (Vite). Die Ansichten in `src/legacy` stammen aus Cockpit 2.0 und greifen über `src/bridge` auf die Fachlogik zu. |

## Entwicklung

Voraussetzung: Node.js 20 oder neuer.

```bash
npm install
npm run dev        # Cockpit lokal unter http://localhost:5173
npm test           # Unit-Tests der Fachlogik
npm run test:e2e   # Browser-Tests (Playwright), baut die App vorher
npm run build      # Produktions-Build nach apps/web/dist
```

Deep Links wie in Cockpit 2.0: `#/flow?k=281&s=2`, `#/bim?tab=3d`, `?demo=1` startet die Live-Demo.

## Hinweis zu den Daten

Alle Projekt-, Bieter- und Plandaten im Referenzszenario sind fiktiv. Die Agenten sind in diesem Stand noch simuliert.
