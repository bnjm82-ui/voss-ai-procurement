/**
 * Erzeugt das Beispielmodell public/ifc/beispiel.ifc (IFC 4): fiktives Wohnhaus, 18 × 10 m, 2 Geschosse und Dach.
 * Die Bauteile sind auf drei Arten einem BKP-Paket zugeordnet, damit der IFC-Viewer alle Wege zeigt:
 *   1. Klassifikation „BKP SN 506 500“ (IfcClassificationReference): Aussenwände, Decken, Dach
 *   2. Merkmal „BKP“ in einem Merkmalssatz: Leichtbauwände
 *   3. ohne Angabe: Regel nach Bauteiltyp (Fenster, Türen, Beläge, Sanitär, Möbel)
 * Aufruf: node scripts/beispiel-ifc.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const L = [];
let n = 0;
const add = s => { L.push(`#${++n}=${s};`); return `#${n}`; };
let seed = 42;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const Z = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
const guid = () => `'${Z[Math.floor(rnd() * 4)]}${Array.from({ length: 21 }, () => Z[Math.floor(rnd() * 64)]).join("")}'`;
/** Text nach ISO 10303-21: Umlaute als \X2\…\X0\ */
const t = s => `'${String(s).replace(/'/g, "''").replace(/[^\x20-\x7e]+/g, m => `\\X2\\${[...m].map(c => c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")).join("")}\\X0\\`)}'`;
const f = x => { const s = String(Math.round(x * 1000) / 1000); return s.includes(".") || s.includes("E") ? s : s + "."; };
const P3 = (x, y, z) => add(`IFCCARTESIANPOINT((${f(x)},${f(y)},${f(z)}))`);
const P2 = (x, y) => add(`IFCCARTESIANPOINT((${f(x)},${f(y)}))`);

const ursprung = P3(0, 0, 0), zAchse = add("IFCDIRECTION((0.,0.,1.))"), xAchse = add("IFCDIRECTION((1.,0.,0.))");
const welt = add(`IFCAXIS2PLACEMENT3D(${ursprung},${zAchse},${xAchse})`);
const kontext = add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${welt},$)`);
const body = add(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${kontext},$,.MODEL_VIEW.,$)`);
const einheiten = add(`IFCUNITASSIGNMENT((${[
  add("IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)"), add("IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)"),
  add("IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)"), add("IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)")].join(",")}))`);
const projekt = add(`IFCPROJECT(${guid()},$,${t("Beispiel Wohnhaus (fiktiv)")},${t("Beispielmodell für Voss AI Procurement, nicht für die Ausführung")},$,$,$,(${kontext}),${einheiten})`);
const platz = (rel, x = 0, y = 0, z = 0) => add(`IFCLOCALPLACEMENT(${rel ?? "$"},${add(`IFCAXIS2PLACEMENT3D(${P3(x, y, z)},$,$)`)})`);
const sitePl = platz(null), site = add(`IFCSITE(${guid()},$,${t("Grundstück")},$,$,${sitePl},$,$,.ELEMENT.,$,$,$,$,$)`);
const bauPl = platz(sitePl), bau = add(`IFCBUILDING(${guid()},$,${t("Wohnhaus Beispiel")},$,$,${bauPl},$,$,.ELEMENT.,$,$,$)`);
add(`IFCRELAGGREGATES(${guid()},$,$,$,${projekt},(${site}))`);
add(`IFCRELAGGREGATES(${guid()},$,$,$,${site},(${bau}))`);

/* Farben */
const stile = {};
const stil = (r, g, b, tr = 0) => {
  const k = `${r}${g}${b}${tr}`;
  return (stile[k] ??= add(`IFCSURFACESTYLE($,.BOTH.,(${add(`IFCSURFACESTYLESHADING(${add(`IFCCOLOURRGB($,${f(r)},${f(g)},${f(b)})`)},${f(tr)})`)}))`));
};
const FARBE = { beton: stil(0.78, 0.76, 0.72), gips: stil(0.95, 0.93, 0.9), glas: stil(0.55, 0.75, 0.9, 0.5), holz: stil(0.6, 0.42, 0.25), boden: stil(0.82, 0.7, 0.52), decke: stil(0.92, 0.92, 0.95), sanitaer: stil(0.98, 0.98, 1), moebel: stil(0.35, 0.4, 0.48), dach: stil(0.45, 0.47, 0.5) };

/** Quader als Extrusion eines Rechtecks: x/y = Grundriss (Ecke), w/d = Masse, z/h = Höhe ab Geschoss */
function koerper(x, y, z, w, d, h, farbe) {
  const prof = add(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${add(`IFCAXIS2PLACEMENT2D(${P2(x + w / 2, y + d / 2)},$)`)},${f(w)},${f(d)})`);
  const solid = add(`IFCEXTRUDEDAREASOLID(${prof},${add(`IFCAXIS2PLACEMENT3D(${P3(0, 0, z)},$,$)`)},${zAchse},${f(h)})`);
  add(`IFCSTYLEDITEM(${solid},(${farbe}),$)`);
  return add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${add(`IFCSHAPEREPRESENTATION(${body},'Body','SweptSolid',(${solid}))`)}))`);
}

