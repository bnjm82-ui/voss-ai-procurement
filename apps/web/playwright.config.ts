import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

// In Umgebungen mit vorinstalliertem Chromium (z. B. Cloud-Container) diesen verwenden
const vorinstalliert = "/opt/pw-browsers/chromium";
const executablePath = process.env.PW_CHROMIUM_PATH ?? (!process.env.CI && existsSync(vorinstalliert) ? vorinstalliert : undefined);
export const DEMO_PASSWORT = "e2e-demo-passwort";

export default defineConfig({
  testDir: "test/e2e",
  timeout: 30_000,
  // Deutsch fest, damit die Browsersprache die Tests nicht umstellt
  use: { trace: "off", locale: "de-CH", launchOptions: executablePath ? { executablePath } : {} },
  projects: [
    // Statische Vorführung ohne Server (wie Cockpit 2.0)
    { name: "offline", testMatch: /offline\.spec\.ts/, use: { baseURL: "http://localhost:4173" } },
    // Produktbetrieb: Server mit eingebetteter Datenbank und Demo-Mandant
    { name: "server", testMatch: /server\.spec\.ts/, use: { baseURL: "http://localhost:3100" } }
  ],
  webServer: [
    { command: "npm run build && npm run preview", url: "http://localhost:4173", reuseExistingServer: !process.env.CI, timeout: 120_000 },
    {
      command: "npm run build && npm run start -w @voss/api",
      url: "http://localhost:3100/api/health",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { PORT: "3100", DATABASE_URL: "memory://", DEMO_PASSWORT, COOKIE_SECURE: "0", LOGIN_LIMIT: "100" }
    }
  ]
});
