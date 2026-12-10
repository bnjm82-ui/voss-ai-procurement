# Datenschutz (revDSG und DSGVO)

> Arbeitsgrundlage für die Dokumente gegenüber Kunden. Vor dem Markteintritt durch eine Fachperson für Datenschutzrecht prüfen lassen; das hier ersetzt keine Rechtsberatung.

## Rollen
- **Kunde** (Bau- oder Generalunternehmung): Verantwortlicher für die Daten seiner Projekte, Bieter und Mitarbeitenden.
- **Voss** als SaaS-Anbieter: Auftragsbearbeiter (Art. 9 revDSG, Art. 28 DSGVO). Braucht einen **Auftragsbearbeitungsvertrag (AVV)** mit jedem Kunden.
- **Unterauftragsbearbeiter**: Hosting und Datenbank (Schweiz), bei eingeschalteter KI Anthropic (Claude-API).

## Welche Personendaten
| Daten | Zweck | Wo |
| --- | --- | --- |
| Benutzerkonten: Name, geschäftliche E-Mail, Rolle, Passwort-Hash, ggf. Zwei-Faktor-Geheimnis | Anmeldung, Rechte, Nachvollziehbarkeit | Datenbank |
| Prüfprotokoll: wer hat wann was entschieden, IP-Adresse bei Anmeldung | Nachweis der Vergaben (Revision, Compliance) | Datenbank, nicht änderbar |
| Bieterdaten: Firmenname, Ort, Bewertung, Zertifikate | Beschaffung | Datenbank |
| Angebote: Inhalte von PDFs/CSV, darin ggf. Namen und Kontaktdaten von Ansprechpersonen | Preisspiegel, Analyse | Datenbank (strukturiert); die Datei selbst wird nicht gespeichert |

Keine besonders schützenswerten Personendaten vorgesehen. Angebote enthalten vor allem Geschäftsdaten (Preise), die vertraulich, aber meist keine Personendaten sind.

## KI und Bekanntgabe ins Ausland
- Mit KI-Schlüssel gehen Angebotsinhalte und Paketdaten zur Verarbeitung an die Claude-API von Anthropic (Rechenzentren ausserhalb der Schweiz, i. d. R. USA). Das ist eine Bekanntgabe ins Ausland (Art. 16 revDSG, Kapitel V DSGVO).
- Vor dem Einsatz klären und im AVV und in der Unterauftragsbearbeiter-Liste festhalten: aktuelle kommerzielle Bedingungen und Datenschutz-Zusatzvereinbarung von Anthropic (Datenverwendung für Training, Aufbewahrungsdauer, Standardvertragsklauseln bzw. anerkannter Rahmen), ggf. Zero-Data-Retention-Option.
- Ein Kunde kann die KI für seinen Mandanten sperren (Monatsbudget USD 0 in der Verwaltung); eine ganze Installation läuft mit `KI=simulation` ohne KI. Die Software funktioniert dann regelbasiert.
- Gesendet wird nur, was der Auftrag braucht: das Angebot bzw. Preisspiegel, Paket und Bieter-Kennzahlen. Keine Benutzerkonten, keine Passwörter.

## Push-Mitteilungen aufs Handy

Mitteilungen laufen über den Push-Dienst des Handy-Herstellers (Apple, Google; Server teils ausserhalb der Schweiz). Der Inhalt ist Ende-zu-Ende verschlüsselt und bewusst knapp: BKP-Nummer, Bezeichnung und Freigabestufe, keine Beträge oder Bieternamen. Gespeichert werden je Gerät nur die Push-Adresse und ihre Schlüssel; Ausschalten in der App löscht sie.

## Grundsätze in der Software
- **Datensparsamkeit**: keine Tracking- oder Analyse-Dienste, keine Drittanbieter-Skripte, keine Werbe-Cookies. Es gibt genau ein technisch notwendiges Sitzungs-Cookie (`voss_sid`, HttpOnly, 12 h). Ein Cookie-Banner ist dafür nicht nötig.
- **Zugriff nach Rolle**, Mandantentrennung in jeder Abfrage.
- **Auskunft und Herausgabe**: Verwaltung → „Alle Daten exportieren“ (JSON, maschinenlesbar).
- **Löschung**: Benutzer deaktivieren (bleibt im Prüfprotokoll als Name erhalten, weil Vergaben nachweisbar bleiben müssen). Mandant löschen (Betrieb, `cli mandant-loeschen`) entfernt alle Daten; Sicherungen laufen nach der Frist aus.
- **Aufbewahrung**: Vergabeunterlagen und Prüfprotokoll gemäss Aufbewahrungspflicht des Kunden (geschäftsrelevante Unterlagen in der Schweiz i. d. R. 10 Jahre, Art. 958f OR). Abgelaufene Sitzungen werden gelöscht.
- **Sicherheit**: siehe [SICHERHEIT.md](SICHERHEIT.md).

## Dokumente vor Markteintritt
1. Datenschutzerklärung der Website und der App.
2. AVV-Vorlage mit Anhang „Technische und organisatorische Massnahmen“ (aus SICHERHEIT.md) und Liste der Unterauftragsbearbeiter.
3. Verzeichnis der Bearbeitungstätigkeiten (Voss als Auftragsbearbeiter).
4. Prozess für Datenschutzverletzungen: Meldung an Kunden ohne Verzug; der Kunde meldet dem EDÖB bzw. der Aufsichtsbehörde (DSGVO: 72 h).
5. AGB und Leistungsbeschreibung (Verfügbarkeit, Support, Datenrückgabe bei Vertragsende).
