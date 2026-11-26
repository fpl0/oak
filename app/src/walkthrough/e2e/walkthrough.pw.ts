import { rm } from "node:fs/promises";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { SAMPLE_WALKTHROUGH } from "../../../../content/walkthroughs/_sample/def.ts";
import {
  SAMPLE_STEP_FILES,
  writeSampleWalkthrough,
} from "../../../../content/walkthroughs/_sample/fixture.ts";
import { stack } from "./playwright.config.ts";

// The spec and runner share the same shifted, throwaway data directory.
const files = join(stack.dataDir, "walkthroughs", "wt.sample");
const headers = { "X-Oak": "1", Origin: stack.baseURL };
const step1 = SAMPLE_STEP_FILES["steps/01.strudel"] as string;
const step2 = SAMPLE_STEP_FILES["steps/02.strudel"] as string;
test.describe.configure({ mode: "serial", timeout: 85_000 });

test.beforeEach(async ({ request }) => {
  const seed = await request.post(`${stack.apiURL}/api/dev/seed`, {
    headers,
    data: { point: "after U02.CP" },
    timeout: 60_000,
  });
  expect(seed.ok()).toBe(true);
  await writeSampleWalkthrough(files);
});
test.afterEach(async () => {
  await writeSampleWalkthrough(files);
});

async function start(page: Page) {
  await page.goto("/oak?view=tree");
  await page.locator('[data-walkthrough="wt.sample"] [role="button"]').click();
  await expect(page.getByTestId("walkthrough-panel")).toBeVisible();
  await page.getByTestId("walkthrough-action").click();
  await expect(page).toHaveURL(/\/walkthrough\/wt\.sample$/);
  await expect(page.locator(".cm-content[contenteditable=true]")).toBeVisible({ timeout: 30_000 });
}
async function typeCode(page: Page, code: string) {
  const editor = page.locator(".cm-content[contenteditable=true]");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(code);
}

test("tree Start, bounded video, descriptive comparison, undoable Oak code, finish and album", async ({
  page,
  request,
}) => {
  await start(page);
  const video = page.getByLabel("Step video");
  await page.getByRole("button", { name: "Replay", exact: true }).click();
  await expect.poll(() => video.evaluate((el) => (el as HTMLVideoElement).currentTime)).toBeGreaterThan(0);
  await expect
    .poll(
      () =>
        video.evaluate((el) => {
          const v = el as HTMLVideoElement;
          return v.paused && Math.abs(v.currentTime - 3) < 0.05;
        }),
      { timeout: 6000 },
    )
    .toBe(true);
  await typeCode(page, step1);
  await page.getByTestId("play-toggle").click();
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page.getByTestId("walkthrough-comparison")).toContainText("sound alike", { timeout: 15_000 });
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Hats and a backbeat" })).toBeVisible();
  await page.getByRole("button", { name: "Use Oak's code for this step" }).click();
  await expect(page.locator(".cm-content[contenteditable=true]")).toContainText('hats: s("hh*8")');
  // One undo restores the entire preceding step; redo puts all of step 2 back.
  await page.locator(".cm-content[contenteditable=true]").click();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.locator(".cm-content[contenteditable=true]")).not.toContainText("hats:");
  await expect(page.locator(".cm-content[contenteditable=true]")).toContainText('drums: s("bd*4")');
  await page.getByRole("button", { name: "Use Oak's code for this step" }).click();
  await page.getByRole("button", { name: "Play Oak's", exact: true }).click();
  await expect(page.getByText("Playing Oak's version.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Play mine", exact: true }).click();
  await expect(page.getByText("Playing your version.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "A–B", exact: true }).click();
  await expect(page.getByText("Playing Oak's version.", { exact: true })).toBeVisible();
  await expect(page.getByText("Playing your version.", { exact: true })).toBeVisible({ timeout: 12_000 });
  await page.getByRole("button", { name: "Stop comparison" }).click();
  // A–B never rewrites the learner's document.
  await expect(page.locator(".cm-content[contenteditable=true]")).toContainText(
    step2.trim().split("\n").at(-1) as string,
  );
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("button", { name: "Put it on the album", exact: true }).click();
  await expect(page.getByRole("link", { name: "On the album", exact: true })).toBeVisible();
  const status = await (await request.get(`${stack.apiURL}/api/walkthroughs`, { headers })).json();
  expect(status.find((s: { id: string }) => s.id === "wt.sample")).toMatchObject({
    progress: { step: 3, finishedAt: expect.any(String) },
    trackId: expect.any(String),
  });
});

test("leaving mid-playback restores the pre-entry scope fingerprint", async ({ page }) => {
  await page.goto("/oak?view=tree");
  await expect(page.locator('[data-walkthrough="wt.sample"]')).toBeVisible();
  // The dev-only probe must exist before the fingerprint snapshots window names. Warm Oak's own pack too.
  const before = await page.evaluate(async () => {
    const scopeModule = "/src/walkthrough/use-scope.ts";
    const oakModule = "/src/lib/oak.ts";
    await import(scopeModule);
    const { getOak } = await import(oakModule);
    await getOak();
    return (window as unknown as Window & { __oakScope: () => string }).__oakScope();
  });
  await page.locator('[data-walkthrough="wt.sample"] [role="button"]').click();
  await page.getByTestId("walkthrough-action").click();
  await expect(page.locator(".cm-content[contenteditable=true]")).toBeVisible({ timeout: 30_000 });
  await typeCode(page, step1);
  await page.getByTestId("play-toggle").click();
  await page.getByRole("button", { name: "Replay", exact: true }).click();
  await expect
    .poll(() => page.getByLabel("Step video").evaluate((v) => !(v as HTMLVideoElement).paused))
    .toBe(true);
  await page.getByRole("link", { name: "Back to the tree", exact: true }).click();
  await expect(page).toHaveURL(/\/oak\?view=tree$/);
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as Window & { __oakScope: () => string }).__oakScope()),
    )
    .toBe(before);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const oak = (
          window as unknown as Window & { __oakStrudel: { transport: { get(): { playing: boolean } } } }
        ).__oakStrudel;
        return oak.transport.get().playing;
      }),
    )
    .toBe(false);
});

test("reloading names an absent step file and gives the fetch command", async ({ page }) => {
  await start(page);
  await rm(join(files, "steps/03.strudel"));
  await page.reload();
  await expect(page.getByText("Not on this computer yet: steps/03.strudel", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Run `bun run walkthrough:fetch wt.sample` to get them again.", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".cm-content[contenteditable=true]")).toHaveCount(0);
});

test("decode errors name the video", async ({ page }) => {
  await page.route(/\/api\/walkthroughs\/wt\.sample\/files\/video\.mp4/, (route) =>
    route.fulfill({ contentType: "video/mp4", body: "not a video" }),
  );
  await start(page);
  await expect(
    page.getByText(`This video won't play here: ${SAMPLE_WALKTHROUGH.files[0]?.path}.`, { exact: true }),
  ).toBeVisible();
});
