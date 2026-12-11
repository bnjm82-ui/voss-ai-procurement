import { defineConfig } from "vitest/config";
// Einige API-Tests bauen eine eigene Testdatenbank (PGlite, alle Migrationen, Demo-Daten) im Test selbst auf.
// Auf langsamen CI-Runnern dauert das mehr als die vorgegebenen 5 s; deshalb 30 s je Test.
export default defineConfig({ test: { include: ["packages/*/test/**/*.test.ts", "apps/*/test/unit/**/*.test.ts", "apps/api/test/**/*.test.ts"], testTimeout: 30_000 } });
