# Schnittstellen

Alle Schnittstellen lassen sich ohne Zugangsdaten ausprobieren: im Demo-Mandanten werden keine Mails verschickt, simap kann Demo-Beispiele zeigen, und für IFC liegt ein Beispielmodell bei.

## Bestellungen für Abacus und SAP

Export je Projekt (Verwaltung → Schnittstellen), nur freigegebene Vergaben, eine Bestellung je BKP-Paket.

| Format | Adresse | Inhalt |
| --- | --- | --- |
| Abacus (CSV) | `GET /api/projekte/:pid/export/erp/abacus.csv` | Mandant, Belegnummer `V-<Projekt>-<BKP>`, Belegdatum, Kreditor-Nr., Kreditor, Projekt, Kostenstelle, Kostenart (BKP), Text, Betrag netto, MWST-Code/Satz/Betrag, brutto, Währung, Freigabestufe, freigegeben durch |
| SAP (CSV) | `…/erp/sap.csv` | Felder wie EKKO/EKPO: IHREZ, BSART, BUKRS, EKORG, EKGRP, LIFNR, BEDAT, WAERS, EBELP, TXZ01, MATKL, WERKS, MENGE, MEINS, NETPR, PEINH, KNTTP, PS_PSP_PNR |
| SAP IDoc (XML) | `…/erp/sap-orders05.xml` | eine IDoc ORDERS05 (Nachrichtentyp ORDERS) je Bestellung: EDI_DC40, E1EDK01, E1EDK14 (011 Buchungskreis, 014 Einkaufsorganisation, 009 Einkäufergruppe, 013 Bestellart), E1EDK03, E1EDKA1 (LF), E1EDK02, E1EDP01 mit E1EDP19, E1EDS01 |

CSV: Semikolon, UTF-8 mit BOM, Beträge mit Punkt, gegen Formel-Einschleusung geschützt. Die Kreditor-Nr. ist die Nummer aus der Bieterliste. Einstellungen (Geschäftsleitung, Administration): MWST-Satz (Standard 8,1 %), Abacus-Mandant, MWST-Code, Kostenstelle, SAP-Organisationsdaten, Mengeneinheit, IDoc-Partner. Jeder Export steht im Prüfprotokoll.

Die genaue Feldzuordnung hängt von der Einrichtung beim Kunden ab (Abacus-Importprofil bzw. SAP Migrationscockpit, LSMW oder IDoc-Eingang). Vor dem Produktivbetrieb mit dem ERP-Partner einmal mit einer Testbestellung prüfen.

## E-Mail-Benachrichtigungen

| Anlass | Empfänger |
| --- | --- |
| Analyse eines Pakets liegt vor („Freigabe wartet“) | die Rolle, die auf der Stufe entscheidet (A Einkauf, B Einkaufsleitung, C Geschäftsleitung) |
| Vergabe freigegeben, zurück an Verhandlung, abgelehnt | Einkauf und Einkaufsleitung |
| Test-Mail | die Administration selbst |

Die auslösende Person bekommt keine Mail. Jede Person kann Mails in der Verwaltung abschalten. Alle Mails stehen im Postausgang (Tabelle `mail_ausgang`, sichtbar für Einkaufsleitung, Geschäftsleitung, Administration) mit Status versendet, nur Postausgang oder Fehler. Versand im Hintergrund, ein Fehler des Mailservers verhindert nie die Freigabe. Konfiguration über `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_SECURE`, `APP_URL` (siehe README). Für Produktion einen Schweizer Mailanbieter oder den Mailserver des Kunden verwenden.

## simap.ch

simap.ch bietet eine öffentliche Lese-Schnittstelle (`https://www.simap.ch/api`) ohne Konto und ohne Schlüssel. Genutzt wird nur die Projektsuche `publications/v2/project/project-search` (Parameter `lang`, `search`, `orderAddressCantons`, `lastItem`). Es wird nichts von den Webseiten ausgelesen. Antworten werden 10 Minuten zwischengespeichert, die Suche ist pro Person auf 30 Anfragen pro Minute begrenzt.

Ablauf: suchen → auf die Merkliste setzen (Einkauf und höher) → „Als Projekt anlegen“ (Einkaufsleitung und höher). Der Link führt immer zur Publikation auf simap.ch; massgebend sind die Unterlagen dort.

Wichtig für den Betrieb: Der Server braucht ausgehenden Zugriff auf `www.simap.ch`. Ist simap nicht erreichbar, meldet die Oberfläche das und bietet die Demo-Beispiele an. `SIMAP=demo` zeigt nur fiktive Beispiele.

## IFC-Modell und BKP

Gebäudemodell → Reiter „Eigenes IFC“. Die Datei wird mit [web-ifc](https://github.com/ThatOpen/engine_web-ifc) (WebAssembly, MPL-2.0) im Browser gelesen und nie hochgeladen. Zuordnung der Bauteile zu BKP, in dieser Reihenfolge:

1. Klassifikation im Modell (IfcClassificationReference, Quelle „BKP“ / „SN 506 500“; eBKP und andere Systeme werden übergangen)
2. Merkmal `BKP` (auch `BKP-Nr`, `BKP_Code`) in einem Merkmalssatz
3. eigene Zuordnung je Bauteiltyp (im Browser gespeichert)
4. Vorschlag nach Bauteiltyp (z. B. Fenster 221, Türen 273, Bodenbeläge 281, Akustikdecken 283, Leichtbauwände 271), als „Vorschlag“ markiert

Mengen (Fläche, Volumen, Länge) kommen aus den Mengenangaben im Modell (IfcElementQuantity), sonst Stückzahl. Ein Klick auf ein BKP hebt die Bauteile hervor und zeigt die Menge des Pakets daneben; ein Klick auf ein Bauteil zeigt Typ, Aufbau, BKP, Herkunft der Zuordnung und GUID.

Der Viewer (rund 3,7 MB) wird erst beim Öffnen des Reiters geladen und von der Handy-App erst nach dem ersten Gebrauch offline gespeichert.
