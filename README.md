# Voss AI Procurement

KI-gestützte Beschaffung für die Bauwirtschaft (Schweiz, BKP SN 506 500, SIA 118): Agenten bereiten Ausschreibung, Angebotsvergleich und Vergabeempfehlung vor, Menschen geben nach klaren Regeln frei.

Grundlage ist das **Cockpit 2.0**. Ziel ist ein marktreifes Produkt: zuerst als Web-App (SaaS), danach als Desktop-App aus demselben Code. Der Fahrplan steht in [docs/ROADMAP.md](docs/ROADMAP.md).

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `packages/core` | Fachlogik in TypeScript: Freigabestufen A/B/C, Eskalationsregeln, Bestellfenster, Preisspiegel, Bewertung, Portfolio-KPI, CSV-Import. |
| `apps/api` | Server (Fastify): PostgreSQL, Mandanten, Login, Rollen, Freigaben, Regelwerk, Importe, Prüfprotokoll. Liefert auch die Web-App aus. |
| `apps/web` | Cockpit-Oberfläche (Vite). Mit Server: Anmeldung und gespeicherte Daten. Ohne Server: Offline-Demo mit dem fiktiven Referenzszenario. |

## Oberfläche

- **Landingpage** (Offline-Demo ohne Adresse, sonst `#/landing`): erklärt das Produkt in 30 Sekunden mit einer automatisch ablaufenden Produkt-Tour, spricht Investoren und Banken, Versicherer und Institute, Bauherren und Entwickler, Architektur und Planung, GU/TU und den Einkauf einzeln an und zeigt die Vertrauenssignale.
- **Executive-Übersicht mit Rollen**: Investor & Bank (Prognose, Mittelabfluss, Risiken, Governance), Bauherr & Entwickler, Architektur & Planung (Modell, Fristen), GU / TU & Bau (Vergabeerfolg, Durchlaufzeit), Einkauf (Freigaben, Fristen). Im Serverbetrieb folgt die Startansicht der Rolle des Benutzers; `#/home?rolle=investor` öffnet eine Ansicht direkt.
- **KI-Lagebericht und „Frag das Projekt“** (⌘K oder `/`): Fragen in Alltagssprache zu Kosten, Risiken, Freigaben, Fristen, Mittelabfluss oder einem Paket. Jede Antwort zeigt Rechenweg, Quellen mit Link und eine Sicherheit. Im Serverbetrieb mit KI-Zugang beantwortet Claude die Frage (`POST /api/projekte/:pid/frage`) ausschliesslich aus den Projektdaten des Servers; jeder Lauf steht mit Kosten im KI-Protokoll und zählt aufs KI-Budget. Ohne Schlüssel, in der Offline-Demo oder wenn die KI nicht antwortet, rechnet die Oberfläche die Antwort selbst aus den Projektdaten und sagt das dazu.
- **Empfehlungen mit Quellen**: Die Freigabe zeigt, worauf die Empfehlung beruht (Preisspiegel, Bewertung, Bieterliste, Modell, Regelwerk) und wie sicher sie ist.
- **Gestaltung**: heller Standard und dunkler Modus, eine Akzentfarbe, Schrift Inter (lokal ausgeliefert, kein externer Abruf), dezente Bewegung, die bei „Bewegung reduzieren“ entfällt. Im Gebäudemodell leuchtet ein Paket beim Überfahren der Legende auf.

## Kundenalltag: Einrichtung, Hilfe, Support, Status

- **Geführte Einrichtung** (`#/start`): Firmendaten, Team einladen (Startpasswort, das bei der ersten Anmeldung ersetzt werden muss), erstes Projekt mit BKP-Paketen, Rollen und Freigabestufen prüfen. Neue Firmen ohne Projekt starten direkt dort; die Seitenleiste zeigt den Stand, bis alles erledigt ist.
- **Hilfe-Center** (`#/hilfe`, Taste `?`): Artikel mit Kategorien und Suche, auch offline und in der Desktop-App. **Produkt-Tour** durch die Bereiche, beim ersten Besuch einmal angeboten.
- **Support-Anfrage** (`#/support`): geht im Firmenbetrieb direkt an den Server (Ticket-Eingang), mit Stand und Antwort in der App; das Betriebsteam bearbeitet sie per Kommandozeile.
- **Status** (`#/status`, öffentlich `GET /api/status`): Gerät, Server, Datenbank und KI live geprüft.
- Kontaktangaben über `SUPPORT_EMAIL`, `SUPPORT_TELEFON`, `SUPPORT_ZEITEN`, `STATUS_URL`, sonst Platzhalter. Service-Zusagen nur als **Entwurf**: [docs/SLA-ENTWURF.md](docs/SLA-ENTWURF.md). Details: [docs/SUPPORT.md](docs/SUPPORT.md).

