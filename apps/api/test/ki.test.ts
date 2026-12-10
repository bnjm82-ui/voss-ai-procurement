import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ClaudeKi } from "../src/ki/dienst.js";
import { testApp } from "./hilfen.js";

const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64");
const csvAngebot = (bieter: string, f: number[]) =>
  `Bieter;Pos;Text;Menge;Einheit;Einheitspreis\n${bieter};281.010;Vinyl-Designbelag;1640;m2;${f[0]}\n${bieter};281.020;Sockelleisten;1900;m;${f[1]}\n${bieter};281.030;Untergrund;1640;m2;${f[2]}`;

describe("Angebote und Analyse (ohne KI-Zugang)", () => {
  let T: Awaited<ReturnType<typeof testApp>>;
  beforeAll(async () => { T = await testApp(); }, 60_000);
  afterAll(async () => { await T.close(); });
  const pfad = (r = "") => `/api/projekte/${T.demo.projektId}/pakete/281${r}`;

  it("liest CSV-Angebote ein; der Preisspiegel stammt dann aus den Angeboten", async () => {
    const u = await T.als("einkauf@demo.voss.ai");
    for (const [n, f] of [["Alpha Boden AG", [52, 18, 8]], ["Beta Bau GmbH", [55, 6, 8]], ["Gamma AG", [54, 19, 9]]] as const) {
      const r = await u.post(pfad("/angebote"), { dateiname: `${n}.csv`, mime: "text/csv", inhalt_base64: b64(csvAngebot(n, [...f])) });
      expect(r.statusCode).toBe(201);
      expect(r.json().bieter_name).toBe(n);
    }
    const d = (await u.get(pfad())).json();
    expect(d.preisspiegel.quelle).toBe("angebote");
    expect(d.preisspiegel.angebote.map((a: any) => a.bieter)).toEqual(["Alpha Boden AG", "Beta Bau GmbH", "Gamma AG"]);
    const beta = d.preisspiegel.angebote[1];
    expect(beta.auffaelligkeiten.some((f: any) => /unter Median/.test(f.t))).toBe(true);
    const c = (await u.get(`/api/projekte/${T.demo.projektId}/cockpit`)).json();
    expect(c.angebote.filter((a: any) => a.bkp === "281")).toHaveLength(3);
  });

  it("PDF ohne KI-Zugang: verständlicher Fehler, Lauf wird protokolliert", async () => {
    const u = await T.als("einkauf@demo.voss.ai");
    const r = await u.post(pfad("/angebote"), { dateiname: "a.pdf", mime: "application/pdf", inhalt_base64: b64("%PDF-1.4 test") });
    expect(r.statusCode).toBe(503);
    expect(r.json().fehler).toContain("CSV");
    const L = (await (await T.als("gl@demo.voss.ai")).get("/api/ki/laeufe")).json();
    expect(L.find((l: any) => l.status === "fehler" && l.art === "angebot_lesen")).toBeTruthy();
  });

  it("lehnt falsche Dateien ab", async () => {
    const u = await T.als("einkauf@demo.voss.ai");
    expect((await u.post(pfad("/angebote"), { dateiname: "x.pdf", mime: "application/pdf", inhalt_base64: b64("kein pdf") })).statusCode).toBe(400);
    expect((await u.post(pfad("/angebote"), { dateiname: "x.bin", mime: "application/octet-stream", inhalt_base64: b64(Buffer.from([1, 0, 2])) })).statusCode).toBe(400);
  });

  it("Nur-Lesen darf keine Angebote einlesen und keine Analyse starten", async () => {
    const u = await T.als("lesen@demo.voss.ai");
    expect((await u.post(pfad("/angebote"), { dateiname: "a.csv", mime: "text/csv", inhalt_base64: b64(csvAngebot("X", [1, 1, 1])) })).statusCode).toBe(403);
    expect((await u.post(pfad("/analyse"))).statusCode).toBe(403);
  });

  it("Analyse liefert Empfehlung, Risiken und Rückfragen und erscheint im Cockpit und im Protokoll", async () => {
    const u = await T.als("einkauf@demo.voss.ai");
    const r = await u.post(pfad("/analyse"));
    expect(r.statusCode).toBe(200);
    const a = r.json();
    expect(a.simuliert).toBe(true);
    expect(a.quelle).toBe("angebote");
    expect(["Alpha Boden AG", "Beta Bau GmbH", "Gamma AG"]).toContain(a.ergebnis.empfehlung.bieter);
    expect(a.ergebnis.risiken.some((x: any) => x.bieter === "Beta Bau GmbH")).toBe(true);
    expect(a.ergebnis.rueckfragen.map((x: any) => x.bieter)).toContain("Beta Bau GmbH");
    const c = (await u.get(`/api/projekte/${T.demo.projektId}/cockpit`)).json();
    expect(c.analysen.find((x: any) => x.bkp === "281").ergebnis.empfehlung.bieter).toBe(a.ergebnis.empfehlung.bieter);
    const audit = (await (await T.als("gl@demo.voss.ai")).get("/api/audit")).json();
    expect(audit.eintraege.map((e: any) => e.aktion)).toEqual(expect.arrayContaining(["ki.analyse", "angebot.eingelesen"]));
  });

  it("Freigabe vermerkt die KI-Empfehlung; danach lassen sich Angebote nicht mehr entfernen", async () => {
    const el = await T.als("el@demo.voss.ai");
    expect((await el.post(pfad("/entscheide"), { art: "freigabe" })).statusCode).toBe(201);
    const audit = (await el.get("/api/audit")).json();
    const e = audit.eintraege.find((x: any) => x.aktion === "entscheid.freigabe");
    expect(e.details.preisspiegel).toBe("angebote");
    expect(e.details.ki_empfehlung).toBeTruthy();
    const u = await T.als("einkauf@demo.voss.ai");
    const A = (await u.get(pfad("/angebote"))).json();
    expect((await u.del(pfad(`/angebote/${A[0].id}`))).statusCode).toBe(409);
  });

  it("KI-Budget: Geschäftsleitung setzt es; ist es aufgebraucht, starten keine Läufe mehr", async () => {
    const gl = await T.als("gl@demo.voss.ai");
    expect((await (await T.als("einkauf@demo.voss.ai")).put("/api/ki/budget", { budget_usd: 0 })).statusCode).toBe(403);
    expect((await gl.put("/api/ki/budget", { budget_usd: 0 })).statusCode).toBe(200);
    const r = await (await T.als("einkauf@demo.voss.ai")).post(`/api/projekte/${T.demo.projektId}/pakete/282/analyse`);
    expect(r.statusCode).toBe(429);
    await gl.put("/api/ki/budget", { budget_usd: null });
    const s = (await gl.get("/api/ki/status")).json();
    expect(s).toMatchObject({ aktiv: false, monat: { budget_usd: null } });
  });
});

