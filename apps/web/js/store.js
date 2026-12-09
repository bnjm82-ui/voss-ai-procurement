/* Voss AI Cockpit: lokaler Datenspeicher (importierte Bieterlisten, LV, BKP) im Browser (localStorage).
   In der Desktop-Version (Tauri) wird derselbe Speicher als Datei im Benutzerordner abgelegt. */
(function () {
  const K = "voss.cockpit.v2";
  let S = {};
  try { S = JSON.parse(localStorage.getItem(K) || "{}"); } catch (e) { S = {}; }
  const save = () => { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) {} };
  // CSV mit ; oder , getrennt, erste Zeile = Spaltennamen
  function csv(text) {
    const lines = text.replace(/\r/g, "").split("\n").filter(l => l.trim());
    if (!lines.length) return [];
    const sep = (lines[0].match(/;/g) || []).length >= (lines[0].match(/,/g) || []).length ? ";" : ",";
    const split = l => { const out = []; let cur = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur.trim()); cur = ""; } else cur += ch; } out.push(cur.trim()); return out; };
    const head = split(lines[0]).map(h => h.toLowerCase());
    return lines.slice(1).map(l => { const v = split(l), o = {}; head.forEach((h, i) => o[h] = v[i] || ""); return o; });
  }
  const pick = (o, ...keys) => { for (const k of keys) for (const h in o) if (h.includes(k) && o[h]) return o[h]; return ""; };
  function importBieter(rows) {
    const B = rows.map((r, i) => ({
      id: "I" + String(i + 1).padStart(3, "0"), name: pick(r, "firma", "name", "bieter", "unternehmen") || "Bieter " + (i + 1),
      ort: pick(r, "ort", "stadt", "city"), kt: pick(r, "kanton", "region"), land: pick(r, "land", "country") || "CH",
      bkp: (pick(r, "bkp", "gewerk", "arbeitsgattung") || "").split(/[ ,/|]+/).filter(Boolean),
      praeq: !/nein|no|0/i.test(pick(r, "präq", "praeq", "qualif")), rating: parseFloat(pick(r, "bewert", "rating").replace(",", ".")) || 4,
      iso: /ja|yes|1|iso/i.test(pick(r, "iso", "zert")), nachh: pick(r, "nachh", "esg") || "B", reakt: 2, auftr: parseInt(pick(r, "auftr", "projekte")) || 0, neu: /ja|yes|1/i.test(pick(r, "neu"))
    })).filter(b => b.name);
    S.bieter = B; save(); return B.length;
  }
  function importLV(rows) {
    const L = {};
    rows.forEach(r => { const k = (pick(r, "bkp") || "").split(".")[0]; if (!k) return; (L[k] = L[k] || []).push([pick(r, "text", "beschrieb", "bezeichnung", "position") || "Position", parseFloat((pick(r, "menge", "qty") || "1").replace(/'/g, "").replace(",", ".")) || 1, pick(r, "einheit", "unit") || "psch", parseFloat((pick(r, "gewicht", "anteil", "betrag", "preis") || "1").replace(/'/g, "").replace(",", ".")) || 1]); });
    S.lv = L; save(); return Object.keys(L).length;
  }
  window.VSTORE = {
    csv, importBieter, importLV,
    bieter: () => S.bieter || null, lv: k => (S.lv && S.lv[k]) || null,
    info: () => ({ bieter: S.bieter ? S.bieter.length : 0, lv: S.lv ? Object.keys(S.lv).length : 0 }),
    reset: () => { S = {}; save(); },
    get: (k, d) => (k in S ? S[k] : d), set: (k, v) => { S[k] = v; save(); }
  };
})();
