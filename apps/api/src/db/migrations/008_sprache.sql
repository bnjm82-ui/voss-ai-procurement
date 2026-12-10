-- Sprache je Person (de, fr, it, en): E-Mail-Benachrichtigungen erscheinen in der Sprache, die die Person in der App gewählt hat
ALTER TABLE benutzer ADD COLUMN sprache text NOT NULL DEFAULT 'de' CHECK (sprache IN ('de', 'fr', 'it', 'en'));
