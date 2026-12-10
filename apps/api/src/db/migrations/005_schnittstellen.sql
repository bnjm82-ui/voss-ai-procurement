-- Schnittstellen: ERP-Export (Abacus, SAP), E-Mail-Benachrichtigungen, Ausschreibungen von simap.ch

-- Einstellungen je Mandant (ERP-Felder wie Buchungskreis, Werk, MWST-Satz)
ALTER TABLE mandant ADD COLUMN schnittstellen jsonb NOT NULL DEFAULT '{}';

-- Jede Person kann E-Mail-Benachrichtigungen für sich abschalten
ALTER TABLE benutzer ADD COLUMN mail_benachrichtigung boolean NOT NULL DEFAULT true;

-- Postausgang: jede Benachrichtigung wird festgehalten, auch wenn kein Mailserver eingerichtet ist (Demo)
CREATE TABLE mail_ausgang (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id  uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  an          text NOT NULL,
  betreff     text NOT NULL,
  text        text NOT NULL,
  anlass      text NOT NULL,
  status      text NOT NULL CHECK (status IN ('wartet', 'versendet', 'demo', 'fehler')),
  fehler      text,
  erstellt_am timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mail_ausgang_mandant ON mail_ausgang (mandant_id, erstellt_am DESC);

-- Öffentliche Ausschreibungen (simap.ch), vom Einkauf auf die Merkliste gesetzt
CREATE TABLE ausschreibung (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id   uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  quelle       text NOT NULL CHECK (quelle IN ('simap', 'simap-demo')),
  extern_id    text NOT NULL,
  titel        text NOT NULL,
  auftraggeber text NOT NULL DEFAULT '',
  ort          text NOT NULL DEFAULT '',
  kanton       text NOT NULL DEFAULT '',
  art          text NOT NULL DEFAULT '',
  verfahren    text NOT NULL DEFAULT '',
  publiziert   date,
  frist        date,
  url          text NOT NULL DEFAULT '',
  bkp          text[] NOT NULL DEFAULT '{}',
  cpv          text[] NOT NULL DEFAULT '{}',
  projekt_id   uuid REFERENCES projekt(id) ON DELETE SET NULL,
  benutzer_id  uuid REFERENCES benutzer(id),
  erstellt_am  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (mandant_id, quelle, extern_id)
);
