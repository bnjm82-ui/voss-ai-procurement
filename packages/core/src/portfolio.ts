import { AGT, MAN, freigabestufe, type Regelwerk, type Stufe } from "./rules.js";
import type { Paket } from "./types.js";

export interface PortfolioKennzahlen {
  /** Summe Budget */ tb: number;
  /** Summe Angebote */ to: number;
  /** Abweichung Angebot zu Budget in % */ abw: number;
  /** Anzahl und Volumen je Stufe A/B/C */ st: { n: number; v: number }[];
  /** Ø Durchlaufzeit manuell (Arbeitstage) */ dm: number;
  /** Ø Durchlaufzeit mit Agenten (Arbeitstage) */ da: number;
  /** Summe der Freigabestufen */ frei: number;
  n: number;
  /** Pakete mit menschlicher Freigabe */ vorb: number;
  lv: Stufe[];
}

export function portfolio(P: Paket[], rw: Regelwerk): PortfolioKennzahlen {
  const lv = P.map(p => freigabestufe(p, rw).l);
  const tb = P.reduce((a, p) => a + p.b, 0), to = P.reduce((a, p) => a + p.o, 0);
  const st = ([0, 1, 2] as const).map(s => ({ n: lv.filter(l => l === s).length, v: P.filter((_, i) => lv[i] === s).reduce((a, p) => a + p.o, 0) }));
  const dm = lv.reduce<number>((a, l) => a + MAN[l], 0) / lv.length, da = lv.reduce<number>((a, l) => a + AGT[l], 0) / lv.length;
  const vorb = lv.filter(l => l > 0).length;
  return { tb, to, abw: (to / tb - 1) * 100, st, dm, da, frei: lv.reduce<number>((a, l) => a + l, 0), n: P.length, vorb, lv };
}
