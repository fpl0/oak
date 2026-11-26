// bun run walkthrough:check <id>
// Renders every step of a walkthrough from its local files (`$OAK_DATA_DIR/walkthroughs/<id>/`, default
// ~/.oak/walkthroughs/<id>/) inside its scope, and fails on a changed file, stale facts, a missing or silent sound or
// code that does not evaluate (check-lib.ts). The renders run in headless Chromium on @oak/strudel's test page, served
// by its own Vite dev server on a free port, so it never clashes with a running Oak or an e2e stack.
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { walkthroughs } from "../../content/walkthroughs/index.ts";
import { pageRenderer, serveWalkthroughFiles } from "./check-browser.ts";
import { checkWalkthrough, walkthroughRoot } from "./check-lib.ts";

const REPO = resolve(import.meta.dirname, "../..");
const PAGES = resolve(REPO, "packages/strudel/e2e");

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => done(port));
    });
  });
}

async function startPages(port: number): Promise<ChildProcess> {
  const vite = spawn(
    "node",
    [
      resolve(REPO, "node_modules/vite/bin/vite.js"),
      "--config",
      "vite.config.ts",
      "--port",
      String(port),
      "--strictPort",
    ],
    { cwd: PAGES, stdio: ["ignore", "pipe", "pipe"] },
  );
  let output = "";
  vite.stdout?.on("data", (d) => {
    output += String(d);
  });
  vite.stderr?.on("data", (d) => {
    output += String(d);
  });
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (vite.exitCode !== null) throw new Error(`The test page server stopped:\n${output}`);
    try {
      if ((await fetch(`http://127.0.0.1:${port}/`)).ok) return vite;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  vite.kill();
  throw new Error(`The test page server did not start in 60 s:\n${output}`);
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const id = args[0];
  if (!id || args.length !== 1) throw new Error("Usage: bun run walkthrough:check <id>");
  const def = walkthroughs.find((w) => w.id === id);
  if (!def) throw new Error(`Unknown walkthrough: ${id}`);
  const root = localRootOrNull(def.id);
  if (root === null) return 1;

  const port = await freePort();
  const vite = await startPages(port);
  const browser = await chromium.launch({
    headless: true,
    args: ["--autoplay-policy=no-user-gesture-required"],
  });
  try {
    const page = await (await browser.newContext({ baseURL: `http://127.0.0.1:${port}` })).newPage();
    page.on("pageerror", (e) => console.error(`page error: ${e.message}`));
    await serveWalkthroughFiles(page, def.id, root);
    const report = await checkWalkthrough(def, root, await pageRenderer(page));
    for (const line of report.lines) console.log(line);
    return report.ok ? 0 : 1;
  } finally {
    await browser.close();
    vite.kill();
  }
}

function localRootOrNull(id: string): string | null {
  const root = walkthroughRoot(id);
  if (existsSync(root)) return root;
  console.error(`${id}: no local files at ${root}. Run: bun run walkthrough:fetch ${id}`);
  return null;
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
