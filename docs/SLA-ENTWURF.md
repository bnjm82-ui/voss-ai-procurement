# Service-Zusagen (SLA): ENTWURF

> **Entwurf, nicht verbindlich.** Diese Vorlage ist eine Arbeitsgrundlage für Voss. Sie enthält bewusst keine festgelegten Werte. Felder in eckigen Klammern entscheidet Voss; vor der Verwendung in Verträgen rechtlich prüfen lassen. Verbindlich ist allein der unterzeichnete Vertrag.

## 1. Geltungsbereich

Diese Zusagen gelten für den Betrieb von Voss AI Procurement als gehosteter Dienst (Web-App, Handy-App, Desktop-App mit Verbindung zum Server von Voss) für Kundinnen und Kunden mit gültigem Vertrag in der Stufe [Paket / Stufe].

Nicht erfasst: die Offline-Demo, Installationen auf eigenen Servern der Kundschaft, Störungen ausserhalb des Einflussbereichs von Voss (z. B. Internetzugang der Kundschaft, Ausfall von Drittanbietern wie dem KI-Dienst; die App arbeitet dann regelbasiert weiter).

## 2. Servicezeiten und Kontakt

| | |
| --- | --- |
| Servicezeiten | [Wochentage, Uhrzeiten, Zeitzone], ausgenommen [Feiertage, Kanton] |
| Kanäle | Support-Formular in der App (bevorzugt), E-Mail [Adresse], Telefon [Nummer] für Dringlichkeit „Kritisch“ |
| Sprache | [Deutsch / weitere] |

## 3. Verfügbarkeit

| | |
| --- | --- |
| Zielwert | [__] % pro Kalendermonat |
| Messung | [Messverfahren, z. B. externe Prüfung von `/api/status` alle [__] Minuten] |
| Ausgenommen | angekündigte Wartungen gemäss Ziffer 4, höhere Gewalt, [weitere] |
| Statusseite | [Adresse], unabhängig vom Produktionsserver |

## 4. Wartung

| | |
| --- | --- |
| Wartungsfenster | [Wochentag, Uhrzeit] |
| Ankündigung | mindestens [__] im Voraus, in der App und auf der Statusseite |
| Dringende Sicherheitsupdates | jederzeit möglich, Information [wann/wie] |

## 5. Dringlichkeit und Reaktionszeiten

Die Dringlichkeit wählt die Kundschaft im Support-Formular; Voss kann sie begründet anpassen. Die Definitionen entsprechen dem Hilfe-Artikel „Wie dringend ist meine Anfrage?“.

| Dringlichkeit | Beschreibung | Erste Reaktion | Ziel für Umgehung oder Lösung |
| --- | --- | --- | --- |
| Kritisch | niemand kann arbeiten, oder Daten scheinen falsch/verloren | [__] | [__] |
| Hoch | wichtige Funktion ohne Umweg gestört | [__] | [__] |
| Normal | Fehler mit Umweg, Bedienungsfrage | [__] | [__] |
| Niedrig | Wunsch, Verbesserungsidee | [__] | keine Zusage |

Reaktionszeiten laufen [nur innerhalb der Servicezeiten / rund um die Uhr für „Kritisch“].

## 6. Daten

| | |
| --- | --- |
| Datenstandort | [Rechenzentrum, Land] (Hosting-Entscheid offen) |
| Datensicherung | [Häufigkeit], Aufbewahrung [Dauer], Wiederherstellungstest [Häufigkeit] |
| Wiederherstellung | Ziel: Datenverlust höchstens [__] (RPO), Wiederanlauf innert [__] (RTO) |
| Datenexport | jederzeit durch die Administration in der App (JSON); bei Vertragsende [Frist] |
| Löschung | nach Vertragsende und Übergabe des Exports innert [Frist] |

## 7. Folgen bei Nichteinhaltung

[Gutschriften, Berechnung, Obergrenze, Vorgehen zur Geltendmachung]. Weitere Ansprüche richten sich nach dem Vertrag.

## 8. Änderungen

[Wie und mit welcher Frist Voss diese Zusagen ändern kann.]
