/** Übersetzung eines Hilfe-Artikels; fehlt ein Artikel, erscheint er auf Deutsch. */
export type ArtikelText = Record<string, { titel: string; kurz: string; stichworte: string; html: string }>;
