/** Schweizer Zahlenformate (de-CH) */
export const chf = (v: number): string => "CHF " + Math.round(v).toLocaleString("de-CH");
export const chfk = (v: number): string =>
  v >= 1e6 ? "CHF " + (v / 1e6).toFixed(2).replace(".", ",") + " Mio." : "CHF " + Math.round(v / 1000).toLocaleString("de-CH") + "k";
export const n2 = (v: number): string =>
  v.toLocaleString("de-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\.(\d\d)$/, ",$1");
export const pct = (v: number, d = 1): string => (v > 0 ? "+" : "") + v.toFixed(d).replace(".", ",") + " %";
