# Kundenalltag: Einrichtung, Hilfe, Support, Status

Dieses Dokument beschreibt, was Kundinnen und Kunden im Alltag in der App finden und wie das Betriebsteam von Voss Support-Anfragen bearbeitet. Die Service-Zusagen stehen als **Entwurf** in [SLA-ENTWURF.md](SLA-ENTWURF.md).

## In der App (Web, Handy-App, Desktop-App)

| Bereich | Adresse | Wer | Was |
| --- | --- | --- | --- |
| Einrichtung | `#/start` | Administration, Geschäftsleitung, Einkaufsleitung | Vier Schritte mit Fortschritt: Firmendaten, Team einladen, erstes Projekt mit BKP-Paketen, Rollen und Freigabestufen prüfen. Neue Firmen ohne Projekt starten direkt hier. Solange etwas offen ist, zeigt die Seitenleiste den Stand. |
| Hilfe & Support | `#/hilfe` | alle, auch Offline-Demo | Hilfe-Center mit Artikeln, Kategorien und Suche (findet mit und ohne Umlaute). Tastenkürzel `?`. Artikel zu Funktionen des Firmenbetriebs erscheinen in der Offline-Demo nicht. |
| Produkt-Tour | Knopf im Hilfe-Center und in der Einrichtung | alle | hebt die Bereiche nacheinander hervor; Pfeiltasten, Esc. Beim ersten Besuch erscheint einmal ein Hinweis „Neu hier?“. |
| Support-Anfrage | `#/support` | alle Angemeldeten | Kategorie, Dringlichkeit, Betreff, Beschreibung, auf Wunsch technische Angaben (App-Art, Browser, zuletzt geöffnete Ansicht). Man sieht den Stand und Antworten des Supports. Die Administration sieht alle Anfragen ihrer Firma. In der Offline-Demo wird nichts verschickt, es erscheinen die Kontaktangaben. |
| Status | `#/status` | alle | prüft live Gerät (online?), Server, Datenbank und KI-Agenten; Link zur öffentlichen Statusseite, sobald `STATUS_URL` gesetzt ist. |

Einladen: Die App erzeugt ein Startpasswort (14 Zeichen, nur einmal sichtbar), das bei der ersten Anmeldung ersetzt werden muss, und einen Einladungstext zum Kopieren. Es werden **keine E-Mails verschickt**; das Passwort soll getrennt vom Einladungstext weitergegeben werden.

## Konfiguration (Umgebungsvariablen)

| Variable | Bedeutung |
| --- | --- |
| `SUPPORT_EMAIL` | E-Mail-Adresse des Supports, erscheint im Hilfe-Center |
| `SUPPORT_TELEFON` | Telefonnummer des Supports |
| `SUPPORT_ZEITEN` | Servicezeiten als Text, z. B. „Mo–Fr 08–17 Uhr“ |
| `STATUS_URL` | Adresse der unabhängigen öffentlichen Statusseite |

Ohne diese Variablen zeigt die App Platzhalter in eckigen Klammern („[Support-E-Mail folgt]“).

## Schnittstellen

| Methode und Pfad | Anmeldung | Zweck |
| --- | --- | --- |
| `GET /api/status` | nein | Zustand von Server, Datenbank, KI; Version. Ohne Mandanten- oder Benutzerdaten. Geeignet für eine Uptime-Überwachung. |
| `GET /api/support/kontakt` | nein | Kontaktangaben aus den Umgebungsvariablen |
| `GET /api/einrichtung` | ja | Stand der vier Schritte und Rechte der Person |
| `PUT /api/einrichtung/firma` | Administration | Firmendaten (Name, Adresse, PLZ/Ort, UID, Ansprechperson, Telefon) |
| `POST /api/einrichtung/einladen` | Administration | Konto mit Startpasswort anlegen |
| `POST /api/einrichtung/rollen-geprueft` | Administration oder Geschäftsleitung | Schritt 4 als geprüft vermerken |
| `POST /api/support/tickets` | ja (max. 10 pro Stunde) | Anfrage stellen |
| `GET /api/support/tickets` | ja | eigene Anfragen, Administration: alle der Firma |
| `POST /api/support/tickets/:id/erledigt` | ja | eigene Anfrage schliessen |

Alles Schreibende steht im Prüfprotokoll (`mandant.stammdaten`, `benutzer.angelegt`, `einrichtung.rollen`, `support.anfrage`, `support.status`). Support-Anfragen gehören zum Datenexport des Mandanten.

## Bearbeitung durch das Betriebsteam

Neue Anfragen landen in der Datenbank und als Zeile „Neue Support-Anfrage“ im Server-Log (mit Nummer, Firma, Kategorie, Dringlichkeit). Bearbeitet wird über die Kommandozeile:

```bash
npm run cli -w @voss/api -- tickets                    # alles, was nicht erledigt ist, dringendste zuerst
npm run cli -w @voss/api -- tickets beantwortet        # nach Status filtern
npm run cli -w @voss/api -- ticket 12                  # Anfrage ansehen
npm run cli -w @voss/api -- ticket 12 in_bearbeitung
npm run cli -w @voss/api -- ticket 12 beantwortet "Behoben in Version 0.2. Bitte Seite neu laden."
```

Die Antwort erscheint der Person in der App unter „Meine Anfragen“.

## Offen (Entscheid bei Voss)

- Kontaktangaben und Servicezeiten festlegen und als Umgebungsvariablen setzen.
- Öffentliche Statusseite bei einem unabhängigen Dienst einrichten (läuft weiter, wenn der eigene Server ausfällt) und `/api/status` dort überwachen.
- Benachrichtigung des Support-Teams bei neuen Anfragen (z. B. E-Mail oder Chat), sobald ein Mail-Dienst gewählt ist. Bis dahin: Server-Log beobachten oder `tickets` regelmässig aufrufen.
- Service-Zusagen festlegen ([SLA-ENTWURF.md](SLA-ENTWURF.md)) und rechtlich prüfen lassen.
