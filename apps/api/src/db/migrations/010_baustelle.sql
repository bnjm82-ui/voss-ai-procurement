-- Baustelle: Werkverträge (Termine, Konventionalstrafe, Abnahme, Bürgschaft), Bautagebuch mit Fotos, Mängel, Termine,
-- versandte Fristen-Erinnerungen (keine Doppelmeldung am selben Tag)

CREATE TABLE werkvertrag (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id         uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  projekt_id         uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
  bkp                text NOT NULL,
  bezeichnung        text NOT NULL,
  unternehmer        text NOT NULL,
  werkpreis          numeric(14,2) NOT NULL CHECK (werkpreis >= 0),
  beginn             date NOT NULL,
  ende               date NOT NULL,
  strafe_pro_tag     numeric(12,2) CHECK (strafe_pro_tag >= 0),
  strafe_max_prozent numeric(5,2) CHECK (strafe_max_prozent >= 0 AND strafe_max_prozent <= 100),
  vollendung_am      date,
  abnahme_am         date,
  abnahme_notiz      text NOT NULL DEFAULT '',
  buergschaft_betrag numeric(14,2) CHECK (buergschaft_betrag >= 0),
  buergschaft_bis    date,
  geaendert_am       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (projekt_id, bkp),
  CHECK (ende >= beginn)
);

CREATE TABLE baufoto (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id  uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  projekt_id  uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
  titel       text NOT NULL DEFAULT '',
  bkp         text,
  mime        text NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
  daten       bytea NOT NULL,
  groesse     integer NOT NULL,
  erstellt_von uuid REFERENCES benutzer(id) ON DELETE SET NULL,
  erstellt_am timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX baufoto_projekt ON baufoto (projekt_id, erstellt_am DESC);

-- Ein Eintrag je Tag und Projekt; danach nur noch Nachträge (Beweissicherung)
CREATE TABLE bautagebuch (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id     uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  projekt_id     uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
  datum          date NOT NULL,
  daten          jsonb NOT NULL,
  nachtraege     jsonb NOT NULL DEFAULT '[]',
  verfasser_id   uuid REFERENCES benutzer(id) ON DELETE SET NULL,
  verfasser_name text NOT NULL,
  erstellt_am    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (projekt_id, datum)
);

CREATE TABLE mangel (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id   uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  projekt_id   uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
  nr           integer NOT NULL,
  bkp          text NOT NULL,
  titel        text NOT NULL,
  beschreibung text NOT NULL DEFAULT '',
  ort          text NOT NULL DEFAULT '',
  quelle       text NOT NULL CHECK (quelle IN ('abnahme', 'begehung', 'garantie')),
  schwere      text NOT NULL CHECK (schwere IN ('gering', 'erheblich', 'wesentlich')),
  entdeckt_am  date NOT NULL,
  frist        date NOT NULL,
  geruegt_am   date,
  status       text NOT NULL DEFAULT 'offen' CHECK (status IN ('offen', 'behoben', 'erledigt', 'bestritten')),
  behoben_am   date,
  erledigt_am  date,
  fotos        jsonb NOT NULL DEFAULT '[]',
  verlauf      jsonb NOT NULL DEFAULT '[]',
  erstellt_am  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (projekt_id, nr)
);

CREATE TABLE bautermin (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id  uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  projekt_id  uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
  titel       text NOT NULL,
  datum       date NOT NULL,
  art         text NOT NULL CHECK (art IN ('termin', 'frist', 'abnahme', 'sitzung')),
  bkp         text,
  erledigt    boolean NOT NULL DEFAULT false,
  notiz       text NOT NULL DEFAULT ''
);
CREATE INDEX bautermin_projekt ON bautermin (projekt_id, datum);

CREATE TABLE frist_meldung (
  projekt_id  uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
  frist_id    text NOT NULL,
  tag         date NOT NULL,
  PRIMARY KEY (projekt_id, frist_id, tag)
);
