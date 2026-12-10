/** Zeitbasierte Einmalcodes (TOTP, RFC 6238) für Authenticator-Apps, ohne Fremdbibliothek. */
import { createHmac, randomBytes } from "node:crypto";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const SCHRITT = 30;

export function base32(buf: Buffer): string {
  let bits = 0, wert = 0, out = "";
  for (const b of buf) { wert = (wert << 8) | b; bits += 8; while (bits >= 5) { out += B32[(wert >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(wert << (5 - bits)) & 31];
  return out;
}
export function base32Dekodieren(s: string): Buffer {
  const clean = s.replace(/=+$/, "").replace(/\s/g, "").toUpperCase();
  let bits = 0, wert = 0; const out: number[] = [];
  for (const c of clean) { const i = B32.indexOf(c); if (i < 0) throw new Error("Ungültiges Base32"); wert = (wert << 5) | i; bits += 5; if (bits >= 8) { out.push((wert >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}

export const neuesGeheimnis = () => base32(randomBytes(20));

export function code(geheimnis: string, schritt: number): string {
  const z = Buffer.alloc(8); z.writeBigUInt64BE(BigInt(schritt));
  const h = createHmac("sha1", base32Dekodieren(geheimnis)).update(z).digest();
  const o = h[h.length - 1]! & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

export const aktuellerSchritt = (jetzt = Date.now()) => Math.floor(jetzt / 1000 / SCHRITT);

/** Prüft einen Code mit ±1 Zeitfenster. Liefert den Zeitschritt oder null. Bereits benutzte Schritte gelten nicht (Wiederholungsschutz). */
export function pruefeCode(geheimnis: string, eingabe: string, letzterSchritt: number, jetzt = Date.now()): number | null {
  const c = eingabe.replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return null;
  const s0 = aktuellerSchritt(jetzt);
  for (const s of [s0, s0 - 1, s0 + 1]) if (s > letzterSchritt && code(geheimnis, s) === c) return s;
  return null;
}

export const otpauthUri = (geheimnis: string, konto: string, herausgeber = "Voss AI Procurement") =>
  `otpauth://totp/${encodeURIComponent(herausgeber)}:${encodeURIComponent(konto)}?secret=${geheimnis}&issuer=${encodeURIComponent(herausgeber)}&algorithm=SHA1&digits=6&period=${SCHRITT}`;
