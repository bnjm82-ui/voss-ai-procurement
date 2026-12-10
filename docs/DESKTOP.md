# Desktop-App

Die Desktop-App (Tauri 2) ist eine schlanke Hülle um dieselbe Web-Oberfläche. Installer: ca. 2 MB unter Linux, unter Windows und macOS ähnlich, weil Tauri die Browser-Engine des Betriebssystems nutzt.

## Funktionsweise
- **Erster Start**: Startseite „Verbinden“. Man gibt die Adresse des Voss-Servers des Unternehmens ein (nur HTTPS, z. B. `voss.firma.ch`) oder startet die **Offline-Demo** mit dem fiktiven Referenzszenario.
- **Mit Server** lädt das Fenster die gehostete App direkt. Anmeldung (inkl. Zwei-Faktor), Rollen, Daten und Prüfprotokoll bleiben vollständig auf dem Server; auf dem Rechner liegt nur das Sitzungs-Cookie.
- Die Wahl bleibt gespeichert. **Menü Voss → Server wechseln** führt zurück zur Startseite.
- **Exporte** (CSV, Datenexport) landen im Ordner Downloads. **Drucken** (Vergabeantrag) über Menü Voss → Drucken oder Ctrl/Cmd+P.
- Sicherheit: Die geladene Server-Seite erhält keine Rechte auf dem Rechner (keine Tauri-Capabilities für entfernte Adressen). Die mitgelieferte Oberfläche läuft mit strenger Content-Security-Policy.

## Bauen
```bash
npm ci
npm run build -w @voss/desktop          # Installer für das aktuelle System
npm run icons -w @voss/desktop          # Symbole neu aus apps/web/public/icons/icon.svg
```
Voraussetzungen: Rust (stable). Linux zusätzlich `libwebkit2gtk-4.1-dev librsvg2-dev libappindicator3-dev`.

Die CI (`.github/workflows/desktop.yml`) baut bei Änderungen auf main, auf Knopfdruck (Actions → Desktop-App → Run workflow) und bei Versions-Tags `v*`. In Pull Requests baut sie nur Windows und Linux, weil GitHub Mac-Rechner oft erst nach langer Wartezeit oder gar nicht zuteilt. Bricht der Mac-Job deshalb ab, startet `desktop-nochmal.yml` ihn automatisch bis zu zweimal neu (nur bei fehlendem Rechner, nie bei echten Build-Fehlern).
- Windows: `.msi` und `-setup.exe`
- macOS: `.dmg` (Universal: Apple Silicon und Intel)
- Linux: `.deb`, `.rpm`, `.AppImage`

Die Installer liegen als Artefakte am jeweiligen Lauf.

## Signieren (vor der Verteilung an Kunden)
Ohne Signatur warnen Windows (SmartScreen) und macOS (Gatekeeper) beim Öffnen. Dafür braucht Voss:
- **macOS**: Apple Developer Program (Firma), Zertifikat „Developer ID Application“ und Notarisierung. In der CI als Geheimnisse `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID` hinterlegen; Tauri signiert und notarisiert dann automatisch.
- **Windows**: Code-Signing-Zertifikat (OV/EV, heute meist über einen Cloud-Signierdienst). Einbindung über `bundle.windows.signCommand` in `tauri.conf.json`.
- Optional **automatische Updates** über das Tauri-Updater-Plugin (eigener Signaturschlüssel, Update-Server oder GitHub-Releases). Für Server-Kunden ist das selten nötig, weil die Oberfläche ohnehin vom Server kommt.
