/**
 * Öffentliche Ausschreibungen von simap.ch, der offiziellen Beschaffungsplattform von Bund, Kantonen und Gemeinden.
 *
 * Genutzt wird ausschliesslich die öffentliche Lese-Schnittstelle (https://www.simap.ch/api, Projektsuche
 * publications/v2/project/project-search), die ohne Konto und ohne Schlüssel zugänglich ist. Es wird nichts
 * von den Webseiten ausgelesen (kein Scraping). Die Treffer verlinken auf die Publikation bei simap.ch;
 * massgebend sind immer die Unterlagen dort.
 *
 * Modus über SIMAP: "live" (Standard) oder "demo" (fiktive Beispiele, z. B. ohne Internetzugang oder in Tests).
 * Die Felder der Antwort werden tolerant gelesen, weil simap sie mehrsprachig liefert.
 */

export interface Ausschreibung {
  quelle: "simap" | "simap-demo";
  id: string;
  titel: string;
  auftraggeber: string;
  ort: string;
  kanton: string;
  art: string;        // Publikationsart, z. B. Ausschreibung, Zuschlag
  verfahren: string;  // offen, selektiv, Einladung, freihändig
  publiziert: string | null; // YYYY-MM-DD
  frist: string | null;      // Eingabefrist YYYY-MM-DD
  url: string;
  bkp: string[];
  cpv: string[];
}

export interface Suche { q: string; kanton?: string; weiter?: string; }
export interface SuchErgebnis { modus: "live" | "demo"; treffer: Ausschreibung[]; weiter: string | null; }

export interface SimapQuelle { modus: "live" | "demo"; suche(s: Suche): Promise<SuchErgebnis>; }

const BASIS = "https://www.simap.ch";

/* ---------- tolerantes Lesen der Antwort ---------- */
type J = Record<string, unknown>;
const istObj = (v: unknown): v is J => !!v && typeof v === "object" && !Array.isArray(v);
/** Text aus einem mehrsprachigen Feld ({de, fr, it, en}) oder einer Zeichenkette */
export function text(v: unknown, lang = "de"): string {
  if (v == null) return "";
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (istObj(v)) {
    for (const k of [lang, "de", "fr", "it", "en", "rm"]) if (typeof v[k] === "string" && v[k]) return v[k] as string;
    for (const k of ["name", "title", "value", "label"]) if (v[k] != null) return text(v[k], lang);
  }
  return "";
}
const erstes = (o: J, ...keys: string[]) => { for (const k of keys) { const v = k.split(".").reduce<unknown>((a, p) => (istObj(a) ? a[p] : undefined), o); if (v != null && v !== "") return v; } return undefined; };
const datum = (v: unknown): string | null => { const s = text(v); const m = /^(\d{4}-\d{2}-\d{2})/.exec(s); return m ? m[1]! : null; };
const liste = (v: unknown): string[] => (Array.isArray(v) ? v.map(x => (istObj(x) ? text(erstes(x, "code", "id", "value")) : text(x))).filter(Boolean) : []);

const ART: Record<string, string> = { tender: "Ausschreibung", advance_notice: "Vorankündigung", award_tender: "Zuschlag", award_study_contract: "Zuschlag Studienauftrag", award_competition: "Zuschlag Wettbewerb", direct_award: "Freihändiger Zuschlag", revocation: "Widerruf", abandonment: "Abbruch", selective_offering_phase: "Angebotsphase (selektiv)", participant_selection: "Teilnehmerauswahl", rectification: "Berichtigung", competition: "Wettbewerb", study_contract: "Studienauftrag" };
const VERFAHREN: Record<string, string> = { open: "Offenes Verfahren", selective: "Selektives Verfahren", invitation: "Einladungsverfahren", direct: "Freihändiges Verfahren", no_process: "ohne Verfahren" };

/** Wandelt einen Eintrag der simap-Projektsuche in eine Ausschreibung */
export function ausSimap(p: J, lang = "de"): Ausschreibung | null {
  const id = text(erstes(p, "id", "projectId", "projectNumber"));
  const titel = text(erstes(p, "title", "projectTitle", "name"), lang);
  if (!id || !titel) return null;
  const art = text(erstes(p, "pubType", "newestPubType", "publicationType"));
  const verfahren = text(erstes(p, "processType", "procedureType"));
  return {
    quelle: "simap", id, titel,
    auftraggeber: text(erstes(p, "procOfficeName", "procurementOffice.name", "procOffice.name", "issuedBy", "organization"), lang),
    ort: text(erstes(p, "orderAddress.city", "orderAddress.town", "placeOfDelivery", "city"), lang),
    kanton: text(erstes(p, "orderAddress.cantonId", "orderAddress.canton", "cantonId", "canton")).replace(/^CH-/, ""),
    art: ART[art] ?? art, verfahren: VERFAHREN[verfahren] ?? verfahren,
    publiziert: datum(erstes(p, "publicationDate", "newestPublicationDate", "pubDate")),
    frist: datum(erstes(p, "offerDeadline", "deadline", "offerDeadlineDate")),
    url: `${BASIS}/${lang}/project-detail/${encodeURIComponent(id)}`,
    bkp: liste(erstes(p, "bkpCodes", "bkp")), cpv: liste(erstes(p, "cpvCodes", "cpv"))
  };
}

/** Liest die Liste und den Wert für die nächste Seite aus der Antwort */
export function leseAntwort(d: unknown, lang = "de"): { treffer: Ausschreibung[]; weiter: string | null } {
  const o = istObj(d) ? d : {};
  const roh = (Array.isArray(d) ? d : erstes(o, "projects", "results", "items", "content")) as unknown;
  const treffer = (Array.isArray(roh) ? roh : []).filter(istObj).map(p => ausSimap(p, lang)).filter((a): a is Ausschreibung => !!a);
  const w = erstes(o, "pagination.lastItem", "lastItem");
  return { treffer, weiter: w != null ? text(w) : null };
}

