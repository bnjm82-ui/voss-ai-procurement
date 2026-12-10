-- Etappe 2: Mandanten, Benutzer, Sitzungen, Regelwerk, Projekte, Pakete, LV, Bieter, Entscheide, Audit-Trail

CREATE TABLE mandant (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  demo        boolean NOT NULL DEFAULT false,
  erstellt_am timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE benutzer (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id    uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  email         text NOT NULL,
  name          text NOT NULL,
  rolle         text NOT NULL CHECK (rolle IN ('admin', 'geschaeftsleitung', 'einkaufsleitung', 'einkauf', 'lesen')),
  passwort_hash text NOT NULL,
  aktiv         boolean NOT NULL DEFAULT true,
  erstellt_am   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX benutzer_email ON benutzer (lower(email));

CREATE TABLE sitzung (
  token_hash   text PRIMARY KEY,
  benutzer_id  uuid NOT NULL REFERENCES benutzer(id) ON DELETE CASCADE,
  laeuft_ab_am timestamptz NOT NULL,
  erstellt_am  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sitzung_benutzer ON sitzung (benutzer_id);

CREATE TABLE regelwerk (
  mandant_id      uuid PRIMARY KEY REFERENCES mandant(id) ON DELETE CASCADE,
  schwelle_a      numeric(14,2) NOT NULL,
  schwelle_b      numeric(14,2) NOT NULL,
  regeln          jsonb NOT NULL,
  geaendert_am    timestamptz NOT NULL DEFAULT now(),
  CHECK (schwelle_a >= 0 AND schwelle_b >= schwelle_a)
);

CREATE TABLE projekt (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id  uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  name        text NOT NULL,
  kurz        text NOT NULL,
  ort         text NOT NULL DEFAULT '',
  daten       jsonb NOT NULL DEFAULT '{}',
  erstellt_am timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX projekt_mandant ON projekt (mandant_id);

CREATE TABLE paket (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id      uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  projekt_id      uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
  bkp             text NOT NULL,
  bezeichnung     text NOT NULL,
  menge           text NOT NULL DEFAULT '',
  art             text NOT NULL CHECK (art IN ('L', 'W', 'LW')),
  budget          numeric(14,2) NOT NULL,
  angebot         numeric(14,2) NOT NULL,
  kraljic         text NOT NULL CHECK (kraljic IN ('Routine', 'Hebel', 'Engpass', 'Strategisch')),
  neuer_lieferant boolean NOT NULL DEFAULT false,
  lieferzeit_wo   integer NOT NULL,
  montage_kw      integer NOT NULL,
  quelle          text NOT NULL DEFAULT '',
  sparpotenzial   text NOT NULL DEFAULT '',
  UNIQUE (projekt_id, bkp)
);

CREATE TABLE lv_position (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  projekt_id uuid NOT NULL REFERENCES projekt(id) ON DELETE CASCADE,
  bkp        text NOT NULL,
  pos        integer NOT NULL,
  text       text NOT NULL,
  menge      numeric(14,3) NOT NULL,
  einheit    text NOT NULL,
  gewicht    numeric(14,4) NOT NULL,
  UNIQUE (projekt_id, bkp, pos)
);

CREATE TABLE bieter (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  nr         text NOT NULL,
  name       text NOT NULL,
  ort        text NOT NULL DEFAULT '',
  kanton     text NOT NULL DEFAULT '',
  land       text NOT NULL DEFAULT 'CH',
  bkp        text[] NOT NULL DEFAULT '{}',
  praeq      boolean NOT NULL DEFAULT true,
  bewertung  numeric(3,2) NOT NULL CHECK (bewertung BETWEEN 1 AND 5),
  iso        boolean NOT NULL DEFAULT false,
  nachh      text NOT NULL CHECK (nachh IN ('A', 'B', 'C')),
  reakt      integer NOT NULL DEFAULT 2,
  auftraege  integer NOT NULL DEFAULT 0,
  neu        boolean NOT NULL DEFAULT false,
  UNIQUE (mandant_id, nr)
);

CREATE TABLE entscheid (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id    uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  paket_id      uuid NOT NULL REFERENCES paket(id) ON DELETE CASCADE,
  art           text NOT NULL CHECK (art IN ('freigabe', 'verhandeln', 'ablehnen')),
  stufe         smallint NOT NULL CHECK (stufe BETWEEN 0 AND 2),
  regeln        text[] NOT NULL DEFAULT '{}',
  begruendung   text NOT NULL DEFAULT '',
  bieter_name   text,
  betrag        numeric(14,2),
  benutzer_id   uuid NOT NULL REFERENCES benutzer(id),
  erstellt_am   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX entscheid_paket ON entscheid (paket_id, erstellt_am);
-- Höchstens eine Freigabe je Paket
CREATE UNIQUE INDEX entscheid_eine_freigabe ON entscheid (paket_id) WHERE art = 'freigabe';

-- Prüfprotokoll: nur anhängen, jede Zeile mit Hash der vorherigen verkettet (manipulationssicher)
CREATE TABLE audit_log (
  id          bigserial PRIMARY KEY,
  mandant_id  uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  zeit        timestamptz NOT NULL DEFAULT now(),
  benutzer_id uuid,
  aktion      text NOT NULL,
  objekt      text NOT NULL DEFAULT '',
  details     jsonb NOT NULL DEFAULT '{}',
  prev_hash   text NOT NULL,
  hash        text NOT NULL
);
CREATE INDEX audit_mandant ON audit_log (mandant_id, id);

CREATE FUNCTION audit_nur_anhaengen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log ist unveränderlich';
END $$;
CREATE TRIGGER audit_keine_aenderung BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_nur_anhaengen();
