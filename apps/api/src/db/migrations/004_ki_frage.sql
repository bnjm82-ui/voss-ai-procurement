-- „Frag das Projekt“: Fragen an die KI werden wie die übrigen Läufe protokolliert (ohne Paketbezug)
ALTER TABLE ki_lauf DROP CONSTRAINT IF EXISTS ki_lauf_art_check;
ALTER TABLE ki_lauf ADD CONSTRAINT ki_lauf_art_check CHECK (art IN ('angebot_lesen', 'analyse', 'frage'));
