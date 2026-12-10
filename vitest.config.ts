import { defineConfig } from "vitest/config";
export default defineConfig({ test: { include: ["packages/*/test/**/*.test.ts", "apps/*/test/unit/**/*.test.ts", "apps/api/test/**/*.test.ts"] } });
