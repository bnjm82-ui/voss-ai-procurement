#!/usr/bin/env bash
# Sicherung der PostgreSQL-Datenbank. Aufruf z. B. täglich per cron:
#   15 2 * * *  DATABASE_URL=postgres://… BACKUP_DIR=/var/backups/voss /opt/voss/scripts/backup.sh
# Optional verschlüsselt mit age (https://age-encryption.org): BACKUP_AGE_RECIPIENT=age1…
# Aufbewahrung: BACKUP_TAGE (Standard 30). Ausserhalb des Servers spiegeln (zweiter Standort in der Schweiz).
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL setzen}"
DIR="${BACKUP_DIR:-./backups}"; TAGE="${BACKUP_TAGE:-30}"
mkdir -p "$DIR"; chmod 700 "$DIR"
DATEI="$DIR/voss-$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" --file="$DATEI.tmp"
pg_restore --list "$DATEI.tmp" >/dev/null   # Sicherung lesbar?
if [[ -n "${BACKUP_AGE_RECIPIENT:-}" ]]; then
  age --recipient "$BACKUP_AGE_RECIPIENT" --output "$DATEI.age" "$DATEI.tmp" && rm "$DATEI.tmp"; DATEI="$DATEI.age"
else
  mv "$DATEI.tmp" "$DATEI"
fi
chmod 600 "$DATEI"
sha256sum "$DATEI" > "$DATEI.sha256"
find "$DIR" -name 'voss-*' -mtime +"$TAGE" -delete
echo "Sicherung: $DATEI ($(du -h "$DATEI" | cut -f1))"
