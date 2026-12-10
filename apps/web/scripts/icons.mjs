// Erzeugt die PNG-Symbole für die Handy-App (Home-Bildschirm) aus dem Logo public/icons/icon.svg.
// Aufruf: npm run icons -w @voss/web (braucht Playwright mit Chromium)
import { chromium } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ordner = join(dirname(fileURLToPath(import.meta.url)), "../public/icons");
const svg = readFileSync(join(ordner, "icon.svg"), "utf8");
// Logo ohne abgerundete Kachel: für Symbole, die das System selbst zuschneidet (iPhone, Android "maskable")
const vollflaechig = svg.replace(/rx="\d+"/, 'rx="0"');
// Für "maskable" muss das Zeichen in der inneren Sicherheitszone (80 %) liegen
const maskable = vollflaechig.replace(/<g transform="translate\(([-\d.]+) ([-\d.]+)\)">/, (_, x, y) =>
  `<g transform="translate(256 256) scale(0.8) translate(-256 -256) translate(${x} ${y})">`);

const ausgaben = [
  { datei: "icon-192.png", px: 192, svg },
  { datei: "icon-512.png", px: 512, svg },
  { datei: "maskable-512.png", px: 512, svg: maskable },
  { datei: "apple-touch-icon.png", px: 180, svg: vollflaechig }
];

const pfad = process.env.PW_CHROMIUM_PATH ?? (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
const browser = await chromium.launch(pfad ? { executablePath: pfad } : {});
const seite = await browser.newPage({ deviceScaleFactor: 1 });
for (const a of ausgaben) {
  await seite.setViewportSize({ width: a.px, height: a.px });
  const bild = a.svg.replace("<svg ", `<svg width="${a.px}" height="${a.px}" `);
  await seite.setContent(`<html><body style="margin:0;background:transparent">${bild}</body></html>`);
  await seite.locator("svg").screenshot({ path: join(ordner, a.datei), omitBackground: true });
  console.log("geschrieben:", a.datei);
}
await browser.close();
