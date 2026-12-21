// Walkthroughs against the real server, following the Studio area's shared-stack config.
// Run only with a nonzero shift, e.g. OAK_E2E_SHIFT=300 bunx playwright test -c app/src/walkthrough/e2e/playwright.config.ts
import { fileURLToPath } from "node:url";
import { type Area, areaConfig, oakStack, stackUse } from "../../../../e2e/support/stack.ts";

export const stack = oakStack({
  vitePort: 5258,
  apiPort: 8858,
  dataDirName: "walkthrough",
  extraEnv: { OAK_TUTOR_FAKE: "1" },
  // The fingerprint spec imports dev source modules before entering the walkthrough.
  bundle: false,
});

export const area: Area = {
  name: "walkthrough",
  testDir: fileURLToPath(new URL(".", import.meta.url)),
  webServer: stack.webServer,
  use: stackUse(stack),
  outputDir: stack.outputDir,
  timeout: 85_000,
};

export default areaConfig(area);
