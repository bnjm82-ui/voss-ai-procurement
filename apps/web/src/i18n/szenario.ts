/**
 * Übersetzt das fiktive Referenzszenario (Offline-Demo) in die gewählte Sprache:
 * Projektname, Paketbezeichnungen, Mengen, Quellen und LV-Positionen. Echte Kundendaten
 * im Serverbetrieb bleiben, wie sie erfasst wurden.
 */
import type { Szenario } from "@voss/core";
import { sprache, tr } from "./index";

export function uebersetzeSzenario(VD: Szenario): Szenario {
  if (sprache() === "de") return VD;
  const pr = VD.projekt as unknown as Record<string, unknown>;
  for (const k of ["name", "kurz", "ort"]) if (typeof pr[k] === "string") pr[k] = tr(pr[k] as string);
  if (typeof pr.start === "string") pr.start = (pr.start as string).replace(/^KW (\d+)/, (_, n) => tr("KW {kw}", { kw: n }));
  for (const p of VD.P) { p.n = tr(p.n); p.q = tr(p.q); p.src = tr(p.src); }
  for (const L of Object.values(VD.LV)) for (const z of L) { z[0] = tr(z[0]); }
  return VD;
}
