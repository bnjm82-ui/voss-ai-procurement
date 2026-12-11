export * from "./types.js";
export * from "./rules.js";
export * from "./compare.js";
export * from "./portfolio.js";
export * from "./format.js";
export * from "./csv.js";
export * from "./angebote.js";
export * from "./bieterpruefung.js";
export * from "./nachhaltigkeit.js";
export * from "./uebergabe.js";
export * from "./zip.js";
import scenario from "./reference/scenario.json" with { type: "json" };
import type { Szenario } from "./types.js";

/** Synthetisches Referenzszenario (Umnutzung Bürogebäude in 28 Business-Apartments). Alle Daten fiktiv. */
export const REFERENZSZENARIO = scenario as unknown as Szenario;
export * from "./finanzierung.js";
export * from "./abwicklung.js";
export * from "./planung.js";
export * from "./ebkp.js";