## KI-Agenten

| Agent | Aufgabe |
| --- | --- |
| Angebot lesen | liest Unternehmerangebote (PDF, Text) und überträgt Positionen, Preise, Fristen und Vorbehalte in eine feste Struktur, zugeordnet zum LV |
| Analyse | prüft den Preisspiegel (Spekulationspreise, Lücken, Budget, Termine), empfiehlt einen Bieter mit Begründung, nennt Risiken, Verhandlungsziele und Rückfragen |

Die Agenten nutzen die Claude-API (Modell `claude-opus-5-5`, strukturierte Ausgabe, automatischer Fallback bei Ablehnung). Ohne Zugang arbeiten sie regelbasiert: CSV-Angebote lassen sich dann trotzdem einlesen, die Analyse folgt festen Regeln. Jeder Lauf wird mit Tokens und Kosten protokolliert; die Geschäftsleitung kann ein Monatsbudget setzen. Entschieden wird immer durch Menschen nach Freigabestufe; weicht die Freigabe von der KI-Empfehlung ab, steht das im Prüfprotokoll.

## Projekte, Import und Exporte

- **Projekt anlegen** (Einkaufsleitung, Geschäftsleitung, Administration): beim ersten Start oder in der Verwaltung. Bei mehreren Projekten wechselt man im Benutzerfeld.
- **BKP-Pakete importieren** als CSV (Semikolon oder Komma, UTF-8 oder Excel-Windows-Zeichensatz). Pflicht: `BKP`, `Bezeichnung`, `Budget`; optional `Menge`, `Vertragsart` (L, W, LW), `Angebot`, `Kraljic`, `Neuer Lieferant`, `Lieferzeit Wochen`, `Montage KW`, `Quelle`. Fehler werden pro Zeile gemeldet; vorhandene Pakete werden aktualisiert, bereits vergebene bleiben unverändert. Eine Vorlage gibt es in der Oberfläche.
- **Bestangebot**: Sobald Angebote eingelesen sind, gilt der Betrag des bestplatzierten Bieters als Angebot des Pakets; damit folgt die Freigabestufe dem echten Wert.
- **Exporte**: Preisspiegel je Paket und alle Vergaben eines Projekts als CSV (Excel-tauglich, gegen Formel-Einschleusung geschützt); Vergabeantrag je Paket zum Drucken oder als PDF (Browser-Druck) mit Vergleich, Analyse, bisherigen Entscheiden und Unterschriftsfeldern.

## Finanzen für Banken und Investoren

Ansicht „Finanzen“ (`#/finanzen`), lesbar auch mit der Rolle „Nur lesen“ (Investoren, Banken):

- **Endkosten- und Terminprognose**: Vergaben zum Vergabebetrag, offene Pakete zum Bestangebot, genehmigte und gewichtete offene Nachträge, Reserve. Ampel für Kosten und Termin (Schwellen einstellbar), Herleitung als Brückendiagramm, Verlauf je Monatsbericht, Prognose je BKP-Paket. Überschrittene Bestellfristen verschieben die Montage.
- **Baukredit**: Kreditlimite, Eigenmittel, fünf Tranchen nach Baufortschritt mit Nachweisen (Baubewilligung, Rechnungen, Fotos, Bestätigung Bauleitung usw., belegbar mit Dokumenten aus dem Datenraum). Beantragen und Auszahlungen verbuchen nur die Geschäftsleitung; Abrufgesuch an die Bank zum Drucken. Deckung Eigenmittel + Kredit gegen Prognose.
- **Investoren-Monatsbericht**: Ampeln, Zusammenfassung, Kennzahlen gegen Vormonat, Prognose, Mittelabfluss, Baukredit, Risiken, Governance, Datenraum-Index; drucken oder als PDF speichern. Beim Ausstellen werden die Kennzahlen eingefroren (Archiv, Prüfprotokoll).
- **Datenraum** für Due Diligence: Ordner nach üblicher Gliederung, Versionen, SHA-256-Prüfsumme, vertrauliche Dokumente, jeder Abruf im Zugriffsprotokoll; Auslieferung immer als Download.

Nachträge kommen aus der Nachtragsprüfung (`window.VNACHTRAEGE`, serverseitig `ladeNachtraegeFuerPrognose`), sobald diese Daten auf dem Server liegen. Migration `011_finanzierung.sql`.

## Schnittstellen

Alles in der Verwaltung unter „Schnittstellen“, Details in [docs/SCHNITTSTELLEN.md](docs/SCHNITTSTELLEN.md).