/* BKP-Klassifikation und Merkmale */
const bkpSystem = add(`IFCCLASSIFICATION('CRB','2017',$,${t("BKP SN 506 500")},${t("Baukostenplan Hochbau")},$,$)`);
const bkpRef = {};
const klassiert = {};
const klassiere = (el, code, name) => { bkpRef[code] ??= add(`IFCCLASSIFICATIONREFERENCE($,'${code}',${t(name)},${bkpSystem},$,$)`); (klassiert[code] ??= []).push(el); };
const merkmalBkp = [];
const mengen = [];
const menge = (el, qto, name, wert, vol = 0) => mengen.push([el, qto, name, wert, vol]);
const aussen = [];

const B = 18, T = 10, H = 3.0, D = 0.25, WA = 0.3, WI = 0.12;
const geschosse = [];
for (let g = 0; g < 2; g++) {
  const name = g === 0 ? "EG" : "1.OG";
  const pl = platz(bauPl, 0, 0, g * H);
  const st = add(`IFCBUILDINGSTOREY(${guid()},$,${t(name)},$,$,${pl},$,$,.ELEMENT.,${f(g * H)})`);
  geschosse.push(st);
  const els = [];
  const el = (typ, nm, form, extra = "", objTyp = "$") => { const e = add(`${typ}(${guid()},$,${t(nm)},$,${objTyp === "$" ? "$" : t(objTyp)},${platz(pl)},${form},$${extra})`); els.push(e); return e; };

  // Decke über dem Geschoss darunter bzw. Bodenplatte
  const decke = el("IFCSLAB", g === 0 ? "Bodenplatte" : "Geschossdecke", koerper(0, 0, -D, B, T, D, FARBE.beton), ",.FLOOR.");
  klassiere(decke, "211", "Baumeisterarbeiten"); menge(decke, "Qto_SlabBaseQuantities", "NetArea", B * T, B * T * D);

  // Aussenwände (Mauerwerk/Beton)
  const hw = H - D;
  for (const [nm, x, y, w, d, l] of [["Aussenwand Süd", 0, 0, B, WA, B], ["Aussenwand Nord", 0, T - WA, B, WA, B], ["Aussenwand West", 0, WA, WA, T - 2 * WA, T - 2 * WA], ["Aussenwand Ost", B - WA, WA, WA, T - 2 * WA, T - 2 * WA]]) {
    const w0 = el("IFCWALL", nm, koerper(x, y, 0, w, d, hw, FARBE.beton), ",.STANDARD.", "Beton 30 cm");
    klassiere(w0, "211", "Baumeisterarbeiten"); menge(w0, "Qto_WallBaseQuantities", "NetSideArea", l * hw, l * hw * WA); aussen.push(w0);
  }
  // Leichtbauwände (Gips), BKP als Merkmal
  for (const [nm, x, y, w, d, l] of [["Trennwand 1", 6 - WI / 2, WA, WI, T - 2 * WA, T - 2 * WA], ["Trennwand 2", 12 - WI / 2, WA, WI, T - 2 * WA, T - 2 * WA], ["Korridorwand", WA, 5 - WI / 2, 6 - WA, WI, 6 - WA]]) {
    const w1 = el("IFCWALL", nm, koerper(x, y, 0, w, d, hw, FARBE.gips), ",.PARTITIONING.", "Gipsständerwand 12 cm");
    merkmalBkp.push(w1); menge(w1, "Qto_WallBaseQuantities", "NetSideArea", l * hw);
  }
  // Fenster: je 3 auf Süd- und Nordseite
  for (const y of [-0.02, T - WA - 0.02]) for (const x of [2, 8, 14]) {
    const fe = el("IFCWINDOW", `Fenster ${y < 1 ? "Süd" : "Nord"} ${x}`, koerper(x, y, 0.9, 1.6, WA + 0.04, 1.4, FARBE.glas), `,${f(1.4)},${f(1.6)},.WINDOW.,.SINGLE_PANEL.,$`);
    menge(fe, "Qto_WindowBaseQuantities", "Area", 1.6 * 1.4);
  }
  // Türen in den Trennwänden, im EG die Haustür
  for (const [x, y, w, d] of [[6 - 0.08, 6.5, 0.16, 0.9], [12 - 0.08, 6.5, 0.16, 0.9], ...(g === 0 ? [[8.5, -0.02, 1.1, WA + 0.04]] : [])]) {
    el("IFCDOOR", w > 0.5 ? "Haustür" : "Innentür", koerper(x, y, 0, w, d, 2.1, FARBE.holz), `,${f(2.1)},${f(Math.max(w, d))},.DOOR.,.SINGLE_SWING_LEFT.,$`);
  }
  // Bodenbeläge je Raum, Akustikdecke im Raum West
  for (const [nm, x0, x1] of [["Boden Raum West", WA, 6 - WI / 2], ["Boden Raum Mitte", 6 + WI / 2, 12 - WI / 2], ["Boden Raum Ost", 12 + WI / 2, B - WA]]) {
    const b = el("IFCCOVERING", nm, koerper(x0, WA, 0, x1 - x0, T - 2 * WA, 0.02, FARBE.boden), ",.FLOORING.");
    menge(b, "Qto_CoveringBaseQuantities", "NetArea", (x1 - x0) * (T - 2 * WA));
  }
  const ak = el("IFCCOVERING", "Akustikdecke Raum West", koerper(WA, WA, hw - 0.04, 6 - WA - WI / 2, T - 2 * WA, 0.04, FARBE.decke), ",.CEILING.");
  menge(ak, "Qto_CoveringBaseQuantities", "NetArea", (6 - WA - WI / 2) * (T - 2 * WA));
  // Sanitär und Möbel
  el("IFCSANITARYTERMINAL", "Lavabo", koerper(15.5, T - WA - 0.5, 0.8, 0.6, 0.45, 0.15, FARBE.sanitaer), ",.WASHHANDBASIN.");
  el("IFCSANITARYTERMINAL", "WC", koerper(16.6, T - WA - 0.7, 0, 0.4, 0.65, 0.45, FARBE.sanitaer), ",.TOILETPAN.");
  el("IFCFURNITURE", "Tisch", koerper(8.2, 2, 0, 1.6, 0.9, 0.75, FARBE.moebel), ",.TABLE.");
  add(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${guid()},$,$,$,(${els.join(",")}),${st})`);
}
// Dach (Flachdach) auf eigenem Geschoss
{
  const pl = platz(bauPl, 0, 0, 2 * H);
  const st = add(`IFCBUILDINGSTOREY(${guid()},$,${t("Dach")},$,$,${pl},$,$,.ELEMENT.,${f(2 * H)})`);
  geschosse.push(st);
  const dach = add(`IFCSLAB(${guid()},$,${t("Flachdach")},$,$,${platz(pl)},${koerper(-0.2, -0.2, -D, B + 0.4, T + 0.4, D + 0.3, FARBE.dach)},$,.ROOF.)`);
  klassiere(dach, "224", "Bedachungsarbeiten"); menge(dach, "Qto_SlabBaseQuantities", "NetArea", (B + 0.4) * (T + 0.4), (B + 0.4) * (T + 0.4) * D);
  add(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${guid()},$,$,$,(${dach}),${st})`);
}
add(`IFCRELAGGREGATES(${guid()},$,$,$,${bau},(${geschosse.join(",")}))`);

