import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";
import { E2E_SUFFIX, shifted } from "../../../../../e2e/support/stack.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = fileURLToPath(new URL("../../../../../", import.meta.url));
const port = shifted(5247);
export default defineConfig({
  testDir: here,
  testMatch: /.*\.pw\.ts$/,
  outputDir: `${here}test-results${E2E_SUFFIX}`,
  reporter: "list",
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    browserName: "chromium",
    headless: true,
    viewport: { width: 1280, height: 800 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: `node node_modules/vite/bin/vite.js --config app/src/map/illustrated/e2e/vite.config.ts`,
    cwd: root,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 60_000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
  },
});
