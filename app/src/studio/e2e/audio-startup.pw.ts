import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";
import { api, createSketch, rms } from "./helpers.ts";

// Both tracing and Playwright's WebSocket interception can activate a fresh Chromium
// document. Leave those off so this exercises the browser's actual autoplay gate.
test.use({ trace: "off", launchOptions: { args: ["--autoplay-policy=document-user-activation-required"] } });

test("a direct editor load does not wait on a locked audio device or mark it ready before a gesture", async ({
  page,
}) => {
  expect((await api(page, "POST", "/dev/seed", { point: "fresh" })).status).toBe(200);
  const id = await createSketch(page, "Audio startup", 'setcpm(90/4)\nmel: note("c4 e4").s("piano")');
  // A locator or evaluate call can count as user activation in Chromium. Wait for the
  // document itself to report the editor before doing anything inside that document.
  await page.addInitScript(() => {
    let attempts = 0;
    const resume = AudioContext.prototype.resume;
    AudioContext.prototype.resume = function () {
      attempts++;
      return resume.call(this);
    };
    const observer = new MutationObserver(() => {
      if (!document.querySelector('[data-testid="workbench"][data-analysis="ready"]')) return;
      observer.disconnect();
      console.info("editor ready", navigator.userActivation.hasBeenActive, attempts);
    });
    observer.observe(document, { subtree: true, childList: true, attributes: true });
  });
  const opened = page.waitForEvent("console", {
    predicate: (m) => m.text().startsWith("editor ready "),
    timeout: 60_000,
  });
  await page.goto(`/studio/${id}`);
  expect((await opened).text()).toBe("editor ready false 0");
  const status = page.getByTestId("audio-status").first();
  await expect(status).toHaveAccessibleName(/Sound asleep/);
  const play = page.getByTestId("play-toggle");
  await play.click();
  await expect(status).toHaveAccessibleName(/Ready/);
  expect(await rms(page, 600)).toBeGreaterThan(0.001);
  await play.click();
  await page.evaluate(() =>
    (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel.ctx.suspend(),
  );
  await expect(status).toHaveAccessibleName(/Sound paused/);
  await page.keyboard.press("a");
  await expect(status).toHaveAccessibleName(/Ready/);
  await play.click();
  expect(await rms(page, 600)).toBeGreaterThan(0.001);
  await play.click();
});

test("a gesture during sound registration still wakes the first play", async ({ page }) => {
  expect((await api(page, "POST", "/dev/seed", { point: "fresh" })).status).toBe(200);
  const id = await createSketch(page, "Late gesture");
  let pressed = false;
  await page.route(/\/sounds\/[^/]+\/[^/]+\.json$/, async (route) => {
    if (!pressed) {
      await page.keyboard.press("a");
      pressed = true;
    }
    await route.continue();
  });
  await page.goto(`/studio/${id}`);
  await expect.poll(() => pressed, { timeout: 60_000 }).toBe(true);
  const play = page.getByTestId("play-toggle");
  await expect(play).toBeEnabled({ timeout: 60_000 });
  await expect(page.getByTestId("audio-status").first()).toHaveAccessibleName(/Ready/);
  await play.click();
  expect(await rms(page, 600)).toBeGreaterThan(0.001);
  await play.click();
});
