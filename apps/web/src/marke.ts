/**
 * Marke Voss AI: ein schwungvolles V mit KI-Funken auf blauer Kachel.
 * Das V steht für Voss, die Funken für die KI, die vorbereitet; derselbe Funke wie beim Fragefeld „Frag das Projekt“.
 * Die Kachel bleibt in hell und dunkel gleich (Markenfarbe), damit das Logo überall gleich aussieht.
 * Gleiche Geometrie wie public/icons/icon.svg (App-Symbol und Favicon).
 */
export const LOGO_SVG = `<svg viewBox="0 0 512 512" aria-hidden="true"><g transform="translate(-11 21)"><path class="lv" d="M96 150L226 392L330 196"/><path class="ls" d="M372 46c8.5 60.7 21.3 73.5 82 82-60.7 8.5-73.5 21.3-82 82-8.5-60.7-21.3-73.5-82-82 60.7-8.5 73.5-21.3 82-82z"/><path class="lf" d="M436 202c3.5 25.2 8.8 30.5 34 34-25.2 3.5-30.5 8.8-34 34-3.5-25.2-8.8-30.5-34-34 25.2-3.5 30.5-8.8 34-34z"/></g></svg>`;

/** Logo mit Wortmarke, wie in Seitenleiste, Landingpage, Anmeldung und Desktop-Start. */
export const MARKE_HTML = `<div class="brand"><div class="logo" role="img" aria-label="Voss AI Procurement">${LOGO_SVG}</div><div><b>VOSS AI</b><small>Procurement</small></div></div>`;
