/**
 * Brücke zwischen der Fachlogik (@voss/core) und den bestehenden Cockpit-Ansichten.
 * Stellt window.VE mit derselben Schnittstelle wie das frühere js/engine.js bereit,
 * die Rechenlogik selbst liegt jetzt getestet in packages/core.
 */
import {
  AGT, ART, GEWICHTUNG, MAN, MUSTER, REGELN, STUFE, STUFE_TXT, STUFE_WER,
  bestellKW, bewertung, bieterFuer as bieterFuerCore, chf, chfk, freigabestufe, n2, pct,
  portfolio as portfolioCore, preisspiegelAusAngeboten, regelwerk, simulierePreisspiegel,
  type EingelesenesAngebot,
  type Bieter, type LvZeile, type Paket, type Preisspiegel, type Szenario
} from "@voss/core";
export interface DatenQuelle { bieter(): Bieter[] | null; lv(k: string): LvZeile[] | null; /** eingelesene Angebote je BKP (Serverbetrieb) */ angebote?(k: string): EingelesenesAngebot[] | undefined; }

export function createEngine(VD: Szenario, store: DatenQuelle) {
  const state = regelwerk(VD.schwellen);
  const cache: Record<string, Preisspiegel> = {};
  const bieterFuer = (k: string): Bieter[] => bieterFuerCore(k, store.bieter() ?? VD.BIETER, VD.BIETER);
  const lvFuer = (k: string) => store.lv(k) ?? VD.LV[k] ?? [];
  const paket = (k: string): Paket => {
    const p = VD.P.find(x => x.k === k);
    if (!p) throw new Error(`Unbekanntes BKP-Paket ${k}`);
    return p;
  };
  return {
    MUSTER, ART, REGELN, state, STUFE, STUFE_TXT, STUFE_WER, MAN, AGT, W: GEWICHTUNG,
    level: (p: Paket) => freigabestufe(p, state),
    bestellKW,
    vergleich: (k: string) => {
      if (cache[k]) return cache[k];
      const A = store.angebote?.(k);
      return (cache[k] = A?.length ? preisspiegelAusAngeboten(paket(k), lvFuer(k), A, store.bieter() ?? VD.BIETER) : simulierePreisspiegel(paket(k), lvFuer(k), bieterFuer(k)));
    },
    bewertung: (m: Preisspiegel) => bewertung(m, GEWICHTUNG),
    portfolio: () => portfolioCore(VD.P, state),
    bieterFuer, chf, chfk, n2, pct,
    clear: () => { for (const k in cache) delete cache[k]; }
  };
}
