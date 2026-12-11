import type { Ampel, Bonitaet, Scorecard } from "./bieterpruefung.js";
import type { Bieter, LvZeile, Paket } from "./types.js";

/** Deterministischer Zufallsgenerator (Park-Miller), damit Vergleiche reproduzierbar bleiben. */
export function rnd(seed: number): () => number {
  let s = seed % 2147483647 || 7;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export const seedFuer = (k: string): number => [...k].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) * 97;

export interface Position { nr: string; t: string; q: number; u: string; /** Kostenvoranschlag Einheitspreis */ kv: number; }
export interface Auffaelligkeit { j: number; t: string; }
export interface Angebot {
  b: Bieter; name: string;
  /** Einheitspreise je Position */
  ep: number[];
  total: number;
  flags: Auffaelligkeit[];
  /** Index einer nicht angebotenen Position (Simulation: höchstens eine) */
  missing?: number;
  /** Alle nicht angebotenen Positionen (echte Angebote) */
  fehlend?: number[];
  termin: number; quali: number; nachh: number;
  /** Bieter-Performance aus früheren Aufträgen (liefert dann die Qualitätsnote) */
  perf?: Scorecard;
  /** Neueste Bonitätsauskunft */
  boni?: Bonitaet;
  /** Bonitätsampel für diesen Auftrag (Gelb, wenn der Auftragswert die Kreditlimite übersteigt) */
  boniAmpel?: Ampel;
}
export interface Preisspiegel { p: Paket; pos: Position[]; bid: Angebot[]; kv: number; /** simuliert (Referenzszenario) oder aus eingelesenen Angeboten */ quelle?: "simuliert" | "angebote"; }

/** Indizes der nicht angebotenen Positionen eines Angebots */
export const fehlendePositionen = (b: Pick<Angebot, "missing" | "fehlend">): number[] => b.fehlend ?? (b.missing != null ? [b.missing] : []);

export const LV_PAUSCHAL: LvZeile[] = [["Pauschale Leistung", 1, "psch", 100]];

/**
 * Erzeugt den Preisspiegel eines Pakets im Referenzszenario (simulierte Angebote).
 * Ersetzt wird dies durch echte, eingelesene Angebote, sobald die Angebotsschnittstelle steht.
 */
export function simulierePreisspiegel(p: Paket, lv: LvZeile[], bieter: Bieter[]): Preisspiegel {
  const L = lv.length ? lv : LV_PAUSCHAL;
  const k = p.k, r = rnd(seedFuer(k));
  const sw = L.reduce((a, l) => a + l[3], 0);
  const pos: Position[] = L.map((l, i) => ({ nr: `${k}.${String((i + 1) * 10).padStart(3, "0")}`, t: l[0], q: l[1], u: l[2], kv: (l[3] / sw) * p.b / l[1] }));
  const BL = bieter.slice(0, 4);
  const n = BL.length;
  const bestI = Math.floor(r() * n);
  const tot = BL.map((_, i) => (i === bestI ? p.o : p.o * (1.03 + r() * 0.14)));
  const bid: Angebot[] = BL.map((b, i) => {
    let f = pos.map(() => 0.86 + r() * 0.28);
    const raw = pos.reduce((a, x, j) => a + x.kv * x.q * f[j]!, 0);
    f = f.map(v => (v * tot[i]!) / raw);
    return { b, name: b.name, ep: pos.map((x, j) => x.kv * f[j]!), total: tot[i]!, flags: [], termin: 3 + Math.floor(r() * 3), quali: Math.min(5, Math.max(1, Math.round(b.rating))), nachh: ({ A: 5, B: 4, C: 3 } as Record<string, number>)[b.nachh] ?? 3 };
  });
  const oth = bid.map((_, i) => i).filter(i => i !== bestI);
  if (oth.length && pos.length > 2) {
    const a = bid[oth[0]!]!, j = 1, old = a.ep[j]!;
    a.ep[j] = old * 0.45;
    a.ep[0]! += ((old - a.ep[j]!) * pos[j]!.q) / pos[0]!.q;
    a.flags.push({ j, t: "Einheitspreis 55 % unter Median: Spekulationsverdacht, Mengenrisiko prüfen" });
  }
  if (oth.length > 1 && n === 4) {
    const a = bid[oth[1]!]!, j = pos.length - 1;
    a.missing = j;
    a.flags.push({ j, t: "Position nicht angeboten: Angebot unvollständig" });
  }
  bid.forEach(b => { b.total = b.ep.reduce((a, e, j) => a + (b.missing === j ? 0 : e * pos[j]!.q), 0); });
  return { p, pos, bid, kv: p.b, quelle: "simuliert" };
}

export interface Gewichtung { preis: number; termin: number; quali: number; nachh: number; }
export const GEWICHTUNG: Gewichtung = { preis: 60, termin: 20, quali: 15, nachh: 5 };

export interface Rang { i: number; /** Preisnote 0..5 */ pr: number; /** Gesamtnote 0..5 */ s: number; /** Vergleichspreis inkl. Zuschlag für fehlende Positionen */ cmp: number; /** Bonität rot: nicht empfehlen, ans Ende der Rangliste */ gesperrt?: true; }

/**
 * Bewertet die Angebote nach Zuschlagskriterien; fehlende Positionen werden mit dem KV-Wert zugeschlagen.
 * Bonität ist Eignung, nicht Zuschlagskriterium: Bieter mit roter Bonitätsampel stehen am Ende (gesperrt).
 */
export function bewertung(m: Preisspiegel, W: Gewichtung = GEWICHTUNG): Rang[] {
  const ws = W.preis + W.termin + W.quali + W.nachh || 1;
  const tots = m.bid.map(b => fehlendePositionen(b).reduce((t, j) => t + m.pos[j]!.kv * m.pos[j]!.q, b.total));
  const mn = Math.min(...tots);
  return m.bid
    .map((b, i) => { const pr = (5 * mn) / tots[i]!; const r: Rang = { i, pr, s: (pr * W.preis + b.termin * W.termin + b.quali * W.quali + b.nachh * W.nachh) / ws, cmp: tots[i]! }; if (b.boniAmpel === "rot") r.gesperrt = true; return r; })
    .sort((a, b) => Number(!!a.gesperrt) - Number(!!b.gesperrt) || b.s - a.s);
}

/** Bieter, die eine BKP-Nummer abdecken (auch über Obergruppen, z. B. "28" deckt "281"). */
export function bieterFuer(k: string, liste: Bieter[], fallback: Bieter[] = []): Bieter[] {
  const L = liste.filter(b => b.bkp.some(x => x === k || k.startsWith(x)));
  return L.length ? L : fallback.filter(b => b.bkp.includes(k));
}