/* ---------- Live-Schnittstelle ---------- */
export function simapLive(fetchFn: typeof fetch = fetch, lang = "de"): SimapQuelle {
  let cookie = "";
  const cache = new Map<string, { zeit: number; erg: SuchErgebnis }>();
  return {
    modus: "live",
    async suche(s) {
      const u = new URL(`${BASIS}/api/publications/v2/project/project-search`);
      u.searchParams.set("lang", lang);
      if (s.q) u.searchParams.set("search", s.q);
      if (s.kanton) u.searchParams.set("orderAddressCantons", s.kanton);
      if (s.weiter) u.searchParams.set("lastItem", s.weiter);
      const key = u.toString(), alt = cache.get(key);
      if (alt && Date.now() - alt.zeit < 10 * 60_000) return alt.erg;
      // simap setzt beim ersten Aufruf ein Sitzungs-Cookie; danach wird die Anfrage mit Cookie wiederholt
      let r: Response | null = null;
      for (let versuch = 0; versuch < 2; versuch++) {
        r = await fetchFn(key, { headers: { accept: "application/json", "user-agent": "VossAIProcurement/1.0", ...(cookie ? { cookie } : {}) }, signal: AbortSignal.timeout(15_000) });
        const sc = r.headers.get("set-cookie");
        if (sc) cookie = sc.split(/,(?=[^ ;]+=)/).map(c => c.split(";")[0]!.trim()).join("; ");
        if (r.ok || !sc) break;
      }
      if (!r!.ok) throw new Error(`simap.ch antwortet mit Fehler ${r!.status}`);
      const erg: SuchErgebnis = { modus: "live", ...leseAntwort(await r!.json(), lang) };
      cache.set(key, { zeit: Date.now(), erg });
      if (cache.size > 200) cache.delete(cache.keys().next().value!);
      return erg;
    }
  };
}

/* ---------- Demo: fiktive Ausschreibungen ---------- */
const d = (tage: number) => new Date(Date.now() + tage * 86_400_000).toISOString().slice(0, 10);
export const DEMO_AUSSCHREIBUNGEN = (): Ausschreibung[] => [
  ["demo-001", "Umbau Verwaltungsgebäude zu Wohnungen: Gipserarbeiten (BKP 271)", "Liegenschaftsverwaltung Musterstadt (fiktiv)", "Musterstadt", "BE", "open", -3, 30, ["271"], ["45410000"]],
  ["demo-002", "Neubau Schulhaus Lindenhof: Fenster in Holz-Metall (BKP 221)", "Schulgemeinde Lindenhof (fiktiv)", "Lindenhof", "ZH", "open", -6, 24, ["221"], ["45421000"]],
  ["demo-003", "Sanierung Hallenbad: Sanitäranlagen (BKP 25)", "Gemeinde Seewil (fiktiv)", "Seewil", "LU", "selective", -10, 18, ["251", "254"], ["45330000"]],
  ["demo-004", "Ersatzneubau Alterszentrum: Baumeisterarbeiten (BKP 211)", "Stiftung Abendrot Beispiel (fiktiv)", "Talstadt", "AG", "open", -1, 41, ["211"], ["45262000"]],
  ["demo-005", "Instandsetzung Werkhof: Bodenbeläge (BKP 281)", "Stadt Beispielhausen (fiktiv)", "Beispielhausen", "SG", "invitation", -2, 14, ["281"], ["45432000"]],
  ["demo-006", "Neubau Feuerwehrmagazin: Elektroanlagen (BKP 23)", "Gemeinde Bergli (fiktiv)", "Bergli", "GR", "open", -8, 21, ["232", "233"], ["45310000"]],
  ["demo-007", "Gesamtsanierung Wohnsiedlung: Küchen (BKP 258)", "Wohnbaugenossenschaft Muster (fiktiv)", "Musterstadt", "BE", "open", -4, 27, ["258"], ["39141000"]],
  ["demo-008", "Umnutzung Bürogebäude: Sonnenschutz (BKP 228)", "Kanton Beispiel, Hochbauamt (fiktiv)", "Hauptort", "SO", "selective", -12, 9, ["228"], ["45421150"]],
  ["demo-009", "Zuschlag: Malerarbeiten Turnhalle (BKP 285)", "Schulgemeinde Lindenhof (fiktiv)", "Lindenhof", "ZH", "invitation", -20, null, ["285"], ["45442100"], "award_tender"]
].map(([id, titel, ag, ort, kt, verf, pub, frist, bkp, cpv, art]) => ({
  quelle: "simap-demo" as const, id: id as string, titel: titel as string, auftraggeber: ag as string, ort: ort as string, kanton: kt as string,
  art: ART[(art as string) ?? "tender"]!, verfahren: VERFAHREN[verf as string]!, publiziert: d(pub as number), frist: frist == null ? null : d(frist as number),
  url: "", bkp: bkp as string[], cpv: cpv as string[]
}));

export function simapDemo(): SimapQuelle {
  return {
    modus: "demo",
    async suche(s) {
      const q = s.q.trim().toLowerCase();
      const treffer = DEMO_AUSSCHREIBUNGEN().filter(a => (!q || `${a.titel} ${a.auftraggeber} ${a.ort} ${a.bkp.join(" ")}`.toLowerCase().includes(q)) && (!s.kanton || a.kanton === s.kanton));
      return { modus: "demo", treffer, weiter: null };
    }
  };
}

export const simapAusUmgebung = (env: NodeJS.ProcessEnv = process.env): SimapQuelle => (env.SIMAP === "demo" ? simapDemo() : simapLive());
