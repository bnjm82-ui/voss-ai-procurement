-- Planfreigaben und Planänderungen (wer hat welchen Planstand freigegeben, Kostenfolge)
-- und gespeicherte Kostenschätzungen nach eBKP-H (SN 506 511) aus dem BIM-Modell

CREATE TABLE plan (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id  uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  projekt_id  uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
  nr          text NOT NULL,
  titel       text NOT NULL,
  disziplin   text NOT NULL CHECK (disziplin IN ('architektur', 'tragwerk', 'hlks', 'elektro', 'fassade', 'umgebung')),
  geschoss    text NOT NULL DEFAULT '',
  massstab    text NOT NULL DEFAULT '',
  erstellt_am timestamptz NOT NULL DEFAULT now(),
  UNIQUE (projekt_id, nr)
);
CREATE INDEX plan_projekt ON plan (mandant_id, projekt_id);

CREATE TABLE plan_revision (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id   uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  plan_id      uuid NOT NULL REFERENCES plan(id) ON DELETE CASCADE,
  idx          text NOT NULL,
  datum        date NOT NULL,
  verfasser    text NOT NULL DEFAULT '',
  beschreibung text NOT NULL DEFAULT '',
  -- { grund, kosten: [{ bkp, ebkp?, betrag, text? }], termin_tage } oder NULL (reine Planausgabe)
  aenderung    jsonb,
  benutzer_id  uuid REFERENCES benutzer(id) ON DELETE SET NULL,
  erfasst_von  text NOT NULL DEFAULT '',
  erstellt_am  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (plan_id, idx)
);

-- Freigaben sind unveränderlich: eine Korrektur ist eine neue Revision
CREATE TABLE plan_freigabe (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id  uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  revision_id uuid NOT NULL REFERENCES plan_revision(id) ON DELETE CASCADE,
  rolle       text NOT NULL CHECK (rolle IN ('planung', 'bauherr')),
  entscheid   text NOT NULL CHECK (entscheid IN ('freigegeben', 'zurueckgewiesen')),
  benutzer_id uuid REFERENCES benutzer(id) ON DELETE SET NULL,
  name        text NOT NULL,
  funktion    text NOT NULL DEFAULT '',
  stufe       smallint,
  kommentar   text NOT NULL DEFAULT '',
  erstellt_am timestamptz NOT NULL DEFAULT now(),
  UNIQUE (revision_id, rolle)
);

-- Gespeicherte Stände einer Kostenschätzung nach eBKP-H
CREATE TABLE kostenschaetzung (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id  uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  projekt_id  uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
  bezeichnung text NOT NULL,
  modell      text NOT NULL DEFAULT '',
  phase       text NOT NULL CHECK (phase IN ('grob', 'schaetzung', 'voranschlag')),
  total       numeric(14,2) NOT NULL,
  -- Parameter (Kennwerte, Zuschläge, GF) und Ergebnis (Positionen, Gruppen)
  daten       jsonb NOT NULL,
  benutzer_id uuid REFERENCES benutzer(id) ON DELETE SET NULL,
  erstellt_am timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX kostenschaetzung_projekt ON kostenschaetzung (mandant_id, projekt_id, erstellt_am DESC);
