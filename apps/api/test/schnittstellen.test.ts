import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SimulierteKi } from "../src/ki/dienst.js";
import type { MailVersand } from "../src/schnittstellen/mail.js";
import { leseAntwort, simapLive } from "../src/schnittstellen/simap.js";
import { testApp } from "./hilfen.js";

/** Mailserver-Attrappe: merkt sich, was verschickt würde */
const postfach: { an: string; betreff: string; text: string }[] = [];
const attrappe: MailVersand = { aktiv: true, absender: "voss@firma.test", sende: async (an, betreff, text) => { if (an.startsWith("kaputt")) throw new Error("550 Empfänger unbekannt"); postfach.push({ an, betreff, text }); } };

describe("Schnittstellen", () => {
  let T: Awaited<ReturnType<typeof testApp>>;
  let pid = "";
  beforeAll(async () => { T = await testApp(new SimulierteKi(), { mail: attrappe }); pid = T.demo.projektId; }, 60_000);
  afterAll(async () => { await T.close(); });

  it("Überblick: ERP-Standardwerte, Mailserver, simap im Demo-Modus", async () => {
    const r = (await (await T.als("einkauf@demo.voss.ai")).get("/api/schnittstellen")).json();
    expect(r.erp.mwst_satz).toBe(8.1);
    expect(r.erp.sap).toMatchObject({ buchungskreis: "1000", belegart: "NB" });
    expect(r.mail).toMatchObject({ server: true, demo: true, ich: true });
    expect(r.simap.modus).toBe("demo");
  });

  it("Demo-Mandant: Entscheid erzeugt Benachrichtigungen nur im Postausgang, nichts wird verschickt", async () => {
    const gl = await T.als("gl@demo.voss.ai");
    const r = await gl.post(`/api/projekte/${pid}/pakete/271/entscheide`, { art: "freigabe" });
    expect(r.statusCode, r.body).toBe(201);
    await T.app.mail.leeren();
    expect(postfach).toEqual([]);
    const aus = (await gl.get("/api/mail/ausgang")).json();
    expect(aus.map((m: any) => m.an).sort()).toEqual(["einkauf@demo.voss.ai", "el@demo.voss.ai"]);
    expect(aus.every((m: any) => m.status === "demo" && m.anlass === "entscheid.freigabe")).toBe(true);
    expect(aus[0].betreff).toContain("BKP 271");
    expect(aus[0].text).toContain("Bestellung");
    expect((await (await T.als("einkauf@demo.voss.ai")).get("/api/mail/ausgang")).statusCode).toBe(403);
  });

  it("ERP-Export: Abacus-CSV, SAP-CSV und IDoc ORDERS05 mit der freigegebenen Vergabe", async () => {
    const el = await T.als("el@demo.voss.ai");
    const ab = await el.get(`/api/projekte/${pid}/export/erp/abacus.csv`);
    expect(ab.statusCode).toBe(200);
    expect(ab.headers["content-disposition"]).toMatch(/Bestellungen_Abacus_.*\.csv/);
    const zeilen = ab.body.replace(/^﻿/, "").trim().split("\r\n");
    expect(zeilen[0]).toContain("Kreditor-Nr;Kreditor");
    expect(zeilen).toHaveLength(2);
    const z = zeilen[1]!.split(";");
    expect(z[9]).toBe("271");
    const netto = Number(z[11]), mwst = Number(z[14]), brutto = Number(z[15]);
    expect(mwst).toBeCloseTo(netto * 0.081, 1);
    expect(brutto).toBeCloseTo(netto + mwst, 2);
    expect(z[3]).not.toBe(""); // Kreditor-Nr aus der Bieterliste

    const sap = await el.get(`/api/projekte/${pid}/export/erp/sap.csv`);
    expect(sap.body).toContain("IHREZ;BSART;BUKRS;EKORG");
    expect(sap.body).toMatch(/;NB;1000;1000;001;/);

    const x = await el.get(`/api/projekte/${pid}/export/erp/sap-orders05.xml`);
    expect(x.headers["content-type"]).toContain("application/xml");
    expect(x.body).toContain("<IDOCTYP>ORDERS05</IDOCTYP>");
    expect(x.body).toContain("<PARVW>LF</PARVW>");
    expect((x.body.match(/<IDOC BEGIN="1">/g) ?? []).length).toBe(1);
    expect((await el.get(`/api/projekte/${pid}/export/erp/datev.csv`)).statusCode).toBe(400);
    const audit = (await el.get("/api/audit")).json();
    expect(audit.eintraege.filter((e: any) => e.aktion === "export.erp").length).toBe(3);
  });

  it("ERP-Einstellungen: nur Geschäftsleitung/Administration, wirken auf den Export", async () => {
    expect((await (await T.als("el@demo.voss.ai")).put("/api/schnittstellen/erp", { mwst_satz: 7.7 })).statusCode).toBe(403);
    const gl = await T.als("gl@demo.voss.ai");
    const r = await gl.put("/api/schnittstellen/erp", { mwst_satz: 8.1, sap: { buchungskreis: "CH01", werk: "W100" }, kreditoren: {} });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().sap).toMatchObject({ buchungskreis: "CH01", werk: "W100", einkaufsorg: "1000" });
    const x = (await gl.get(`/api/projekte/${pid}/export/erp/sap-orders05.xml`)).body;
    expect(x).toContain("<ORGID>CH01</ORGID>");
    expect(x).toContain("<WERKS>W100</WERKS>");
    expect((await gl.put("/api/schnittstellen/erp", { sap: { buchungskreis: "ZU-LANG" } })).statusCode).toBe(400);
  });

  it("echter Mandant mit Mailserver: verschickt an die zuständige Stufe, Abmeldung und Fehler werden beachtet", async () => {
    await T.db.query("UPDATE mandant SET demo = false WHERE id = $1", [T.demo.mandantId]);
    const ek = await T.als("einkauf@demo.voss.ai");
    // Einkaufsleitung meldet sich ab: bekommt nichts mehr
    const el = await T.als("el@demo.voss.ai");
    expect((await el.put("/api/mail/ich", { an: false })).json()).toEqual({ an: false });
    postfach.length = 0;
    // BKP 211 liegt über CHF 150'000 (Stufe C): nur die Geschäftsleitung wird benachrichtigt
    expect((await ek.post(`/api/projekte/${pid}/pakete/211/analyse`)).statusCode).toBe(200);
    await T.app.mail.leeren();
    expect(postfach.map(p => p.an)).toEqual(["gl@demo.voss.ai"]);
    expect(postfach[0]!.betreff).toMatch(/^Freigabe wartet: BKP 211 Baumeisterarbeiten.*\(Stufe C\)$/);
    expect(postfach[0]!.text).toContain("Abschalten: Verwaltung");
    // BKP 281 (Stufe B): Einkaufsleitung ist abgemeldet, also keine Mail
    postfach.length = 0;
    expect((await ek.post(`/api/projekte/${pid}/pakete/281/analyse`)).statusCode).toBe(200);
    await T.app.mail.leeren();
    expect(postfach).toEqual([]);
    await el.put("/api/mail/ich", { an: true });

    // Testmail an sich selbst (Administration), Fehler des Servers landen im Postausgang
    const ad = await T.als("admin@demo.voss.ai");
    const t = await ad.post("/api/mail/test");
    expect(t.statusCode).toBe(200);
    await T.app.mail.leeren();
    expect(postfach.some(p => p.an === "admin@demo.voss.ai" && p.betreff.includes("Test"))).toBe(true);
    await T.db.query("UPDATE benutzer SET email = 'kaputt@demo.voss.ai' WHERE email = 'admin@demo.voss.ai'");
    const ad2 = await T.als("kaputt@demo.voss.ai");
    await ad2.post("/api/mail/test");
    await T.app.mail.leeren();
    const fehler = (await ad2.get("/api/mail/ausgang")).json().find((m: any) => m.an === "kaputt@demo.voss.ai");
    expect(fehler).toMatchObject({ status: "fehler", fehler: "550 Empfänger unbekannt" });
    expect((await ek.post("/api/mail/test")).statusCode).toBe(403);
    await T.db.query("UPDATE mandant SET demo = true WHERE id = $1", [T.demo.mandantId]);
  });

  it("simap: Suche in den Demo-Beispielen, Merkliste und Projekt aus einer Ausschreibung", async () => {
    const ek = await T.als("einkauf@demo.voss.ai");
    const s = (await ek.get("/api/simap/suche?q=Gipser")).json();
    expect(s.modus).toBe("demo");
    expect(s.treffer).toHaveLength(1);
    const a = s.treffer[0];
    expect(a).toMatchObject({ quelle: "simap-demo", bkp: ["271"] });
    expect((await ek.get("/api/simap/suche?kanton=ZH")).json().treffer.every((t: any) => t.kanton === "ZH")).toBe(true);
    expect((await ek.get("/api/simap/suche?kanton=zuerich")).statusCode).toBe(400);

    const m = await ek.post("/api/ausschreibungen", a);
    expect(m.statusCode, m.body).toBe(201);
    expect((await ek.post("/api/ausschreibungen", a)).statusCode).toBe(201); // doppelt merken legt nichts doppelt an
    expect((await ek.get("/api/ausschreibungen")).json()).toHaveLength(1);
    expect((await ek.post("/api/ausschreibungen", { ...a, id: "x", url: "https://boese.example/" })).statusCode).toBe(400);
    expect((await (await T.als("lesen@demo.voss.ai")).post("/api/ausschreibungen", a)).statusCode).toBe(403);

    const id = m.json().id;
    expect((await ek.post(`/api/ausschreibungen/${id}/projekt`)).statusCode).toBe(403);
    const el = await T.als("el@demo.voss.ai");
    const p = await el.post(`/api/ausschreibungen/${id}/projekt`);
    expect(p.statusCode, p.body).toBe(201);
    expect(p.json().kurz).toBe("Umbau Verwaltungsgebäude zu Wohnungen");
    expect((await el.post(`/api/ausschreibungen/${id}/projekt`)).statusCode).toBe(409);
    expect((await el.get("/api/projekte")).json().map((x: any) => x.id)).toContain(p.json().id);
    expect((await el.get("/api/ausschreibungen")).json()[0].projekt_id).toBe(p.json().id);
    expect((await ek.del(`/api/ausschreibungen/${id}`)).json()).toEqual({ ok: true });
  });

  it("Datenexport des Mandanten enthält Ausschreibungen und Postausgang", async () => {
    const ex = (await (await T.als("kaputt@demo.voss.ai")).get("/api/mandant/export")).json();
    expect(Array.isArray(ex.ausschreibungen)).toBe(true);
    expect(ex.mails.length).toBeGreaterThan(0);
    expect(ex.mandant.schnittstellen.erp.sap.buchungskreis).toBe("CH01");
  });
});

