# Planung: Planfreigaben, Planänderungen und Kostenschätzung nach eBKP-H

## Planfreigaben

| Schritt | Wer | Regel |
| --- | --- | --- |
| Revision erfassen | Rollen mit Importrecht | Index wird automatisch vergeben (A … Z, AA …) |
| Prüfung Planung | Einkauf, Einkaufsleitung, Geschäftsleitung (nicht Administration) | immer nötig |
| Entscheid Bauherrschaft | nach Stufe der Kostenfolge: A Einkauf, B Einkaufsleitung, C Geschäftsleitung | nur bei Kosten- oder Terminfolge; Terminfolge > 10 Arbeitstage mindestens Stufe B |

- Vier-Augen-Prinzip: Wer die Revision erfasst hat, unterschreibt nicht; dieselbe Person unterschreibt nicht für Planung und Bauherrschaft.
- Eine Zurückweisung braucht eine Begründung. Freigaben sind unveränderlich; eine Korrektur ist eine neue Revision.
- Gültig ist die neueste freigegebene Revision, ältere gelten als ersetzt.
- Prüfprotokoll: `plan.angelegt`, `plan.revision`, `plan.freigegeben`, `plan.zurueckgewiesen`, `kostenschaetzung.gespeichert`.

API: `GET /api/projekte/:pid/planung`, `POST /api/projekte/:pid/plaene`, `POST /api/plaene/:id/revisionen`, `POST /api/planrevisionen/:id/freigabe`, `POST /api/projekte/:pid/kostenschaetzungen`, `GET /api/kostenschaetzungen/:id`. Tabellen in Migration `010_planung.sql`.

## Kostenschätzung nach eBKP-H

Fachlogik in `packages/core/src/ebkp.ts` (auch für andere Auswertungen aus dem Modell nutzbar, z. B. CO₂ je Elementgruppe):

- `positionsartenFuer(bauteil)`: Zuordnung Bauteiltyp → eBKP-H-Positionsart(en)
- `schaetzeKosten(bauteile, parameter)`: Mengen × Kennwerte, Technik über GF, Zuschläge, Bandbreite
- `summiere(positionen, …)`: rechnet einen gespeicherten oder angepassten Stand neu (der Server rechnet so nach)
- `normEbkp(code)`: „C2.1“, „C02.01“ → „C02“

Der IFC-Leser (`apps/web/src/ifc/analyse.ts`) liefert zusätzlich `ebkp` (Klassifikation mit Quelle eBKP/SN 506 511 oder Merkmal „eBKP-H“) und `extern` (Merkmal IsExternal). Die Kennwerte sind **fiktive Richtwerte für die Demo**; für echte Projekte setzt das Büro eigene Kennwerte ein (in der Tabelle anpassbar, pro Gerät gespeichert, mit jedem gespeicherten Stand festgehalten).
