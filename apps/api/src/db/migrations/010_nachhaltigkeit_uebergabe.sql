-- Nachhaltigkeit (CO₂-Bilanz, Nachweise) und Übergabe (Schlussabrechnung, Unterlagen) je Projekt,
-- Dokumente für das Übergabedossier (Inhalt Base64, höchstens einige MB je Datei)
CREATE TABLE projekt_abschluss (
  projekt_id    uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
  mandant_id    uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  bereich       text NOT NULL CHECK (bereich IN ('nachhaltigkeit', 'uebergabe')),
  daten         jsonb NOT NULL DEFAULT '{}',
  version       integer NOT NULL DEFAULT 1,
  geaendert_am  timestamptz NOT NULL DEFAULT now(),
  geaendert_von uuid REFERENCES benutzer(id) ON DELETE SET NULL,
  PRIMARY KEY (projekt_id, bereich)
);
CREATE INDEX projekt_abschluss_mandant ON projekt_abschluss (mandant_id);

CREATE TABLE uebergabe_dokument (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id   uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  projekt_id   uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
  unterlage    text NOT NULL,
  dateiname    text NOT NULL,
  mime         text NOT NULL,
  groesse      integer NOT NULL,
  sha256       text NOT NULL,
  inhalt       text NOT NULL,
  benutzer_id  uuid REFERENCES benutzer(id) ON DELETE SET NULL,
  erstellt_am  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX uebergabe_dokument_projekt ON uebergabe_dokument (projekt_id, unterlage);
