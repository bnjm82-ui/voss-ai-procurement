# Marke Voss AI

![Vorher und nachher](marke/vorher-nachher.png)

**Bildmarke:** ein V aus zwei Balken, die in einem Punkt zusammenlaufen. Die rote Spitze ist der Entscheid:
viele Angebote, eine begründete Freigabe durch den Menschen.

| Teil | Hell | Dunkel |
|---|---|---|
| Kachel | Textfarbe `#121418` | Textfarbe `#eceef2` |
| V | Hintergrund `#f5f5f2` bzw. Weiss | Hintergrund `#0b0c0f` |
| Spitze | Schweizer Rot `#d52b1e` | Schweizer Rot `#d52b1e` |

- App-Symbol und Favicon: `apps/web/public/icons/icon.svg` (dunkle Kachel mit feinem hellem Rand, damit sie auch auf dunklem Grund sichtbar ist).
- In der App: `apps/web/src/marke.ts`; die Farben kommen aus dem Design, die Kachel kehrt sich im dunklen Modus selbst um.
- Desktop-Symbole neu erzeugen: `npm run icons -w @voss/desktop`.
- Rot nur für die Spitze. Kein Schweizerkreuz verwenden (Wappenschutzgesetz).
- Wortmarke: **VOSS AI** fett mit Sperrung, darunter „Procurement“.
