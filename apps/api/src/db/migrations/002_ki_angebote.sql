-- Etappe 3: eingelesene Angebote, KI-Läufe (Protokoll mit Kosten)

CREATE TABLE ki_lauf (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id    uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  paket_id      uuid REFERENCES paket(id) ON DELETE CASCADE,
  art           text NOT NULL CHECK (art IN ('angebot_lesen', 'analyse')),
  modell        text NOT NULL,
  simuliert     boolean NOT NULL,
  status        text NOT NULL CHECK (status IN ('ok', 'fehler', 'abgelehnt')),
  tokens_ein    integer NOT NULL DEFAULT 0,
  tokens_aus    integer NOT NULL DEFAULT 0,
  kosten_usd    numeric(10,4) NOT NULL DEFAULT 0,
  dauer_ms      integer NOT NULL DEFAULT 0,
  ergebnis      jsonb,
  fehler        text,
  benutzer_id   uuid REFERENCES benutzer(id),
  erstellt_am   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ki_lauf_paket ON ki_lauf (paket_id, art, erstellt_am DESC);
CREATE INDEX ki_lauf_mandant ON ki_lauf (mandant_id, erstellt_am DESC);

CREATE TABLE angebot (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id   uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  paket_id     uuid NOT NULL REFERENCES paket(id) ON DELETE CASCADE,
  bieter_name  text NOT NULL,
  dateiname    text NOT NULL DEFAULT '',
  daten        jsonb NOT NULL,
  ki_lauf_id   uuid REFERENCES ki_lauf(id),
  benutzer_id  uuid NOT NULL REFERENCES benutzer(id),
  erstellt_am  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX angebot_paket ON angebot (paket_id, erstellt_am);

-- Monatliches KI-Budget je Mandant (USD), NULL = unbegrenzt
ALTER TABLE mandant ADD COLUMN ki_budget_usd numeric(10,2);
