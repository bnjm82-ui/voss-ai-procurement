-- Reporting für Banken und Investoren: Baukredit mit Tranchen, Prognose-Regeln, Monatsberichte, Datenraum
CREATE TABLE finanzierung (
  projekt_id   uuid PRIMARY KEY REFERENCES projekt(id) ON DELETE CASCADE,
  mandant_id   uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  kredit       jsonb,
  regeln       jsonb NOT NULL DEFAULT '{}',
  geaendert_am timestamptz NOT NULL DEFAULT now()
);

-- Ausgestellte Monatsberichte: Kennzahlen eingefroren (Vormonatsvergleich, Verlauf)
CREATE TABLE investorenbericht (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id  uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  projekt_id  uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
  monat       text NOT NULL CHECK (monat ~ '^\d{4}-\d{2}$'),
  kennzahlen  jsonb NOT NULL,
  kommentar   text NOT NULL DEFAULT '',
  erstellt_von uuid REFERENCES benutzer(id) ON DELETE SET NULL,
  erstellt_am timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX investorenbericht_projekt ON investorenbericht (projekt_id, monat DESC, erstellt_am DESC);

-- Datenraum für Due Diligence: Dokumente mit Prüfsumme und Versionen, jeder Zugriff protokolliert
CREATE TABLE datenraum_dokument (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id    uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  projekt_id    uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
  ordner        text NOT NULL,
  name          text NOT NULL,
  typ           text NOT NULL DEFAULT 'application/octet-stream',
  groesse       integer NOT NULL,
  sha256        text NOT NULL,
  version       integer NOT NULL DEFAULT 1,
  vertraulich   boolean NOT NULL DEFAULT false,
  inhalt        bytea NOT NULL,
  hochgeladen_von uuid REFERENCES benutzer(id) ON DELETE SET NULL,
  hochgeladen_am timestamptz NOT NULL DEFAULT now(),
  geloescht_am  timestamptz
);
CREATE INDEX datenraum_dokument_projekt ON datenraum_dokument (projekt_id, ordner, name, version DESC);

CREATE TABLE datenraum_zugriff (
  id          bigserial PRIMARY KEY,
  mandant_id  uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  projekt_id  uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
  dokument_id uuid REFERENCES datenraum_dokument(id) ON DELETE SET NULL,
  benutzer_id uuid REFERENCES benutzer(id) ON DELETE SET NULL,
  aktion      text NOT NULL CHECK (aktion IN ('hochgeladen', 'heruntergeladen', 'geloescht')),
  zeit        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX datenraum_zugriff_projekt ON datenraum_zugriff (projekt_id, zeit DESC);
