// Integrator-only browser proof. The pinned pilot metadata uses a tiny local fixture helper;
// no creator downloads or remote audio are needed. Playback and export use the real engines.
import { expect, test } from "@playwright/test";
import { SWITCH_ANGEL_TRANCE_AGAIN as def } from "../../../../content/walkthroughs/switch-angel-trance-again/def.ts";
import { stack } from "./playwright.config.ts";

const headers = { "X-Oak": "1", Origin: stack.baseURL };
const code = 'setcpm(120/4)\nlead: note("<c4 e4 g4 a4>").s("sine").acidenv(0.5)';
test("sketchbook opens a scoped helper; its album release plays and exports without missing sounds", async ({
  page,
  request,
}) => {
  const seed = await request.post(`${stack.apiURL}/api/dev/seed`, {
    headers,
    data: { point: "after U02.CP" },
  });
  expect(seed.ok()).toBe(true);
  const start = await request.post(`${stack.apiURL}/api/walkthroughs/wt.sample/start`, { headers });
  expect(start.ok()).toBe(true);
  const { sketchId } = await start.json();
  let fetched = true;
  await page.route("**/api/walkthroughs", (route) =>
    route.fulfill({
      json: [
        {
          id: def.id,
          fetched,
          missing: [],
          corrupt: [],
          progress: { sketchId, step: 1, finishedAt: null },
          trackId: null,
        },
      ],
    }),
  );
  await page.route(`**/api/walkthroughs/${def.id}/files/**`, (route) =>
    route.fulfill({
      contentType: "text/plain",
      body: "register('acidenv', (x, pat) => pat.lpf(x * 2000));",
    }),
  );
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (/not found|missing-sound/i.test(msg.text())) errors.push(msg.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/studio");
  await page.locator(`a[href='/studio/${sketchId}']`).first().click();
  const editor = page.locator(".cm-content[contenteditable=true]");
  await expect(editor).toBeVisible({ timeout: 30_000 });
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(code);
  await page.getByTestId("play-toggle").click();
  await expect(page.getByTestId("save-state")).toContainText("Saved v2", { timeout: 30_000 });
  expect(errors).toEqual([]);
  expect((await request.post(`${stack.apiURL}/api/walkthroughs/wt.sample/finish`, { headers })).ok()).toBe(
    true,
  );
  const release = await request.post(`${stack.apiURL}/api/walkthroughs/wt.sample/release`, { headers });
  expect(release.ok()).toBe(true);
  const { trackId } = await release.json();
  await page.route(`**/api/album/tracks/${trackId}`, async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...(await res.json()), walkthroughId: def.id } });
  });
  await page.goto(`/album/${trackId}`);
  await page.getByRole("button", { name: "Play version 1 as released" }).click();
  const audio = page.getByTestId("walkthrough-track-player").locator("audio");
  await expect
    .poll(() => audio.evaluate((el) => (el as HTMLAudioElement).currentTime), { timeout: 45_000 })
    .toBeGreaterThan(0);
  await audio.evaluate((el) => (el as HTMLAudioElement).pause());
  const download = page.waitForEvent("download");
  await page.getByTestId("export-wav").click();
  expect((await download).suggestedFilename()).toMatch(/\.wav$/);
  expect(errors).toEqual([]);
  fetched = false;
  await page.getByRole("button", { name: "Play version 1 as released" }).click();
  await expect(page.getByRole("alert")).toContainText(
    `This track needs its walkthrough's files: run \`bun run walkthrough:fetch ${def.id}\`.`,
  );
});
