# Betriebshandbuch

Für den Betrieb als SaaS durch Voss oder beim Kunden (eigene Installation).

## Zielbild
- **Hosting in der Schweiz**: Container (Dockerfile) plus verwaltetes PostgreSQL 17, beides im selben Schweizer Rechenzentrum. Infrage kommen z. B. Anbieter mit Rechenzentren in der Schweiz, die verwaltetes PostgreSQL und Container anbieten; die Wahl ist ein Geschäftsentscheid (Preis, Vertrag, Zertifizierungen).
- **TLS** am Reverse-Proxy oder Load-Balancer. Dann `COOKIE_SECURE=1` (Standard in Produktion) und `TRUST_PROXY=1`.
- **Ein Mandant pro Kundenfirma**. Daten sind in jeder Abfrage nach Mandant getrennt.

## Einrichtung
```bash
# Datenbank anlegen, dann:
DATABASE_URL=postgres://… npm run migrate -w @voss/api
ADMIN_PASSWORT=… DATABASE_URL=postgres://… npm run cli -w @voss/api -- mandant-anlegen "Firma AG" admin@firma.ch "Vorname Name"
```
Die Administration des Kunden legt danach die übrigen Konten in der Verwaltung an, setzt bei Bedarf die Zwei-Faktor-Pflicht und importiert Projekte und BKP-Pakete.

KI: `ANTHROPIC_API_KEY` als Geheimnis der Plattform setzen (nie ins Repository, nie in Tickets oder Chats). Ohne Schlüssel arbeiten die Agenten regelbasiert. Kosten begrenzt jeder Mandant mit dem Monatsbudget in der Verwaltung.

## Updates
1. Neue Version bauen (CI grün), Sicherung ziehen (`scripts/backup.sh`).
2. Container ersetzen. Migrationen laufen beim Start automatisch und sind nur additiv; eine fehlgeschlagene Migration bricht den Start ab und ändert nichts (Transaktion).
3. `npm run cli -w @voss/api -- pruefen` und Stichprobe in der Oberfläche.

## Sicherung und Wiederherstellung
- `scripts/backup.sh`: `pg_dump` im Custom-Format, Lesbarkeitsprüfung, Prüfsumme, optional verschlüsselt mit age (`BACKUP_AGE_RECIPIENT`), Aufbewahrung `BACKUP_TAGE` (Standard 30).
- Täglich per cron oder Plattform-Job; zusätzlich die Point-in-Time-Recovery des Datenbankanbieters einschalten.
- Kopie an einen zweiten Standort in der Schweiz, Schlüssel getrennt von den Sicherungen aufbewahren.
- **Wiederherstellungstest** mindestens quartalsweise: `scripts/restore.sh` in eine leere Datenbank, danach `cli pruefen` (prüft die Hash-Kette des Prüfprotokolls und zählt Projekte, Pakete, Entscheide). Die CI macht das bei jedem Lauf gegen PostgreSQL 17.
- Ziele (Vorschlag): Datenverlust höchstens 24 h (mit Point-in-Time-Recovery Minuten), Wiederanlauf innert 4 h.

## Überwachung
- `GET /api/health` prüft die Datenbank (200 = ok, 503 = Datenbank weg). Externe Prüfung jede Minute, Alarm bei zwei Fehlschlägen.
- Protokolle (JSON auf stdout): Fehler 5xx, Anmeldefehler-Häufung (429), KI-Fehler. Aufbewahrung 90 Tage, keine Passwörter oder Angebotsinhalte in den Protokollen.
- KI-Kosten: Übersicht je Mandant in der Verwaltung („KI-Agenten“), Budget pro Monat.

## Notfälle
| Lage | Vorgehen |
| --- | --- |
| Administration ausgesperrt | `npm run cli -w @voss/api -- passwort-zuruecksetzen admin@firma.ch` (setzt auch Zwei-Faktor zurück, wird protokolliert) |
| Telefon mit Authenticator verloren | Administration: Verwaltung → Benutzer → „2FA zurücksetzen“ |
| Verdacht auf Manipulation | Verwaltung → Prüfprotokoll zeigt „Kette intakt“ oder den ersten veränderten Eintrag; `cli pruefen` für alle Mandanten |
| KI-Anbieter gestört | Läufe schlagen fehl und werden protokolliert; Arbeit geht ohne KI weiter, Entscheide bleiben möglich. Mit `KI=simulation` ganz abschalten |
| Datenbank verloren | Neueste Sicherung mit `scripts/restore.sh` einspielen, `cli pruefen`, Kunden informieren |

## Wartung
- `npm run cli -w @voss/api -- aufraeumen` täglich (abgelaufene Sitzungen).
- Abhängigkeiten monatlich aktualisieren (`npm outdated`, `npm audit`), Basis-Image `node:22-slim` aktuell halten.
- Kündigung eines Kunden: Verwaltung → „Alle Daten exportieren“ übergeben, danach `npm run cli -w @voss/api -- mandant-loeschen <id> "Exakter Name"` (löscht alle Daten samt Prüfprotokoll; Sicherungen laufen nach der Aufbewahrungsfrist aus).