describe("simap-Schnittstelle (offizielle Lese-API)", () => {
  const BEISPIEL = {
    projects: [
      { id: "a1b2", projectNumber: "1234", title: { de: "Neubau Werkhof: Holzbau", fr: "Nouvelle construction" }, procOfficeName: { de: "Gemeinde Beispiel" }, pubType: "tender", processType: "open",
        publicationDate: "2026-12-01", offerDeadline: "2027-01-15T12:00:00", orderAddress: { cantonId: "BE", city: { de: "Bern" } }, bkpCodes: [{ code: "214" }], cpvCodes: ["45422000"] },
      { id: "ohne-titel" }
    ],
    pagination: { lastItem: "20261201|a1b2", itemsPerPage: 20 }
  };

  it("liest mehrsprachige Felder und die nächste Seite", () => {
    const r = leseAntwort(BEISPIEL);
    expect(r.weiter).toBe("20261201|a1b2");
    expect(r.treffer).toEqual([{ quelle: "simap", id: "a1b2", titel: "Neubau Werkhof: Holzbau", auftraggeber: "Gemeinde Beispiel", ort: "Bern", kanton: "BE", art: "Ausschreibung", verfahren: "Offenes Verfahren",
      publiziert: "2026-12-01", frist: "2027-01-15", url: "https://www.simap.ch/de/project-detail/a1b2", bkp: ["214"], cpv: ["45422000"] }]);
    expect(leseAntwort(null).treffer).toEqual([]);
  });

  it("fragt die Projektsuche mit Sprache, Suchbegriff und Kanton ab und wiederholt mit Sitzungs-Cookie", async () => {
    const aufrufe: { url: string; cookie?: string }[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      const cookie = (init?.headers as Record<string, string>)?.cookie;
      aufrufe.push({ url, cookie });
      if (!cookie) return new Response("{}", { status: 401, headers: { "set-cookie": "SESSION=abc; Path=/; HttpOnly" } });
      return new Response(JSON.stringify(BEISPIEL), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    const q = simapLive(f);
    const r = await q.suche({ q: "Holzbau", kanton: "BE" });
    expect(r.treffer).toHaveLength(1);
    expect(aufrufe).toHaveLength(2);
    const u = new URL(aufrufe[0]!.url);
    expect(u.origin + u.pathname).toBe("https://www.simap.ch/api/publications/v2/project/project-search");
    expect(Object.fromEntries(u.searchParams)).toEqual({ lang: "de", search: "Holzbau", orderAddressCantons: "BE" });
    expect(aufrufe[1]!.cookie).toBe("SESSION=abc");
    await q.suche({ q: "Holzbau", kanton: "BE" });
    expect(aufrufe).toHaveLength(2); // aus dem Zwischenspeicher
  });

  it("meldet Fehler von simap als 502 an die Oberfläche", async () => {
    const T = await testApp(new SimulierteKi(), { simap: simapLive((async () => { throw new Error("getaddrinfo ENOTFOUND"); }) as typeof fetch) });
    try {
      const ek = await T.als("einkauf@demo.voss.ai");
      const r = await ek.get("/api/simap/suche?q=Schule");
      expect(r.statusCode).toBe(502);
      expect(r.json().fehler).toContain("nicht erreichbar");
      expect((await ek.get("/api/simap/suche?q=Schule&demo=1")).json().modus).toBe("demo");
    } finally { await T.close(); }
  }, 60_000);
});
