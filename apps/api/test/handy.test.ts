import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from "node:crypto";
import { isoCBOR } from "@simplewebauthn/server/helpers";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { aktuellerSchritt, code } from "../src/auth/totp.js";
import { erstellePush, type PushAbo, type PushDienst, type PushNachricht } from "../src/push.js";
import { erlaubterPushDienst } from "../src/routes/handy.js";
import { PW, testApp } from "./hilfen.js";

const ORIGIN = "https://voss.test", RPID = "voss.test";
const b64 = (b: Uint8Array | Buffer) => Buffer.from(b).toString("base64url");
const sha = (b: Uint8Array | Buffer | string) => createHash("sha256").update(b).digest();

/** Kleiner Software-Authenticator (wie Face ID / Fingerabdruck, aber im Test): ES256-Schlüssel, Attestierung "none" */
class TestAuthenticator {
  private key: { privateKey: KeyObject; publicKey: KeyObject } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  readonly credId = randomBytes(16);
  private zaehler = 0;
  constructor(private origin = ORIGIN, private rpId = RPID) {}
  private authData(mitSchluessel: boolean) {
    const flags = Buffer.from([0x01 | 0x04 | (mitSchluessel ? 0x40 : 0)]);
    const z = Buffer.alloc(4); z.writeUInt32BE(++this.zaehler);
    if (!mitSchluessel) return Buffer.concat([sha(this.rpId), flags, z]);
    const jwk = this.key.publicKey.export({ format: "jwk" });
    const cose = isoCBOR.encode(new Map<number, number | Uint8Array>([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(jwk.x!, "base64url")], [-3, Buffer.from(jwk.y!, "base64url")]]));
    const len = Buffer.alloc(2); len.writeUInt16BE(this.credId.length);
    return Buffer.concat([sha(this.rpId), flags, z, Buffer.alloc(16), len, this.credId, Buffer.from(cose)]);
  }
  registriere(challenge: string) {
    const clientData = Buffer.from(JSON.stringify({ type: "webauthn.create", challenge, origin: this.origin }));
    const att = isoCBOR.encode(new Map<string, unknown>([["fmt", "none"], ["attStmt", new Map()], ["authData", this.authData(true)]]) as never);
    return { id: b64(this.credId), rawId: b64(this.credId), type: "public-key", clientExtensionResults: {}, response: { clientDataJSON: b64(clientData), attestationObject: b64(att), transports: ["internal"] } };
  }
  bestaetige(challenge: string) {
    const clientData = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge, origin: this.origin }));
    const ad = this.authData(false);
    const signatur = sign("sha256", Buffer.concat([ad, sha(clientData)]), this.key.privateKey);
    return { id: b64(this.credId), rawId: b64(this.credId), type: "public-key", clientExtensionResults: {}, response: { clientDataJSON: b64(clientData), authenticatorData: b64(ad), signature: b64(signatur) } };
  }
}

class TestPush implements PushDienst {
  gesendet: { abo: PushAbo; n: PushNachricht }[] = [];
  async schluessel() { return "BTestSchluessel"; }
  async sende(abo: PushAbo, n: PushNachricht) { if (abo.endpoint.includes("abgelaufen")) return "abgelaufen" as const; this.gesendet.push({ abo, n }); return "ok" as const; }
}