describe("Claude-Anbindung", () => {
  const antwort = (parsed: unknown, stop = "end_turn") => ({ parsed_output: parsed, stop_reason: stop, model: "claude-opus-5-5", usage: { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } });
  const extrakt = { bieter: "Delta Bodenbau AG", angebotsdatum: "2027-01-10", gueltig_bis: null, positionen: [{ lv_nr: "281.010", text: "Vinyl", menge: 1640, einheit: "m2", einheitspreis: 50, gesamt: null }], total_netto: 82000, rabatt_prozent: null, skonto_prozent: 2, mwst_prozent: 8.1, lieferfrist_wo: 3, vorbehalte: ["Preise exkl. Teuerung"] };

  it("schickt PDFs als Dokument mit Schema, Fallback und Caching und protokolliert Tokens und Kosten", async () => {
    const parse = vi.fn().mockResolvedValue(antwort(extrakt));
    const ki = new ClaudeKi({ beta: { messages: { parse } } } as any);
    const T = await testApp(ki);
    try {
      const u = await T.als("einkauf@demo.voss.ai");
      const r = await u.post(`/api/projekte/${T.demo.projektId}/pakete/281/angebote`, { dateiname: "delta.pdf", mime: "application/pdf", inhalt_base64: b64("%PDF-1.7 inhalt") });
      expect(r.statusCode).toBe(201);
      expect(r.json().ki).toMatchObject({ simuliert: false, modell: "claude-opus-5-5" });
      const req = parse.mock.calls[0]![0];
      expect(req.model).toBe("claude-opus-5-5");
      expect(req.betas).toContain("server-side-fallback-2026-07-01");
      expect(req.fallbacks).toBe("default");
      expect(req.output_config.format).toBeTruthy();
      expect(req.system[0].cache_control).toEqual({ type: "ephemeral" });
      expect(req.messages[0].content[0]).toMatchObject({ type: "document", source: { media_type: "application/pdf" } });
      const L = (await (await T.als("gl@demo.voss.ai")).get("/api/ki/laeufe")).json();
      expect(L[0]).toMatchObject({ status: "ok", simuliert: false, tokens_ein: 1000, tokens_aus: 500 });
      expect(L[0].kosten_usd).toBeCloseTo((1000 * 4 + 500 * 20) / 1e6, 6);
    } finally { await T.close(); }
  });

  it("Ablehnung durch die KI wird gemeldet und protokolliert", async () => {
    const parse = vi.fn().mockResolvedValue(antwort(null, "refusal"));
    const T = await testApp(new ClaudeKi({ beta: { messages: { parse } } } as any));
    try {
      const r = await (await T.als("einkauf@demo.voss.ai")).post(`/api/projekte/${T.demo.projektId}/pakete/281/analyse`);
      expect(r.statusCode).toBe(502);
      expect(r.json().fehler).toContain("abgelehnt");
      const L = (await (await T.als("gl@demo.voss.ai")).get("/api/ki/laeufe")).json();
      expect(L[0].status).toBe("abgelehnt");
    } finally { await T.close(); }
  });

  it("Frag das Projekt: schickt Projektdaten als gecachten Block, protokolliert den Lauf und prüft die Quellen", async () => {
    const parse = vi.fn().mockResolvedValue(antwort({ antwort: "Die grössten Risiken liegen bei BKP 281.", rechenweg: ["Abweichungen je Paket verglichen"], quellen: [{ art: "paket", bkp: "281", titel: "BKP 281" }, { art: "paket", bkp: "999", titel: "erfunden" }], sicherheit: 140 }));
    const T = await testApp(new ClaudeKi({ beta: { messages: { parse } } } as any));
    try {
      const u = await T.als("einkauf@demo.voss.ai");
      const r = await u.post(`/api/projekte/${T.demo.projektId}/frage`, { frage: "Wo liegen die grössten Kostenrisiken?", heute_kw: 6 });
      expect(r.statusCode).toBe(200);
      const a = r.json();
      expect(a).toMatchObject({ simuliert: false, modell: "claude-opus-5-5", sicherheit: 100 });
      expect(a.quellen.map((q: any) => q.bkp)).toEqual(["281", null]);
      const req = parse.mock.calls[0]![0];
      expect(req.output_config).toMatchObject({ effort: "medium" });
      expect(req.messages[0].content[0].cache_control).toEqual({ type: "ephemeral" });
      const daten = JSON.parse(req.messages[0].content[0].text.replace(/^<projektdaten>\n|\n<\/projektdaten>$/g, ""));
      expect(daten.stand.heute_kw).toBe(6);
      expect(daten.pakete.length).toBeGreaterThan(20);
      expect(daten.pakete[0]).toHaveProperty("freigabestufe");
      expect(req.messages[0].content[1].text).toContain("grössten Kostenrisiken");
      const L = (await (await T.als("gl@demo.voss.ai")).get("/api/ki/laeufe")).json();
      expect(L[0]).toMatchObject({ art: "frage", status: "ok", bkp: null });
      const audit = (await (await T.als("gl@demo.voss.ai")).get("/api/audit")).json();
      expect(audit.eintraege.map((e: any) => e.aktion)).toContain("ki.frage");
    } finally { await T.close(); }
  });
});

describe("Frag das Projekt ohne KI-Zugang", () => {
  it("meldet 503, damit die Oberfläche selbst rechnet; leere Fragen werden abgewiesen", async () => {
    const T = await testApp();
    try {
      const u = await T.als("gl@demo.voss.ai");
      expect((await u.post(`/api/projekte/${T.demo.projektId}/frage`, { frage: "Wie steht das Budget?" })).statusCode).toBe(503);
      expect((await u.post(`/api/projekte/${T.demo.projektId}/frage`, { frage: "" })).statusCode).toBe(400);
    } finally { await T.close(); }
  });
});
