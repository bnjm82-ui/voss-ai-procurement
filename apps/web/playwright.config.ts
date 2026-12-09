import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

// In Umgebungen mit vorinstalliertem Chromium (z. B. Cloud-Container) diesen verwenden
const vorinstalliert = "/opt/pw-browsers/chromium";
const executablePath = process.env.PW_CHROMIUM_PATH ?? (!process.env.CI && existsSync(vorinstalliert) ? vorinstalliert : undefined);

export default defineConfig({
  testDir: "test/e2e",
  timeout: 30_000,
  use: { baseURL: "http://localhost:4173", trace: "off", launchOptions: executablePath ? { executablePath } : {} },
  webServer: { command: "npm run build && npm run preview", url: "http://localhost:4173", reuseExistingServer: !process.env.CI, timeout: 120_000 }
});