describe("Freigaben per Handy", () => {
  let T: Awaited<ReturnType<typeof testApp>>;
  const push = new TestPush();
  beforeAll(async () => { T = await testApp(undefined, { appUrl: ORIGIN, push }); }, 60_000);
  afterAll(async () => { await T.close(); });
  const pfad = (pid: string, bkp: string) => `/api/projekte/${pid}/pakete/${bkp}/entscheide`;

  it("listet offene Freigaben mit Stufe, Bestbieter und Recht der Rolle", async () => {
    const el = await T.als("el@demo.voss.ai");
    const r = (await el.get("/api/freigaben")).json();
    expect(r.offen).toHaveLength(30);
    expect(r.bestaetigung).toEqual([]);
    const x = r.offen[0];
    expect(x).toMatchObject({ projekt: { id: T.demo.projektId }, darf: true });
    expect(x.bestbieter.name).toBeTruthy();
    // Einkaufsleitung darf A und B, aber nicht C
    expect(r.offen.filter((o: any) => o.stufe === 2).every((o: any) => !o.darf)).toBe(true);
    expect(r.offen.filter((o: any) => o.stufe < 2).every((o: any) => o.darf)).toBe(true);
    // Zuerst die eigenen, dann nach Bestellfrist
    const eigene = r.offen.filter((o: any) => o.darf);
    expect(eigene.map((o: any) => o.bestellKW)).toEqual([...eigene.map((o: any) => o.bestellKW)].sort((a, b) => a - b));
    expect((await (await T.als("lesen@demo.voss.ai")).get("/api/freigaben")).json().offen.every((o: any) => !o.darf)).toBe(true);
  });

  it("Entscheid vom Handy ohne zweiten Faktor: wird gespeichert, mit Quelle im Prüfprotokoll", async () => {
    const gl = await T.als("gl@demo.voss.ai");
    const x = (await gl.get("/api/freigaben")).json().offen.find((o: any) => o.stufe === 2);
    const r = await gl.post(pfad(T.demo.projektId, x.bkp), { art: "ablehnen", begruendung: "Zu teuer", quelle: "handy" });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({ quelle: "handy", bestaetigt: null });
    const a = (await (await T.als("admin@demo.voss.ai")).get("/api/audit")).json().eintraege.find((e: any) => e.aktion === "entscheid.ablehnen");
    expect(a.details).toMatchObject({ quelle: "handy", bestaetigt: null, begruendung: "Zu teuer" });
    expect((await gl.get("/api/freigaben")).json().offen.find((o: any) => o.bkp === x.bkp).verlauf[0]).toMatchObject({ art: "ablehnen", begruendung: "Zu teuer" });
  });

  it("Passkey: Einrichten nur mit Passwort, danach verlangt jeder Entscheid eine frische Bestätigung", async () => {
    const el = await T.als("el@demo.voss.ai");
    expect((await el.post("/api/passkeys/optionen", { passwort: "falsch-falsch" })).statusCode).toBe(400);
    const o = (await el.post("/api/passkeys/optionen", { passwort: PW })).json();
    expect(o.rp.id).toBe(RPID);
    const handy = new TestAuthenticator();
    // Falsche Herkunft (Phishing-Seite) wird abgelehnt
    expect((await el.post("/api/passkeys", { antwort: new TestAuthenticator("https://voss-login.example").registriere(o.challenge), name: "x" })).statusCode).toBe(400);
    const o2 = (await el.post("/api/passkeys/optionen", { passwort: PW })).json();
    const reg = await el.post("/api/passkeys", { antwort: handy.registriere(o2.challenge), name: "iPhone von Elias" });
    expect(reg.statusCode).toBe(201);
    expect((await el.get("/api/passkeys")).json()).toMatchObject([{ name: "iPhone von Elias" }]);

    const offen = (await el.get("/api/freigaben")).json();
    expect(offen.bestaetigung).toEqual(["passkey"]);
    const [x, y] = offen.offen.filter((o: any) => o.darf && o.stufe === 1);
    const ohne = await el.post(pfad(T.demo.projektId, x.bkp), { art: "freigabe", quelle: "handy" });
    expect(ohne.statusCode).toBe(428);
    const ch = ohne.json().bestaetigung;
    expect(ch.verfahren).toEqual(["passkey"]);
    expect(ch.passkey.allowCredentials[0].id).toBe(b64(handy.credId));
    // Bestätigung für Paket x gilt nicht für Paket y
    expect((await el.post(pfad(T.demo.projektId, y.bkp), { art: "freigabe", bestaetigung: { passkey: handy.bestaetige(ch.passkey.challenge) } })).statusCode).toBe(400);
    const ch2 = (await el.post(pfad(T.demo.projektId, x.bkp), { art: "freigabe" })).json().bestaetigung.passkey.challenge;
    const antwort = handy.bestaetige(ch2);
    const ok = await el.post(pfad(T.demo.projektId, x.bkp), { art: "freigabe", quelle: "handy", bestaetigung: { passkey: antwort } });
    expect(ok.statusCode).toBe(201);
    expect(ok.json()).toMatchObject({ bestaetigt: "passkey", quelle: "handy" });
    // Dieselbe Bestätigung ein zweites Mal: abgelehnt (einmalig)
    const ch3 = (await el.post(pfad(T.demo.projektId, y.bkp), { art: "freigabe" })).json().bestaetigung.passkey.challenge;
    expect(ch3).toBeTruthy();
    expect((await el.post(pfad(T.demo.projektId, y.bkp), { art: "freigabe", bestaetigung: { passkey: antwort } })).statusCode).toBe(400);
    // Fremder Passkey wird nicht akzeptiert
    expect((await el.post(pfad(T.demo.projektId, y.bkp), { art: "freigabe", bestaetigung: { passkey: new TestAuthenticator().bestaetige(ch3) } })).statusCode).toBe(400);

    const audit = (await (await T.als("admin@demo.voss.ai")).get("/api/audit")).json().eintraege;
    expect(audit.find((e: any) => e.aktion === "entscheid.freigabe").details).toMatchObject({ bestaetigt: "passkey", quelle: "handy" });
    expect(audit.map((e: any) => e.aktion)).toContain("passkey.eingerichtet");
    const erl = (await el.get("/api/freigaben")).json();
    expect(erl.offen.some((o: any) => o.bkp === x.bkp)).toBe(false);
    expect(erl.erledigt[0]).toMatchObject({ bkp: x.bkp, bestaetigt: "passkey", quelle: "handy" });

    // Entfernen nur mit Passwort; danach keine Bestätigung mehr nötig
    const pk = (await el.get("/api/passkeys")).json()[0];
    const del = (passwort: string) => T.app.inject({ method: "DELETE", url: `/api/passkeys/${pk.id}`, headers: { cookie: el.cookie, "x-voss": "1" }, payload: { passwort } });
    expect((await del("falsch-falsch")).statusCode).toBe(400);
    expect((await del(PW)).statusCode).toBe(200);
    expect((await el.get("/api/freigaben")).json().bestaetigung).toEqual([]);
  });

  it("Push: nur bekannte Dienste, Mitteilung an Berechtigte nach neuer Analyse, abgelaufene Abos werden entfernt", async () => {
    expect(erlaubterPushDienst("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(erlaubterPushDienst("https://web.push.apple.com/QG")).toBe(true);
    expect(erlaubterPushDienst("http://fcm.googleapis.com/x")).toBe(false);
    expect(erlaubterPushDienst("https://169.254.169.254/latest")).toBe(false);
    expect(erlaubterPushDienst("https://evilpush.apple.com.example.org/")).toBe(false);
    const keys = { p256dh: "B" + "x".repeat(80), auth: "y".repeat(16) };
    const gl = await T.als("gl@demo.voss.ai"), el = await T.als("el@demo.voss.ai"), ek = await T.als("einkauf@demo.voss.ai");
    expect((await gl.get("/api/push/schluessel")).json().schluessel).toBe("BTestSchluessel");
    expect((await gl.post("/api/push/abo", { endpoint: "https://intern.example/hook", keys })).statusCode).toBe(400);
    expect((await gl.post("/api/push/abo", { endpoint: "https://fcm.googleapis.com/fcm/send/gl", keys, geraet: "Android" })).statusCode).toBe(201);
    expect((await el.post("/api/push/abo", { endpoint: "https://web.push.apple.com/el", keys })).statusCode).toBe(201);
    expect((await el.post("/api/push/abo", { endpoint: "https://web.push.apple.com/abgelaufen", keys })).statusCode).toBe(201);

    expect((await gl.post("/api/push/test")).json().gesendet).toBe(1);
    push.gesendet.length = 0;
    // Analyse eines Stufe-C-Pakets durch den Einkauf: nur die Geschäftsleitung wird benachrichtigt
    const c = (await gl.get("/api/freigaben")).json().offen.find((o: any) => o.stufe === 2);
    expect((await ek.post(`/api/projekte/${T.demo.projektId}/pakete/${c.bkp}/analyse`)).statusCode).toBe(200);
    await vi.waitFor(() => expect(push.gesendet).toHaveLength(1));
    expect(push.gesendet[0]!.abo.endpoint).toContain("/gl");
    expect(push.gesendet[0]!.n).toMatchObject({ titel: "Freigabe wartet · Stufe C", url: `#/freigaben?k=${c.bkp}&p=${T.demo.projektId}` });
    expect(push.gesendet[0]!.n.text).not.toMatch(/CHF/);
    // Stufe B: Einkaufsleitung und Geschäftsleitung; das abgelaufene Abo verschwindet
    push.gesendet.length = 0;
    const b = (await gl.get("/api/freigaben")).json().offen.find((o: any) => o.stufe === 1);
    await ek.post(`/api/projekte/${T.demo.projektId}/pakete/${b.bkp}/analyse`);
    await vi.waitFor(() => expect(push.gesendet).toHaveLength(2));
    await vi.waitFor(async () => expect((await T.db.query("SELECT endpoint FROM push_abo WHERE endpoint LIKE '%abgelaufen'")).length).toBe(0));
    const del = await T.app.inject({ method: "DELETE", url: "/api/push/abo", headers: { cookie: gl.cookie, "x-voss": "1" }, payload: { endpoint: "https://fcm.googleapis.com/fcm/send/gl" } });
    expect(del.statusCode).toBe(200);
    expect((await gl.post("/api/push/test")).json().gesendet).toBe(0);
  });
  it("Code aus der Authenticator-App als Bestätigung", async () => {
    const ek = await T.als("einkauf@demo.voss.ai");
    const e = (await ek.post("/api/auth/2fa/einrichten")).json();
    const s = aktuellerSchritt();
    await ek.post("/api/auth/2fa/aktivieren", { code: code(e.geheimnis, s - 1) });
    const x = (await ek.get("/api/freigaben")).json().offen.find((o: any) => o.darf && o.stufe === 0);
    const ohne = await ek.post(pfad(T.demo.projektId, x.bkp), { art: "freigabe" });
    expect(ohne.statusCode).toBe(428);
    expect(ohne.json().bestaetigung).toEqual({ verfahren: ["code"], passkey: null });
    expect((await ek.post(pfad(T.demo.projektId, x.bkp), { art: "freigabe", bestaetigung: { code: "123456" } })).statusCode).toBe(400);
    const ok = await ek.post(pfad(T.demo.projektId, x.bkp), { art: "freigabe", bestaetigung: { code: code(e.geheimnis, s) } });
    expect(ok.statusCode).toBe(201);
    expect(ok.json().bestaetigt).toBe("code");
    // Ohne Recht gibt es keine Bestätigungsabfrage, sondern direkt 403
    const c = (await ek.get("/api/freigaben")).json().offen.find((o: any) => o.stufe === 2);
    expect((await ek.post(pfad(T.demo.projektId, c.bkp), { art: "freigabe" })).statusCode).toBe(403);
  });


  it("VAPID-Schlüssel: einmal erzeugt, danach für alle Instanzen derselbe; Umgebungsvariable hat Vorrang", async () => {
    const a = await erstellePush(T.db, {}).schluessel();
    expect(a).toMatch(/^B[\w-]{80,}$/);
    expect(await erstellePush(T.db, {}).schluessel()).toBe(a);
    expect(await erstellePush(T.db, { VAPID_PUBLIC_KEY: "Beigen", VAPID_PRIVATE_KEY: "geheim" }).schluessel()).toBe("Beigen");
  });
});
