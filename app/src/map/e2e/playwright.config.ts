// The map area's stack (docs/design/wave2.md §2): Vite 5207, API 8807, a throwaway data dir seeded with a
// progress fixture before the server starts (app/src/map/e2e/seed.bun.ts), the fake tutor.
// Run: bunx playwright test -c app/src/map/e2e/playwright.config.ts
import { fileURLToPath } from "node:url";
import {
  type Area,
  areaConfig,
  oakStack,
  REPO_ROOT,
  shifted,
  stackUse,
} from "../../../../e2e/support/stack.ts";

export const stack = oakStack({
  vitePort: 5207,
  apiPort: 8807,
  dataDirName: "map",
  extraEnv: { OAK_TUTOR_FAKE: "1" },
});

// Seed between the wipe and the server start: the fixture writes through the server's own repositories.
const SEED = "bun app/src/map/e2e/seed.bun.ts";
const webServer = stack.webServer.map((w) =>
  w.name?.startsWith("oak-api")
    ? {
        ...w,
        command: w.command.replace(" && bun server/src/main.ts", ` && ${SEED} && bun server/src/main.ts`),
      }
    : w,
);

// The illustrated tree's own harness page (app/src/map/illustrated/e2e): seeded learners and a 180-leaf stress
// fixture, no API. `illustrated.pw.ts` reaches it at `ILLUSTRATED_URL`.
const ILLUSTRATED_PORT = shifted(5247);
export const ILLUSTRATED_URL = `http://127.0.0.1:${ILLUSTRATED_PORT}`;
webServer.push({
  name: `oak-illustrated:${ILLUSTRATED_PORT}`,
  command: `node ${REPO_ROOT}node_modules/vite/bin/vite.js --config app/src/map/illustrated/e2e/vite.config.ts`,
  cwd: REPO_ROOT,
  url: `${ILLUSTRATED_URL}/`,
  timeout: 90_000,
  reuseExistingServer: false,
  stdout: "pipe",
  stderr: "pipe",
  gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
});

export const area: Area = {
  name: "map",
  testDir: fileURLToPath(new URL(".", import.meta.url)),
  webServer,
  use: stackUse(stack),
  outputDir: stack.outputDir,
  timeout: 90_000,
};

export default areaConfig(area);
