/**
 * Marke Voss AI: ein V aus zwei Balken, die in einem Punkt zusammenlaufen.
 * Die rote Spitze ist der Entscheid: viele Angebote, eine begründete Freigabe durch den Menschen.
 * Farben kommen aus dem Design (Kachel = Textfarbe, V = Hintergrund, Spitze = Schweizer Rot),
 * dadurch kehrt sich die Kachel im dunklen Modus von selbst um.
 * Gleiche Geometrie wie public/icons/icon.svg (App-Symbol und Favicon).
 */
export const LOGO_SVG = `<svg viewBox="0 0 512 512" aria-hidden="true"><path class="lv" d="M106 116h75l75 140 75-140h75L304 306h-96z"/><path class="ls" d="M214 318h84l-42 78z"/></svg>`;

/** Logo mit Wortmarke, wie in Seitenleiste, Landingpage, Anmeldung und Desktop-Start. */
export const MARKE_HTML = `<div class="brand"><div class="logo" role="img" aria-label="Voss AI Procurement">${LOGO_SVG}</div><div><b>VOSS AI</b><small>Procurement</small></div></div>`;