for (const [code, els] of Object.entries(klassiert)) add(`IFCRELASSOCIATESCLASSIFICATION(${guid()},$,$,$,(${els.join(",")}),${bkpRef[code]})`);
const pset = add(`IFCPROPERTYSET(${guid()},$,'Pset_Beschaffung',$,(${add(`IFCPROPERTYSINGLEVALUE('BKP',$,IFCLABEL('271'),$)`)},${add(`IFCPROPERTYSINGLEVALUE('eBKP-H',$,IFCLABEL('G01.01'),$)`)},${add(`IFCPROPERTYSINGLEVALUE(${t("Gewerk")},$,IFCLABEL(${t("Gipserarbeiten")}),$)`)}))`);
add(`IFCRELDEFINESBYPROPERTIES(${guid()},$,$,$,(${merkmalBkp.join(",")}),${pset})`);
for (const [el, qto, nm, wert, vol] of mengen) {
  const qs = [add(`IFCQUANTITYAREA('${nm}',$,$,${f(wert)},$)`), ...(vol ? [add(`IFCQUANTITYVOLUME('NetVolume',$,$,${f(vol)},$)`)] : [])];
  const q = add(`IFCELEMENTQUANTITY(${guid()},$,'${qto}',$,$,(${qs.join(",")}))`);
  add(`IFCRELDEFINESBYPROPERTIES(${guid()},$,$,$,(${el}),${q})`);
}

// Aussenwände: Merkmal IsExternal (für die Kostenschätzung nach eBKP-H: Konstruktion plus Fassade)
const wallCommon = add(`IFCPROPERTYSET(${guid()},$,'Pset_WallCommon',$,(${add("IFCPROPERTYSINGLEVALUE('IsExternal',$,IFCBOOLEAN(.T.),$)")}))`);
add(`IFCRELDEFINESBYPROPERTIES(${guid()},$,$,$,(${aussen.join(",")}),${wallCommon})`);

const kopf = `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('ViewDefinition [ReferenceView]'),'2;1');
FILE_NAME('beispiel.ifc','2026-12-10T00:00:00',('Voss AI Procurement'),('Voss AI Procurement'),'','scripts/beispiel-ifc.mjs','');
FILE_SCHEMA(('IFC4'));
ENDSEC;
DATA;
`;
const ziel = fileURLToPath(new URL("../public/ifc/beispiel.ifc", import.meta.url));
mkdirSync(fileURLToPath(new URL("../public/ifc/", import.meta.url)), { recursive: true });
writeFileSync(ziel, kopf + L.join("\n") + "\nENDSEC;\nEND-ISO-10303-21;\n");
console.log(`${ziel}: ${n} Einträge`);
