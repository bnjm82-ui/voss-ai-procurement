import { baueApp, type Konfig } from "../src/app.js";
import { connect, migrate } from "../src/db/index.js";
import { seedDemo } from "../src/seed.js";
import { SimulierteKi, type KiDienst } from "../src/ki/dienst.js";

export const PW = "demo-passwort-123";

export async function testApp(ki: KiDienst = new SimulierteKi(), extra: Partial<Konfig> = {}) {
  const db = await connect("memory://");
  await migrate(db);
  const demo = await seedDemo(db, PW);
  const app = await baueApp({ db, sicheresCookie: false, loginLimit: 1000, ki, ...extra });
  const anmelden = async (email: string, passwort = PW) => {
    const r = await app.inject({ method: "POST", url: "/api/auth/login", headers: { "x-voss": "1" }, payload: { email, passwort } });
    const c = r.cookies.find(c => c.name === "voss_sid");
    return { status: r.statusCode, cookie: c ? `voss_sid=${c.value}` : "" };
  };
  const als = async (email: string, passwort = PW) => {
    const { cookie, status } = await anmelden(email, passwort);
    if (status !== 200) throw new Error(`Anmeldung ${email} fehlgeschlagen (${status})`);
    const req = (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object) =>
      app.inject({ method, url, payload, headers: { cookie, ...(method === "GET" ? {} : { "x-voss": "1" }) } });
    return { get: (u: string) => req("GET", u), post: (u: string, p?: object) => req("POST", u, p ?? {}), put: (u: string, p: object) => req("PUT", u, p), patch: (u: string, p: object) => req("PATCH", u, p), del: (u: string) => req("DELETE", u), cookie };
  };
  return { app, db, demo, anmelden, als, close: async () => { await app.close(); await db.close(); } };
}
