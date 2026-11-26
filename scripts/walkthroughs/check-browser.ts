// The browser half of `walkthrough:check` (check-lib.ts): a Playwright page on @oak/strudel's test page
// `/walkthrough-check.html` (packages/strudel/e2e/walkthrough-check-page.ts), with the walkthrough's files route
// served from its local folder exactly as the Oak server serves it (`/api/walkthroughs/:id/files/:path`, `:path` one
// `encodeURIComponent` segment; server/src/routes). Shared by the CLI (check.ts) and walkthrough-check.pw.ts.
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import type { Page } from "@playwright/test";
import {
  filesRoot,
  type ScopeSpec,
  type SoundCheck,
  type StepRender,
  type StepRenderer,
} from "./check-lib.ts";

/** The page this module drives, relative to the @oak/strudel test server. */
export const CHECK_PAGE = "/walkthrough-check.html";

const MIME: Record<string, string> = {
  ".json": "application/json",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".flac": "audio/flac",
  ".m4a": "audio/mp4",
  ".mp4": "video/mp4",
  ".sf2": "application/octet-stream",
  ".js": "text/javascript",
  ".strudel": "text/plain; charset=utf-8",
};

/** A path that stays inside the walkthrough's folder (relative, no `..`), as `defineWalkthrough` requires. */
const inside = (path: string): boolean =>
  path !== "" && !/^(?:[\\/]|[A-Za-z]:)/.test(path) && !path.split(/[\\/]/).includes("..");

/** Serves `<root>/<path>` at the walkthrough's files route, for this page and every frame in it. */
export async function serveWalkthroughFiles(page: Page, id: string, root: string): Promise<void> {
  const prefix = filesRoot(id);
  await page.route(`**${prefix}**`, async (route) => {
    const raw = new URL(route.request().url()).pathname.slice(prefix.length);
    let path = "";
    try {
      // One segment: a raw "/" is not a path on this route.
      path = raw.includes("/") ? "" : decodeURIComponent(raw);
    } catch {
      path = "";
    }
    if (!inside(path)) return route.fulfill({ status: 404, body: "not a walkthrough file" });
    let body: Buffer;
    try {
      body = await readFile(join(root, path));
    } catch {
      return route.fulfill({ status: 404, body: `not on this computer: ${path}` });
    }
    return route.fulfill({
      status: 200,
      contentType: MIME[extname(path).toLowerCase()] ?? "application/octet-stream",
      body,
    });
  });
}

interface CheckWindow {
  oakWalkthroughCheck: {
    render(code: string, spec: ScopeSpec, cycles: number): Promise<StepRender>;
    soundAudible(
      sound: string,
      code: string,
      spec: ScopeSpec,
      at: { cycles: number; cps: number },
    ): Promise<SoundCheck>;
  };
}

/** Opens the check page and returns the renderer that drives it. */
export async function pageRenderer(page: Page): Promise<StepRenderer> {
  await page.goto(CHECK_PAGE);
  await page.waitForFunction(() => "oakWalkthroughCheck" in globalThis);
  return {
    render: (code, spec, cycles) =>
      page.evaluate(
        ([c, s, n]) => (globalThis as unknown as CheckWindow).oakWalkthroughCheck.render(c, s, n),
        [code, spec, cycles] as const,
      ),
    soundAudible: (sound, code, spec, at) =>
      page.evaluate(
        ([name, c, s, a]) =>
          (globalThis as unknown as CheckWindow).oakWalkthroughCheck.soundAudible(name, c, s, a),
        [sound, code, spec, at] as const,
      ),
  };
}
