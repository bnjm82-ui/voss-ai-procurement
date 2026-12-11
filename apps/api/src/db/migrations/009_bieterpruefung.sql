-- Bieterprüfung: Bonitätsauskünfte (Eignung) und Bewertung abgeschlossener Aufträge (Bieter-Performance)
-- Zuordnung über den Firmennamen: die Bieternummern ändern sich bei jedem Import der Bieterliste, die Namen nicht

-- Unternehmens-Identifikationsnummer (CHE-123.456.789) für Handelsregister und Auskunfteien
ALTER TABLE bieter ADD COLUMN uid text;

-- Jede Auskunft wird aufbewahrt (Verlauf); massgebend ist die neueste je Bieter
CREATE TABLE bonitaet (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id   uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  bieter_name  text NOT NULL,
  quelle       text NOT NULL CHECK (quelle IN ('demo', 'creditreform', 'crif', 'moneyhouse', 'zefix', 'manuell')),
  stand        date NOT NULL,
  score        smallint NOT NULL CHECK (score BETWEEN 0 AND 100),
  ampel        text NOT NULL CHECK (ampel IN ('gruen', 'gelb', 'rot')),
  daten        jsonb NOT NULL,
  benutzer_id  uuid REFERENCES benutzer(id),
  erstellt_am  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bonitaet_bieter ON bonitaet (mandant_id, lower(bieter_name), erstellt_am DESC);

-- Bewertung nach Abnahme: Termintreue, Qualität, Kostentreue (Noten 1–5), Nachträge in %, Mängel
CREATE TABLE auftragsbewertung (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id         uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  bieter_name        text NOT NULL,
  projekt            text NOT NULL,
  bkp                text NOT NULL DEFAULT '',
  abgeschlossen      date NOT NULL,
  auftragswert_chf   numeric(14,2) NOT NULL CHECK (auftragswert_chf >= 0),
  termintreue        smallint NOT NULL CHECK (termintreue BETWEEN 1 AND 5),
  qualitaet          smallint NOT NULL CHECK (qualitaet BETWEEN 1 AND 5),
  kostentreue        smallint NOT NULL CHECK (kostentreue BETWEEN 1 AND 5),
  nachtraege_prozent numeric(6,2) NOT NULL CHECK (nachtraege_prozent >= 0),
  maengel            integer NOT NULL CHECK (maengel >= 0),
  kommentar          text NOT NULL DEFAULT '',
  benutzer_id        uuid REFERENCES benutzer(id),
  erstellt_am        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auftragsbewertung_bieter ON auftragsbewertung (mandant_id, lower(bieter_name), abgeschlossen);
