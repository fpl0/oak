import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";

type Probe = { __oakStrudel: OakStrudel; unblock?: () => void };
test.use({
  launchOptions: {
    args: ["--autoplay-policy=no-user-gesture-required", "--use-fake-device-for-media-stream"],
  },
});
async function open(page: Page, room = false) {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/settings/voice");
  const ready = page.getByTestId("rerun-mic");
  await expect(ready).toBeVisible({ timeout: 25_000 });
  if (room) {
    const peak = await page.evaluate(async () => {
      const p = "/src/answers/e2e/first-hear.tsx";
      return (await import(p)).playRoom();
    });
    expect(peak).toBeGreaterThan(0.005);
    await page.locator('[data-nav="practice"]').click({ timeout: 4000 });
    await expect(ready).toHaveCount(0);
    await page.goBack();
    await expect(ready).toBeVisible();
    await page.keyboard.press("Control+.");
    await page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.ctx.suspend());
  }
  await page.evaluate(async () => {
    const p = "/src/answers/e2e/first-hear.tsx";
    await (await import(p)).mount();
  });
  const play = page.getByRole("button", { name: "Hear it", exact: true });
  await expect(play).toBeVisible({ timeout: 8000 });
  return play;
}
// Keep the real sampler, scheduler and audio graph. Delay only the first buffer assignment or
// give the sampler silent PCM. Each browser context owns its override and restores the setter.
async function interruptBuffer(page: Page, mode: "delay" | "silent" | "twice") {
  await page.evaluate((mode) => {
    const proto = AudioBufferSourceNode.prototype;
    const prop = Object.getOwnPropertyDescriptor(proto, "buffer");
    const assign = prop?.set;
    if (!prop || !assign) throw new Error("Missing audio buffer setter.");
    let remaining = mode === "twice" ? 2 : 1;
    Object.defineProperty(proto, "buffer", {
      ...prop,
      set(this: AudioBufferSourceNode, sample: AudioBuffer) {
        const flags = document.documentElement.dataset;
        flags.tries = String(Number(flags.tries ?? "0") + 1);
        if (--remaining === 0) Object.defineProperty(proto, "buffer", prop);
        if (mode === "delay") {
          // A synchronous pause past the scheduled onset makes superdough skip its late sample.
          const until = performance.now() + 165;
          while (performance.now() < until) {
            /* hold the main thread as audio time advances */
          }
        } else {
          sample = this.context.createBuffer(sample.numberOfChannels, sample.length, sample.sampleRate);
        }
        assign.call(this, sample);
      },
    });
  }, mode);
}

for (const mode of ["fresh", "room", "delay", "silent"] as const)
  test(`first Hear it on a piano target (${mode})`, async ({ page }) => {
    const play = await open(page, mode === "room" || mode === "delay");
    if (mode === "delay" || mode === "silent") await interruptBuffer(page, mode);
    await play.click();
    await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
    await expect(play).toBeVisible({ timeout: 7500 });
    const metrics = await page.evaluate(() => {
      const flags = document.documentElement.dataset;
      return { peak: Number(flags.heard), skipped: flags.skipped, plays: flags.plays };
    });
    expect(metrics.peak).toBeGreaterThan(0.005);
    expect(metrics.plays).toBe("1");
    if (mode === "delay") expect(metrics.skipped).toBeTruthy();
  });

test("persistent silence never opens a microphone or counts the cue", async ({ page }) => {
  const play = await open(page);
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      document.documentElement.dataset.mic = "1";
      throw new DOMException("Test denied", "NotAllowedError");
    };
  });
  await interruptBuffer(page, "twice");
  await page.getByRole("button", { name: "Sing", exact: true }).click();
  await expect
    .soft(page.getByRole("alert").filter({ hasText: /singing cue didn’t finish/i }))
    .toBeVisible({ timeout: 5000 });
  const html = page.locator("html");
  await expect.soft(html).not.toHaveAttribute("data-mic", "1", { timeout: 300 });
  await expect.soft(html).toHaveAttribute("data-plays", "0", { timeout: 300 });
  await expect(html).toHaveAttribute("data-tries", "2", { timeout: 600 });
  await play.click();
  await expect(play).toBeVisible({ timeout: 5000 });
  await expect
    .poll(() => page.evaluate(() => Number(document.documentElement.dataset.heard)))
    .toBeGreaterThan(0.005);
  await expect(html).toHaveAttribute("data-plays", "1");
});
test("Stop all audio during the first preload cancels the request", async ({ page }) => {
  const play = await open(page);
  await page.evaluate(() => {
    const w = globalThis as unknown as Probe,
      o = w.__oakStrudel,
      orig = o.preload.bind(o);
    o.preload = async (spec) => {
      o.preload = orig;
      await new Promise<void>((r) => {
        w.unblock = r;
      });
      return orig(spec);
    };
  });
  await play.click();
  await page.waitForFunction(() => !!(globalThis as unknown as Probe).unblock);
  await page.keyboard.press("Control+.");
  try {
    await expect.soft(play).toBeVisible({ timeout: 400 });
  } finally {
    await page.evaluate(() => (globalThis as unknown as Probe).unblock?.());
  }
  await page.waitForTimeout(600);
  await expect.soft(page.locator("html")).toHaveAttribute("data-plays", "0", { timeout: 400 });
  expect.soft(await page.evaluate(() => Number(document.documentElement.dataset.heard))).toBe(0);
});

test("Stop all audio before a silent cue retries cannot restart it", async ({ page }) => {
  const play = await open(page);
  await interruptBuffer(page, "silent");
  await play.click();
  await page.waitForFunction(() => document.documentElement.dataset.tries === "1");
  await page.keyboard.press("Control+.");
  await expect(play).toBeVisible({ timeout: 500 });
  await page.waitForTimeout(700);
  await expect(page.locator("html")).toHaveAttribute("data-plays", "0");
  expect(await page.evaluate(() => Number(document.documentElement.dataset.heard))).toBe(0);
});
