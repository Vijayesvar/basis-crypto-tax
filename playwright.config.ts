import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 180000,
  // PW_CHANNEL=msedge or chrome uses an installed browser instead of the bundled one.
  use: { baseURL: "http://localhost:3100", acceptDownloads: true, channel: process.env.PW_CHANNEL || undefined },
  webServer: {
    command: "pnpm exec next dev -p 3100",
    url: "http://localhost:3100/api/health",
    reuseExistingServer: true,
    timeout: 180000,
    env: { MOCK_PROVIDERS: "true", PGLITE_DIR: ".data/pglite-e2e" },
  },
});
