-- Kundenalltag: Firmendaten und Einrichtungsstand des Mandanten, Support-Anfragen (Ticket-Eingang)
ALTER TABLE mandant ADD COLUMN IF NOT EXISTS stammdaten jsonb NOT NULL DEFAULT '{}';
ALTER TABLE mandant ADD COLUMN IF NOT EXISTS einrichtung jsonb NOT NULL DEFAULT '{}';

CREATE TABLE support_ticket (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nummer        bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  mandant_id    uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  benutzer_id   uuid REFERENCES benutzer(id) ON DELETE SET NULL,
  kategorie     text NOT NULL CHECK (kategorie IN ('frage', 'fehler', 'wunsch', 'zugang', 'daten')),
  dringlichkeit text NOT NULL CHECK (dringlichkeit IN ('niedrig', 'normal', 'hoch', 'kritisch')),
  betreff       text NOT NULL,
  text          text NOT NULL,
  kontext       jsonb NOT NULL DEFAULT '{}',
  status        text NOT NULL DEFAULT 'offen' CHECK (status IN ('offen', 'in_bearbeitung', 'beantwortet', 'erledigt')),
  antwort       text NOT NULL DEFAULT '',
  erstellt_am   timestamptz NOT NULL DEFAULT now(),
  geaendert_am  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_ticket_mandant ON support_ticket (mandant_id, erstellt_am DESC);
CREATE INDEX support_ticket_status ON support_ticket (status, erstellt_am);
