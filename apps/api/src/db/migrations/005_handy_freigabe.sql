-- Freigaben per Handy: Passkeys (Face ID, Fingerabdruck, Windows Hello), Bestätigungen und Push-Mitteilungen

CREATE TABLE passkey (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id    uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  benutzer_id   uuid NOT NULL REFERENCES benutzer(id) ON DELETE CASCADE,
  credential_id text NOT NULL UNIQUE,
  public_key    text NOT NULL,
  zaehler       bigint NOT NULL DEFAULT 0,
  transports    text[] NOT NULL DEFAULT '{}',
  name          text NOT NULL DEFAULT '',
  erstellt_am   timestamptz NOT NULL DEFAULT now(),
  zuletzt_am    timestamptz
);
CREATE INDEX passkey_benutzer ON passkey (benutzer_id);

-- Einmalige Herausforderungen für Passkey-Einrichtung und -Bestätigung (5 Minuten gültig, nach Gebrauch gelöscht)
CREATE TABLE webauthn_challenge (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  benutzer_id  uuid NOT NULL REFERENCES benutzer(id) ON DELETE CASCADE,
  zweck        text NOT NULL,
  challenge    text NOT NULL,
  laeuft_ab_am timestamptz NOT NULL
);
CREATE INDEX webauthn_challenge_benutzer ON webauthn_challenge (benutzer_id);

CREATE TABLE push_abo (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id  uuid NOT NULL REFERENCES mandant(id) ON DELETE CASCADE,
  benutzer_id uuid NOT NULL REFERENCES benutzer(id) ON DELETE CASCADE,
  endpoint    text NOT NULL UNIQUE,
  p256dh      text NOT NULL,
  auth        text NOT NULL,
  geraet      text NOT NULL DEFAULT '',
  erstellt_am timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_abo_benutzer ON push_abo (benutzer_id);

-- Schlüsselablage des Servers (z. B. VAPID-Schlüssel für Web Push, falls nicht per Umgebungsvariable gesetzt)
CREATE TABLE server_schluessel (
  name        text PRIMARY KEY,
  wert        text NOT NULL,
  erstellt_am timestamptz NOT NULL DEFAULT now()
);

-- Entscheide: wie bestätigt (Passkey, Code oder ohne zweiten Faktor) und von wo (Cockpit oder Handy)
ALTER TABLE entscheid ADD COLUMN bestaetigt text CHECK (bestaetigt IN ('passkey', 'code'));
ALTER TABLE entscheid ADD COLUMN quelle text NOT NULL DEFAULT 'cockpit' CHECK (quelle IN ('cockpit', 'handy'));
