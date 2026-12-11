# Nachhaltigkeit und Übergabe

## Nachhaltigkeit (`#/co2`)
- CO₂-Bilanz je BKP-Paket: Menge × Emissionsfaktor (Herstellung und Entsorgung), amortisiert über die Nutzungsdauer nach SIA 2032. Pakete ohne Menge werden aus der Vergabesumme geschätzt (0,05 kg CO₂-eq je CHF). Ausstattung (BKP 9) nur informativ.
- Faktoren in `packages/core/src/nachhaltigkeit.ts` sind **Richtwerte** in der Grössenordnung der KBOB-Ökobilanzdaten. Für Minergie- oder SNBS-Nachweise zählen die aktuelle KBOB-Liste und das Nachweistool der Zertifizierungsstelle. Vor dem Einsatz bei Kunden: Faktoren mit der aktuellen KBOB-Liste abgleichen.
- Alternativen mit weniger CO₂ je Paket (z. B. Linoleum statt Vinyl, Recyclingbeton), Zielwert Erstellung und Betriebsannahmen je Projekt.
- Nachweise: Minergie, Minergie-ECO, SNBS Hochbau, GEAK Plus, ESG-Bericht. ESG-Bericht zum Drucken (PDF), Kennzahlen auch per `GET /api/projekte/:pid/esg`.

## Übergabe (`#/uebergabe`)
- Schlussabrechnung je Paket: Werkvertrag + Nachträge − Abzüge, Akonto, Restzahlung, Abnahmedatum. Freigabe nur durch den Server: bis Schwelle B Einkaufsleitung, darüber Geschäftsleitung; Eintrag im Prüfprotokoll. Freigegebene Abrechnungen sind gesperrt.
- Garantien und Fristen nach SIA 118 (sofern Vertragsbestandteil): Garantiefrist 2 Jahre, Verjährung 5 Jahre, Sicherheit (Solidarbürgschaft) in % der Schlussabrechnung. Werkvertrag geht vor.
- Wartungsplan je BKP mit Kalenderdatei (.ics) für Eigentümer und Verwaltung.
- Unterlagen je Projekt und Paket (Garantieschein, Revisionsunterlagen, SiNa, Inbetriebsetzungsprotokolle …) mit Dokumenten bis 3 MB (PDF, Bilder, Office, CSV, ZIP), in der Datenbank mit SHA-256.
- Übergabe an den Eigentümer bestätigt die Geschäftsleitung; mit offenen Punkten nur mit Vorbehalt. Danach ist alles gesperrt.
- Übergabedossier (ZIP): Inhaltsverzeichnis (HTML), Schlussabrechnung, Garantien, Wartungsplan (CSV, .ics), ESG-Bericht, CO₂-Bilanz und alle Dokumente.

## Technik
- Migration `010_nachhaltigkeit_uebergabe.sql`: Tabellen `projekt_abschluss` (JSON je Projekt und Bereich, mit Version gegen gleichzeitiges Überschreiben) und `uebergabe_dokument`.
- API: `GET /api/projekte/:pid/abschluss`, `PUT …/abschluss/:bereich`, `POST …/schlussabrechnung/:bkp/freigabe`, `POST …/uebergabe`, `POST|GET|DELETE …/dokumente`, `GET …/esg`. Beides ist im Datenexport des Mandanten enthalten.
- Offline-Demo: Daten im Browser, Dokumente nur bis zum Neuladen.