- **Abacus und SAP**: freigegebene Vergaben als Bestellungen exportieren: Abacus (CSV), SAP (CSV mit den Feldern EKKO/EKPO) und SAP-IDoc ORDERS05 (XML). Buchungskreis, Einkaufsorganisation, Werk, MWST usw. stellt die Geschäftsleitung einmal ein.
- **E-Mail-Benachrichtigungen**: „Freigabe wartet“ an die zuständige Stufe nach jeder Analyse, „Vergabe entschieden“ an Einkauf und Einkaufsleitung. Versand über den eigenen Mailserver (SMTP); ohne Mailserver und im Demo-Mandanten nur im Postausgang. Jede Person kann Mails für sich abschalten.
- **simap.ch**: öffentliche Ausschreibungen über die offizielle Lese-Schnittstelle von simap suchen, auf die Merkliste setzen und als Projekt anlegen. Kein Auslesen der Webseiten.
- **Eigenes IFC-Modell** (Gebäudemodell → „Eigenes IFC“): IFC 2x3/4 im Browser öffnen, in 3D ansehen und die Bauteile den BKP-Paketen zuordnen (BKP-Klassifikation, Merkmal „BKP“ oder Vorschlag nach Bauteiltyp) mit Mengen aus dem Modell. Die Datei wird nicht hochgeladen. Ein fiktives Beispielmodell liegt bei (`npm run ifc-beispiel -w @voss/web` erzeugt es neu).

## Planung: Planfreigaben und Kostenschätzung nach eBKP-H

Ansicht **Planung** (`#/planung`), Details in [docs/PLANUNG.md](docs/PLANUNG.md).

- **Planregister und Planfreigaben**: Jeder Plan hat Revisionen (Index A, B, C …). Zuerst prüft die Planung, danach entscheidet die Bauherrschaft, sobald eine Revision Kosten oder Termine verändert. Die Stufe der Bauherrschaft folgt dem Betrag der Kostenfolge (dieselben Wertgrenzen A/B/C wie bei Vergaben, Terminfolge über 10 Arbeitstage mindestens B). Vier-Augen-Prinzip: Wer erfasst hat, gibt nicht selbst frei; niemand unterschreibt für beide Seiten. Das Register zeigt den gültigen Planstand und wer ihn freigegeben hat; jede Revision und Unterschrift steht im Prüfprotokoll.
- **Kostenfolge von Änderungen**: je BKP-Paket (optional mit eBKP-H-Elementgruppe), Grund der Änderung (Bauherrschaft, Planungsfehler mit Regress-Hinweis, Behörde, Unvorhergesehenes, Optimierung). Solange ein Paket nicht vergeben ist, wirkt die Änderung aufs Budget, danach als Nachtrag.
- **Kostenschätzung nach eBKP-H (SN 506 511)** aus dem IFC-Modell: Mengen aus dem Modell (Volumen, Fläche, Stück; bei fehlendem Volumen Ersatzeinheit), eBKP-H-Klassifikation oder Merkmal im Modell hat Vorrang, sonst Zuordnung nach Bauteiltyp (Aussenwand = C02 + E02 + G03). Technik (D) über die Geschossfläche, Zuschläge B, V, W, Y und MWST, Bandbreite nach Phase (±25/15/10 %). Kennwerte und Zuschläge in der Tabelle anpassbar, Stände speichern und vergleichen, Export als CSV. Die mitgelieferten Kennwerte sind fiktive Richtwerte.

## Rollen und Freigaben

| Rolle | Darf |
| --- | --- |
| Einkauf | Daten lesen und importieren, Stufe A (autonome Vergabe) bestätigen |
| Einkaufsleitung | zusätzlich Stufe B freigeben, Prüfprotokoll lesen |
| Geschäftsleitung | zusätzlich Stufe C freigeben, Regelwerk ändern |
| Administration | Benutzer verwalten, Regelwerk, Prüfprotokoll; entscheidet nie über Vergaben |
| Nur lesen | Daten ansehen |

Jede Freigabe, Regeländerung, jeder Import und jede Anmeldung landet im Prüfprotokoll. Die Einträge sind per SHA-256 verkettet; die Datenbank verbietet Änderungen und Löschungen, und die Verwaltung zeigt an, ob die Kette intakt ist.

## Desktop-App

Windows, macOS und Linux über Tauri: verbindet sich mit dem Server des Unternehmens oder startet die Offline-Demo. Bauen und Signieren: [docs/DESKTOP.md](docs/DESKTOP.md).

## Handy-App

