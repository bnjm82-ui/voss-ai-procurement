#!/usr/bin/env bash
# Wiederherstellung einer Sicherung in eine LEERE Datenbank (z. B. für den Wiederherstellungstest):
#   DATABASE_URL=postgres://…/voss_test scripts/restore.sh backups/voss-….dump[.age]
# Verschlüsselte Sicherungen: BACKUP_AGE_IDENTITY=/pfad/zum/schluessel.txt
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL setzen}"
DATEI="${1:?Sicherungsdatei angeben}"
[[ -f "$DATEI.sha256" ]] && sha256sum --check "$DATEI.sha256"
if [[ "$DATEI" == *.age ]]; then
  : "${BACKUP_AGE_IDENTITY:?BACKUP_AGE_IDENTITY setzen}"
  age --decrypt --identity "$BACKUP_AGE_IDENTITY" "$DATEI" | pg_restore --no-owner --exit-on-error --dbname="$DATABASE_URL"
else
  pg_restore --no-owner --exit-on-error --dbname="$DATABASE_URL" "$DATEI"
fi
echo "Wiederhergestellt. Prüfprotokoll-Kette in der Verwaltung kontrollieren (✓ Kette intakt)."
