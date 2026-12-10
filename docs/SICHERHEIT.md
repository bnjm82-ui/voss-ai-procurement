# Sicherheit: technische und organisatorische Massnahmen

## Anmeldung und Konten
- Passwörter mit scrypt (N=16384, r=8, p=1, Salt je Konto), mindestens 10 Zeichen. Vergleich in konstanter Zeit; auch für unbekannte E-Mails wird ein Hash geprüft, damit die Antwortzeit nichts verrät.
- **Zwei-Faktor-Anmeldung** mit Authenticator-App (TOTP nach RFC 6238, 30 s, ±1 Zeitfenster, jeder Code nur einmal). Der Mandant kann sie für alle verlangen; ohne Einrichtung gibt es dann keinen Zugriff auf Daten.
- **Passwort zurücksetzen** durch die Administration: Einmal-Passwort, das bei der nächsten Anmeldung ersetzt werden muss; alle Sitzungen der Person enden. Ein Versand per E-Mail ist bewusst noch nicht eingebaut (Phishing-Risiko, braucht Mail-Dienst); bei Bedarf später mit kurzlebigen Einmal-Links.
- Login-Bremse: 10 Versuche pro Minute und IP (einstellbar), fehlgeschlagene Anmeldungen im Prüfprotokoll.
- Sitzungen: zufälliges 256-bit-Token im Cookie `HttpOnly`, `SameSite=Strict`, `Secure` (hinter HTTPS); in der Datenbank nur als SHA-256. Ablauf nach 12 h. Passwortwechsel beendet die anderen Sitzungen, Deaktivieren alle.

- **Bestätigung von Entscheiden (Freigaben per Handy und im Cockpit):** Wer einen Passkey (Face ID, Fingerabdruck, Windows Hello) oder die Zwei-Faktor-Anmeldung eingerichtet hat, bestätigt jeden Entscheid frisch damit. Die Passkey-Herausforderung ist einmalig, 5 Minuten gültig und an Projekt, BKP-Paket und Art des Entscheids gebunden; der Server prüft Signatur, Herkunft (`APP_URL`) und Benutzerverifikation. Passkeys einrichten oder entfernen geht nur mit dem Passwort. Das Prüfprotokoll vermerkt, wie bestätigt wurde und ob vom Handy. Mit der Zwei-Faktor-Pflicht des Mandanten gilt die Bestätigung für alle.
- **Push-Mitteilungen:** Der Server sendet nur an die Push-Dienste von Apple, Google, Mozilla und Microsoft (`PUSH_HOSTS`), damit niemand ihn an interne Adressen schicken kann.

## Rechte
- Rollen Einkauf, Einkaufsleitung, Geschäftsleitung, Administration, Nur lesen. Jede Schreibaktion prüft das Recht auf dem Server.
- Freigaben nach Stufe A/B/C werden serverseitig mit dem Regelwerk des Mandanten neu berechnet; die Oberfläche kann das nicht umgehen. Die Administration entscheidet nie über Vergaben (Funktionstrennung).
- Pro Paket gibt es höchstens eine Freigabe (Datenbank-Index).

## Nachvollziehbarkeit
- Prüfprotokoll mit SHA-256-Hash-Kette je Mandant; ein Datenbank-Trigger sperrt Ändern und Löschen. Jede Abweichung wird in der Verwaltung und mit `cli pruefen` erkannt.
- Protokolliert: Anmeldungen, Freigaben samt Begründung und KI-Empfehlung, Regelwerk, Importe, Angebote, KI-Läufe mit Kosten, Benutzer- und Sicherheitsänderungen, Datenexporte.

## Web-Sicherheit
- Content-Security-Policy ohne fremde Quellen und ohne Inline-Skripte, `frame-ancestors 'none'`, HSTS, weitere Header über Helmet.
- CSRF: Schreibende Anfragen brauchen den Header `x-voss` (von fremden Seiten ohne CORS nicht setzbar) zusätzlich zu `SameSite=Strict`.
- Alle Eingaben mit zod geprüft; Datenbank nur mit Parametern (keine zusammengesetzten SQL-Texte aus Eingaben).
- Ausgaben in der Oberfläche maskiert; importierte CSV-Inhalte können keinen Code einschleusen (getestet). CSV-Exporte entschärfen Formeln (Schutz vor CSV-Injection in Excel).
- Uploads: Grössenlimit, Typprüfung (PDF-Signatur), Dateien werden nicht gespeichert, nur die geprüften Inhalte.

## KI
- Schlüssel nur als Umgebungsvariable auf dem Server, nie im Browser.
- Strukturierte Ausgaben nach festem Schema; die KI entscheidet nichts, sie bereitet vor. Ablehnungen und Fehler werden gemeldet und protokolliert.
- Angebotsinhalte gelten als nicht vertrauenswürdig: Sie werden als Dokument übergeben, nicht als Anweisung, und die Ergebnisse werden validiert.
- Monatsbudget je Mandant gegen Kostenmissbrauch.

## Betrieb
- Hosting in der Schweiz, TLS, Sicherungen verschlüsselt und an zweitem Standort, Wiederherstellung regelmässig getestet (siehe [BETRIEB.md](BETRIEB.md)).
- Zugriff auf Produktion nur für benannte Personen mit Zwei-Faktor, Zugriffe protokolliert.
- Abhängigkeiten monatlich aktualisieren, `npm audit` in der Routine; CI mit Typprüfung, Unit-, API- und Browser-Tests.

## Vor dem Markteintritt
- Externer Penetrationstest der gehosteten Umgebung.
- Responsible-Disclosure-Adresse (`security.txt`) veröffentlichen.
- Optional später: SSO über Microsoft Entra ID / SAML für grössere Kunden.