Die Web-App lässt sich auf iPhone und Android wie eine App auf den Home-Bildschirm legen (iPhone: in Safari Teilen, dann „Zum Home-Bildschirm“; Android: in Chrome „App installieren“). Sie startet dann ohne Browserleiste direkt im Cockpit und läuft nach dem ersten Aufruf auch ohne Netz als Offline-Demo. Mit Server meldet man sich wie im Browser an; Anmeldung und Projektdaten werden nie offline zwischengespeichert. Die Symbole entstehen aus `apps/web/public/icons/icon.svg` mit `npm run icons -w @voss/web`. Die öffentliche Demo wird bei jedem Merge in `main` auf GitHub Pages aktualisiert (`.github/workflows/pages.yml`).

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
| `LOGIN_LIMIT` | Anmeldeversuche pro Minute und IP (Standard 10) |
| `APP_URL` | öffentliche Adresse der App, z. B. `https://app.voss.ai`. Grundlage für Passkeys (Face ID, Fingerabdruck); ohne Angabe aus der Anfrage abgeleitet |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_KONTAKT` | Schlüssel für Push-Mitteilungen aufs Handy (`npx web-push generate-vapid-keys`). Ohne Angabe erzeugt der Server sie einmalig und legt sie in der Datenbank ab |
| `ANTHROPIC_API_KEY` | schaltet die KI-Agenten und „Frag das Projekt“ über Claude ein (ohne: regelbasiert bzw. berechnet). Nur als Umgebungsvariable beim Hosting setzen, nie ins Repository |
| `KI_MODELL` | anderes Claude-Modell, Standard `claude-opus-5-5` |
| `KI` | `simulation` schaltet die KI trotz Schlüssel ab |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Mailserver für Benachrichtigungen (ohne: nur Postausgang). `SMTP_SECURE=1` für TLS ab Verbindungsbeginn (Port 465); STARTTLS ist sonst Pflicht |
| `APP_URL` | Adresse der Web-App für Links in E-Mails |
| `SIMAP` | `demo` zeigt fiktive Ausschreibungen statt simap.ch (Standard: live, der Server braucht Zugriff auf www.simap.ch) |
| `BONITAET` | Bonitätsauskünfte: `demo` (Standard, fiktiv), `zefix` (Handelsregister), `creditreform`, `crif`, `moneyhouse` (siehe docs/SCHNITTSTELLEN.md) |
| `ZEFIX_BENUTZER`, `ZEFIX_PASSWORT` | Zugang zur Zefix-REST-Schnittstelle (beim Handelsregisteramt beantragen), für `BONITAET=zefix` |
| `BONITAET_URL`, `BONITAET_SCHLUESSEL` | Zugang zur Auskunftei aus dem Vertrag, für `creditreform`, `crif`, `moneyhouse` |
| `PORT`, `HOST`, `WEB_DIR` | Netzwerk und Ort der gebauten Web-App |
| `SUPPORT_EMAIL`, `SUPPORT_TELEFON`, `SUPPORT_ZEITEN`, `STATUS_URL` | Kontaktangaben im Hilfe-Center und Link zur öffentlichen Statusseite (ohne: Platzhalter) |

Sicherheit: Zwei-Faktor-Anmeldung (Authenticator-App, je Mandant als Pflicht einstellbar), Passwort-Reset durch die Administration mit Einmal-Passwort, Datenexport je Mandant, Prüfprotokoll als CSV. Details: [docs/SICHERHEIT.md](docs/SICHERHEIT.md), [docs/DATENSCHUTZ.md](docs/DATENSCHUTZ.md), Betrieb mit Sicherung, Wiederherstellung und Notfällen: [docs/BETRIEB.md](docs/BETRIEB.md).

Kommandozeile (`npm run cli -w @voss/api -- …`): `migrate`, `seed-demo`, `mandant-anlegen`, `pruefen` (Prüfprotokoll aller Mandanten), `passwort-zuruecksetzen`, `mandant-loeschen`, `aufraeumen`, `tickets` und `ticket` (Support-Eingang, siehe [docs/SUPPORT.md](docs/SUPPORT.md)). Sicherung: `scripts/backup.sh`, `scripts/restore.sh`.

Einen Kunden-Mandanten anlegen:

```bash
ADMIN_PASSWORT=… DATABASE_URL=postgres://… npm run cli -w @voss/api -- mandant-anlegen "Firma AG" admin@firma.ch "Vorname Name"
```

## Hinweis zu den Daten

Alle Daten im Demo-Mandanten und in der Offline-Demo sind fiktiv. Ohne KI-Zugang arbeiten die Agenten regelbasiert; die Erzählung im Live-Ablauf (Schritt Agenten) bleibt eine Vorführung.
