-- Etappe 5: Zwei-Faktor-Anmeldung (TOTP), Passwortwechsel nach Zurücksetzen
ALTER TABLE benutzer ADD COLUMN totp_secret text;
ALTER TABLE benutzer ADD COLUMN totp_aktiv boolean NOT NULL DEFAULT false;
ALTER TABLE benutzer ADD COLUMN totp_letzter_schritt bigint NOT NULL DEFAULT 0;
ALTER TABLE benutzer ADD COLUMN passwort_wechsel boolean NOT NULL DEFAULT false;
ALTER TABLE mandant ADD COLUMN zwei_faktor_pflicht boolean NOT NULL DEFAULT false;
