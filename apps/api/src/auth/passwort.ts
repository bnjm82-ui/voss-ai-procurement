/** Passwort-Hashing mit scrypt (Node-Bordmittel, keine nativen Abhängigkeiten). */
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const N = 16384, R = 8, P = 1, LEN = 64;
const scryptAsync = (pw: string, salt: Buffer) =>
  new Promise<Buffer>((res, rej) => scrypt(pw.normalize("NFKC"), salt, LEN, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? rej(e) : res(k))));

export async function hashPasswort(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(pw, salt);
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function pruefePasswort(pw: string, gespeichert: string): Promise<boolean> {
  const [algo, , , , s, k] = gespeichert.split("$");
  if (algo !== "scrypt" || !s || !k) return false;
  const key = await scryptAsync(pw, Buffer.from(s, "base64"));
  const soll = Buffer.from(k, "base64");
  return soll.length === key.length && timingSafeEqual(soll, key);
}

/** Mindestanforderung: 10 Zeichen. Länge schützt besser als Zeichenklassen-Regeln. */
export const passwortGenuegt = (pw: string) => pw.length >= 10 && pw.length <= 200;
