import { sprache, trText } from "./i18n";

/** Zugriff auf die Server-API. Schreibende Anfragen tragen den Header x-voss (CSRF-Schutz). */
export class ApiFehler extends Error {
  constructor(public status: number, message: string, public daten: Record<string, unknown> | null = null) { super(message); }
}

export async function api<T = unknown>(method: string, url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, {
    method,
    credentials: "same-origin",
    headers: { "accept-language": sprache(), ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(method !== "GET" ? { "x-voss": "1" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await r.text();
  const data = text ? JSON.parse(text) : null;
  if (!r.ok) throw new ApiFehler(r.status, trText(data?.fehler ?? `Fehler ${r.status}`), data);
  return data as T;
}

export interface Ich {
  id: string; email: string; name: string; rolle: string; rolleText: string;
  mandant: { id: string; name: string; demo: boolean };
  passwortWechsel: boolean; zweiFaktor: boolean; zweiFaktorPflicht: boolean;
  rechte: { importieren: boolean; projekte: boolean; regelwerk: boolean; audit: boolean; benutzer: boolean };
}
