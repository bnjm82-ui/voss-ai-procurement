# Fahrplan: vom Cockpit 2.0 zum marktreifen Produkt

Entscheid (Dezember 2026): **zuerst Web-App (SaaS) mit Server, danach Desktop-App** aus demselben Code.

## Etappe 1: Fundament ✓
- Cockpit 2.0 unverändert ins Repository übernommen (eigener Commit als Ausgangspunkt).
- Fachlogik aus `engine.js`, `store.js`, `data.js` nach `packages/core` (TypeScript) gezogen.
- Paritätstest: Für alle 30 BKP-Pakete liefert die neue Logik exakt dieselben Freigabestufen, Preisspiegel, Bewertungen und KPI wie Cockpit 2.0.
- CSV-Import gehärtet: BKP-Nummern, Bewertungen und Nachhaltigkeitsklassen werden geprüft. Vorher konnte eine präparierte Bieterliste Code in die Oberfläche einschleusen und eine Bewertung über 5 die Bieteransicht zum Absturz bringen.
- Build mit Vite, three.js als Abhängigkeit statt Kopie, fehlender Service Worker entfernt.
- CI: Typprüfung, Unit-Tests, Build, Browser-Tests aller Ansichten.

## Etappe 2: Server, Daten, Benutzer ✓
- API (Fastify, TypeScript) und PostgreSQL für Projekte, BKP-Pakete, LV, Bieter, Freigaben; für Entwicklung und Tests eingebettetes PostgreSQL (PGlite).
- Mandantenfähigkeit (eine Firma = ein Mandant), Login mit serverseitigen Sitzungen (HttpOnly-Cookie, scrypt, Login-Bremse, CSRF-Schutz).
- Rollen Einkauf, Einkaufsleitung, Geschäftsleitung, Administration, Nur lesen; Freigabe nach Stufe A/B/C wird auf dem Server geprüft.
- Prüfprotokoll mit Hash-Kette, durch die Datenbank gegen Änderung und Löschung gesperrt.
- Regelwerk je Mandant gespeichert; Importe von Bieterliste und LV über die API.
- Oberfläche: Anmeldung, Benutzerfeld, Ansicht „Verwaltung“ (Konto, Benutzer, Prüfprotokoll); Offline-Demo bleibt ohne Server nutzbar.
- Docker-Image und docker-compose mit PostgreSQL.
- Offen für später: Projekte und BKP-Pakete eines Kunden selbst anlegen oder importieren (Etappe 4), Projektauswahl bei mehreren Projekten, Passwort vergessen per E-Mail, Zwei-Faktor-Anmeldung (Etappe 5).

## Etappe 3: Echte Agenten ✓
- Agent „Angebot lesen“: PDF- und Textangebote über die Claude-API in eine feste Struktur (Positionen, Preise, Fristen, Vorbehalte), zugeordnet zum LV; CSV-Angebote auch ohne KI.
- Preisspiegel aus echten Angeboten: Zuordnung über Positionsnummer und Text, fehlende Positionen zum KV-Preis zugeschlagen, Spekulations- und Ausreisserpreise ab drei Angeboten.
- Agent „Analyse“: Empfehlung mit Begründung, Risiken, Verhandlungsziele, Rückfragen; Mensch entscheidet, Abweichungen von der Empfehlung im Prüfprotokoll.
- Jeder KI-Lauf mit Modell, Tokens, Kosten, Dauer und Status protokolliert; Monatsbudget je Mandant.
- Ohne KI-Zugang regelbasiert, damit Demo und Tests ohne Schlüssel laufen.

## Etappe 4: Datenanbindung im Bau
- Import von Bieterlisten und LV (CSV/Excel, SIA 451), IFC-Modell statt Referenzgebäude.
- Export: Preisspiegel, Vergabeantrag als PDF, Ausschreibungsunterlagen.
- E-Mail-Versand der Anfragen an Bieter und Eingang der Angebote.

## Etappe 5: Betrieb und Markteintritt
- Hosting in der Schweiz, Backups, Monitoring, Sicherheitsprüfung.
- Datenschutz nach revDSG/DSGVO, AGB, Auftragsverarbeitung.
- Onboarding, Demo-Mandant mit Referenzszenario, Preismodell.
- Desktop-App (Tauri) aus dem Web-Code.
