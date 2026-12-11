# Projektabwicklung: Nachträge, Rechnungen, Versicherungen

Ansicht **Abwicklung** (`#/abwicklung`) in Web-, Handy- und Desktop-App. Prüflogik in `packages/core/src/abwicklung.ts`.

## Was geprüft wird

| Bereich | Prüfung | Freigabe |
|---|---|---|
| Nachträge | Rechenfehler, Einheitspreise gegen Vertrags-/LV-Preise (SIA 118 Art. 86 ff.), neue Preise ohne Preisanalyse, Mehrmengen im Pauschalvertrag (Art. 41), Regie ohne Rapporte, nicht angezeigte Mehrkosten, kumulierte Nachtragsquote (über 10 % = eine Stufe höher) | Stufen A/B/C nach Betrag und Regelwerk-Schwellen |
| Rechnungen | Vertragswert inkl. anerkannter Nachträge, Leistungsstand laut Bauleitung, nicht freigegebene Nachträge, Rückbehalt (Art. 150), MWST 8,1 %, Schlussrechnung und Ablösung des Rückbehalts (Art. 151) | Stufen A/B/C nach Zahlbetrag |
| Versicherungen und Garantien | Betriebshaftpflicht (mind. CHF 5 Mio.), Bauwesen, Erfüllungsgarantie (10 %), Solidarbürgschaft/Garantieschein für Mängelhaftung (Art. 181) bis Ende Rügefrist | Ampel: rot fehlt/abgelaufen/zu tief, gelb läuft in 60 Tagen ab oder nur zugesagt |
| Compliance Nachunternehmer | Eignung (HR, MWST, Betreibungen), AHV/SUVA/BVG/Quellensteuer, Mindestlohn/GAV und Solidarhaftung (Art. 5 EntsG) | Pflicht vor Unterzeichnung |
| Gewährleistung | Rügefrist 2 Jahre (Art. 172 f.), Verjährung 5 Jahre ab Abnahme (Art. 180) | Gelb 90 Tage vor Ende Rügefrist |
| Vertragsunterzeichnung | Sperre, solange ein Pflichtnachweis fehlt oder die Bonität (Bieterprüfung) rot ist | „Als unterzeichnet erfassen“ erst danach |

Vorgaben (Rückbehalt und Sicherheit 10 %, ab Werkpreis CHF 500'000 5 %, höchstens CHF 2 Mio.) sind Standardwerte und je Vertrag überschreibbar (`rueckbehaltSatz`, `sicherheitSatz`). Prüfhilfe für Fachleute, keine Rechtsberatung.

## Stand

- Nachträge, Rechnungen und Nachweise sind **Demo-Daten** (fiktiv), abgeleitet aus den Bestbietern des Projekts. Entscheide und erfasste Nachweise werden im Browser gespeichert.
- Die „KI-Einschätzung“ ist regelbasiert und nachvollziehbar; die Entscheidung trifft immer ein Mensch.
- Für das Reporting stehen `window.VNACHTRAEGE` und `window.VRECHNUNGEN` bereit.
- Nächste Etappe: Speicherung und Prüfprotokoll auf dem Server, Bestätigung per Passkey wie bei Vergaben, Import von Rechnungen (QR-Rechnung/PDF) und Nachweisen.
