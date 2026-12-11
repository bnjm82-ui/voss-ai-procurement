/**
 * Minimale ZIP-Erzeugung (Verfahren „stored“, ohne Kompression) für das Übergabedossier.
 * Läuft im Browser und auf dem Server, ohne weitere Abhängigkeiten. Dateinamen in UTF-8.
 */
export interface ZipDatei { name: string; daten: Uint8Array | string; datum?: Date; }

const TABELLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(d: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = TABELLE[(c ^ d[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const dosZeit = (d: Date) => ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff;
const dosDatum = (d: Date) => (((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;

export function zip(dateien: ZipDatei[]): Uint8Array {
  const enc = new TextEncoder();
  const teile: Uint8Array[] = [], zentral: Uint8Array[] = [];
  let pos = 0;
  for (const f of dateien) {
    const name = enc.encode(f.name.replace(/\\/g, "/")), daten = typeof f.daten === "string" ? enc.encode(f.daten) : f.daten;
    const crc = crc32(daten), d = f.datum ?? new Date(), zeit = dosZeit(d), datum = dosDatum(d);
    const lokal = new Uint8Array(30 + name.length), v = new DataView(lokal.buffer);
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, 0, true);
    v.setUint16(10, zeit, true); v.setUint16(12, datum, true); v.setUint32(14, crc, true);
    v.setUint32(18, daten.length, true); v.setUint32(22, daten.length, true); v.setUint16(26, name.length, true); v.setUint16(28, 0, true);
    lokal.set(name, 30);
    const z = new Uint8Array(46 + name.length), w = new DataView(z.buffer);
    w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true); w.setUint16(6, 20, true); w.setUint16(8, 0x0800, true); w.setUint16(10, 0, true);
    w.setUint16(12, zeit, true); w.setUint16(14, datum, true); w.setUint32(16, crc, true);
    w.setUint32(20, daten.length, true); w.setUint32(24, daten.length, true); w.setUint16(28, name.length, true);
    w.setUint32(42, pos, true);
    z.set(name, 46);
    teile.push(lokal, daten); zentral.push(z);
    pos += lokal.length + daten.length;
  }
  const groesse = zentral.reduce((a, z) => a + z.length, 0);
  const ende = new Uint8Array(22), e = new DataView(ende.buffer);
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, dateien.length, true); e.setUint16(10, dateien.length, true);
  e.setUint32(12, groesse, true); e.setUint32(16, pos, true);
  const alle = [...teile, ...zentral, ende], out = new Uint8Array(alle.reduce((a, x) => a + x.length, 0));
  let o = 0;
  for (const x of alle) { out.set(x, o); o += x.length; }
  return out;
}
