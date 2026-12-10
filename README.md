# Voss AI Procurement

KI-gestützte Beschaffung für die Bauwirtschaft (Schweiz, BKP SN 506 500, SIA 118): Agenten bereiten Ausschreibung, Angebotsvergleich und Vergabeempfehlung vor, Menschen geben nach klaren Regeln frei.

Grundlage ist das **Cockpit 2.0**. Ziel ist ein marktreifes Produkt: zuerst als Web-App (SaaS), danach als Desktop-App aus demselben Code. Der Fahrplan steht in [docs/ROADMAP.md](docs/ROADMAP.md).

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `packages/core` | Fachlogik in TypeScript: Freigabestufen A/B/C, Eskalationsregeln, Bestellfenster, Preisspiegel, Bewertung, Portfolio-KPI, CSV-Import. |
| `apps/api` | Server (Fastify): PostgreSQL, Mandanten, Login, Rollen, Freigaben, Regelwerk, Importe, Prüfprotokoll. Liefert auch die Web-App aus. |
| `apps/web` | Cockpit-Oberfläche (Vite). Mit Server: Anmeldung und gespeicherte Daten. Ohne Server: Offline-Demo mit dem fiktiven Referenzszenario. |

## Rollen und Freigaben

| Rolle | Darf |
| --- | --- |
| Einkauf | Daten lesen und importieren, Stufe A (autonome Vergabe) bestätigen |
| Einkaufsleitung | zusätzlich Stufe B freigeben, Prüfprotokoll lesen |
| Geschäftsleitung | zusätzlich Stufe C freigeben, Regelwerk ändern |
| Administration | Benutzer verwalten, Regelwerk, Prüfprotokoll; entscheidet nie über Vergaben |
| Nur lesen | Daten ansehen |

Jede Freigabe, Regeländerung, jeder Import und jede Anmeldung landet im Prüfprotokoll. Die Einträge sind per SHA-256 verkettet; die Datenbank verbietet Änderungen und Löschungen, und die Verwaltung zeigt an, ob die Kette intakt ist.

## Entwicklung

Voraussetzung: Node.js 20 oder neuer. Für die Entwicklung braucht es keine Datenbank: ohne `DATABASE_URL` läuft ein eingebettetes PostgreSQL (PGlite) im Speicher.

```bash
npm install
npm run dev:api    # Server auf :3000 mit Demo-Mandant (Passwort: demo-passwort oder $DEMO_PASSWORT)
npm run dev        # Oberfläche auf http://localhost:5173, /api geht an den Server
npm test           # Unit- und API-Tests
npm run test:e2e   # Browser-Tests: Offline-Demo und Serverbetrieb
```

Demo-Konten (fiktiv): `gl@demo.voss.ai` (Geschäftsleitung), `el@demo.voss.ai` (Einkaufsleitung), `einkauf@demo.voss.ai`, `lesen@demo.voss.ai`, `admin@demo.voss.ai`.

## Betrieb

```bash
POSTGRES_PASSWORD=… DEMO_PASSWORT=… docker compose up --build   # http://localhost:3000
```

| Variable | Bedeutung |
| --- | --- |
| `DATABASE_URL` | `postgres://…` (Pflicht mit `NODE_ENV=production`), sonst `memory://` oder ein Ordnerpfad für PGlite |
| `DEMO_PASSWORT` | legt beim ersten Start einen Demo-Mandanten an (nur wenn die Datenbank leer ist) |
| `COOKIE_SECURE` | `1` hinter HTTPS (Standard in Produktion) |
| `TRUST_PROXY` | `1`, wenn ein eigener Reverse-Proxy (TLS) davor steht, damit die Login-Bremse die echte IP sieht |
| `PORT`, `HOST`, `WEB_DIR` | Netzwerk und Ort der gebauten Web-App |

Einen Kunden-Mandanten anlegen:

```bash
ADMIN_PASSWORT=… DATABASE_URL=postgres://… npm run cli -w @voss/api -- mandant-anlegen "Firma AG" admin@firma.ch "Vorname Name"
```

## Hinweis zu den Daten

Alle Daten im Demo-Mandanten und in der Offline-Demo sind fiktiv. Die Agenten sind in diesem Stand noch simuliert (Etappe 3).
