export * from "./types.js";
export * from "./rules.js";
export * from "./compare.js";
export * from "./portfolio.js";
export * from "./format.js";
export * from "./csv.js";
export * from "./angebote.js";
export * from "./baustelle.js";
export * from "./baustelle-demo.js";
export * from "./bieterpruefung.js";
import scenario from "./reference/scenario.json" with { type: "json" };
import type { Szenario } from "./types.js";

/** Synthetisches Referenzszenario (Umnutzung Bürogebäude in 28 Business-Apartments). Alle Daten fiktiv. */
export const REFERENZSZENARIO = scenario as unknown as Szenario;
export * from "./abwicklung.js";
