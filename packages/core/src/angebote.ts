/**
 * Preisspiegel aus echten, eingelesenen Angeboten (statt Simulation).
 * Ordnet Angebotspositionen den LV-Positionen zu, erkennt fehlende Positionen und auffällige Einheitspreise.
 */
import { LV_PAUSCHAL, type Angebot, type Auffaelligkeit, type Position, type Preisspiegel } from "./compare.js";
import type { Bieter, LvZeile, Paket } from "./types.js";

export interface AngebotsPosition {
  /** LV-Positionsnummer, z. B. "281.010", falls im Angebot angegeben */
  lv_nr: string | null;
  text: string;
  menge: number | null;
  einheit: string | null;
  einheitspreis: number | null;
  gesamt: number | null;
}

export interface EingelesenesAngebot {
  id?: string;
  bieter: string;
  positionen: AngebotsPosition[];
  total_netto: number | null;
  /** Lieferfrist in Wochen, falls bekannt */
  lieferfrist_wo?: number | null;
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const worte = (s: string) => new Set(norm(s).split(" ").filter(w => w.length > 2));

/** Ähnlichkeit zweier Texte (Jaccard über Wörter), 0..1 */
export function textAehnlichkeit(a: string, b: string): number {
  const A = worte(a), B = worte(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / (A.size + B.size - n);
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** Ordnet jeder LV-Position den Einheitspreis eines Angebots zu: zuerst über die Positionsnummer, dann über den Text. */
export function ordneZu(pos: Position[], a: EingelesenesAngebot): (number | null)[] {
  const frei = a.positionen.map((x, i) => ({ x, i })).filter(({ x }) => x.einheitspreis != null || (x.gesamt != null && x.menge));
  const ep = (x: AngebotsPosition) => x.einheitspreis ?? (x.gesamt != null && x.menge ? x.gesamt / x.menge : null);
  const benutzt = new Set<number>();
  const erg: (number | null)[] = pos.map(() => null);
  // 1. Positionsnummer
  pos.forEach((p, j) => {
    const t = frei.find(({ x, i }) => !benutzt.has(i) && x.lv_nr && x.lv_nr.replace(/\s/g, "") === p.nr);
    if (t) { benutzt.add(t.i); erg[j] = ep(t.x); }
  });
  // 2. Text (mindestens 30 % gemeinsame Wörter)
  pos.forEach((p, j) => {
    if (erg[j] != null) return;
    let best: { i: number; s: number; x: AngebotsPosition } | null = null;
    for (const { x, i } of frei) {
      if (benutzt.has(i)) continue;
      const s = textAehnlichkeit(p.t, x.text);
      if (s >= 0.3 && (!best || s > best.s)) best = { i, s, x };
    }
    if (best) { benutzt.add(best.i); erg[j] = ep(best.x); }
  });
  // 3. Pauschalangebot für ein Pauschal-LV mit einer Position
  if (pos.length === 1 && erg[0] == null && a.total_netto != null) erg[0] = a.total_netto / pos[0]!.q;
  return erg;
}

/** Baut einen Preisspiegel aus eingelesenen Angeboten. Bieterangaben (Bewertung, Nachhaltigkeit) kommen aus der Bieterliste, falls der Name passt. */
export function preisspiegelAusAngeboten(p: Paket, lv: LvZeile[], angebote: EingelesenesAngebot[], bieterliste: Bieter[] = []): Preisspiegel {
  const L = lv.length ? lv : LV_PAUSCHAL;
  const sw = L.reduce((a, l) => a + l[3], 0);
  const pos: Position[] = L.map((l, i) => ({ nr: `${p.k}.${String((i + 1) * 10).padStart(3, "0")}`, t: l[0], q: l[1], u: l[2], kv: (l[3] / sw) * p.b / l[1] }));
  const zuordnung = angebote.map(a => ordneZu(pos, a));
  const meds = pos.map((_, j) => { const v = zuordnung.map(z => z[j]).filter((x): x is number => x != null && x > 0); return v.length ? median(v) : null; });
  const bid: Angebot[] = angebote.map((a, i) => {
    const z = zuordnung[i]!;
    const b = bieterliste.find(x => norm(x.name) === norm(a.bieter)) ?? bieterliste.find(x => textAehnlichkeit(x.name, a.bieter) >= 0.6);
    const flags: Auffaelligkeit[] = [];
    const fehlend: number[] = [];
    z.forEach((v, j) => {
      if (v == null) { fehlend.push(j); flags.push({ j, t: "Position nicht angeboten oder nicht zuordenbar: Angebot prüfen" }); return; }
      const m = meds[j];
      if (m && angebote.length >= 3 && v < m * 0.5) flags.push({ j, t: `Einheitspreis ${Math.round((1 - v / m) * 100)} % unter Median: Spekulationsverdacht, Mengenrisiko prüfen` });
      else if (m && angebote.length >= 3 && v > m * 2) flags.push({ j, t: `Einheitspreis ${Math.round((v / m - 1) * 100)} % über Median: Kalkulation erfragen` });
    });
    const ep = z.map((v, j) => v ?? pos[j]!.kv);
    const total = ep.reduce((s, e, j) => s + (fehlend.includes(j) ? 0 : e * pos[j]!.q), 0);
    const bieter: Bieter = b ?? { id: "", name: a.bieter, ort: "", kt: "", land: "", bkp: [p.k], praeq: false, rating: 3, iso: false, nachh: "C", reakt: 0, auftr: 0, neu: true };
    const lf = a.lieferfrist_wo;
    // Terminnote 1..5: Lieferfrist gegenüber geplanter Lieferzeit
    const termin = lf == null ? 3 : lf <= p.lz ? 5 : lf <= p.lz + 2 ? 4 : lf <= p.lz + 4 ? 3 : 1;
    return { b: bieter, name: a.bieter, ep, total, flags, fehlend, missing: fehlend[0], termin, quali: Math.min(5, Math.max(1, Math.round(bieter.rating))), nachh: ({ A: 5, B: 4, C: 3 } as Record<string, number>)[bieter.nachh] ?? 3 };
  });
  return { p, pos, bid, kv: p.b, quelle: "angebote" };
}
