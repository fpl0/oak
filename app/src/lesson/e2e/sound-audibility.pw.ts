import type { AudioPlan } from "@oak/drills";
import type { OakStrudel } from "@oak/strudel";
import type { Locator, Page } from "@playwright/test";
import { expect, stepIs, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

type Probe = { __oakStrudel: OakStrudel; clips: { plan: AudioPlan; start: number }[] };
test.afterAll(async ({ request }) => reseedFresh(request));

async function listen(page: Page) {
  await page.waitForFunction(() => !!(globalThis as unknown as Probe).__oakStrudel);
  await page.evaluate(() => {
    const w = globalThis as unknown as Probe;
    w.clips = [];
    const oak = w.__oakStrudel;
    const play = oak.playEvents.bind(oak);
    oak.playEvents = (plan, opts) => {
      const handle = play(plan, opts);
      w.clips.push({ plan, start: handle.startTime });
      return handle;
    };
  });
  return async (button: Locator) => {
    const count = await page.evaluate(() => (globalThis as unknown as Probe).clips.length);
    await button.click({ timeout: 10000 });
    await page.waitForFunction(
      (count) => {
        const w = globalThis as unknown as Probe;
        const clip = w.clips[count];
        return (
          clip &&
          w.__oakStrudel.ctx.currentTime >= clip.start + 0.06 &&
          w.__oakStrudel.master.level().rms > 0.001
        );
      },
      count,
      { timeout: 5000 },
    );
    return page.evaluate((n) => {
      const clip = (globalThis as unknown as Probe).clips[n];
      if (!clip) throw new Error("Sound comparison failed to start");
      return clip.plan;
    }, count);
  };
}

function checkReviews(full: AudioPlan, slow: AudioPlan, alone: AudioPlan, reverse: AudioPlan) {
  const half = full.events.length / 2;
  const values = (plan: AudioPlan) => plan.events.map((e) => e.value);
  const a = values(full).slice(0, half),
    b = values(full).slice(half);
  expect(values(alone)).toEqual(b);
  expect(values(reverse)).toEqual([...b, ...a]);
  expect(values(slow)).toEqual(values(full));
  for (const [i, e] of slow.events.entries()) {
    const original = full.events[i];
    if (!original) throw new Error("Missing original note");
    expect(e.at * 0.75).toBeCloseTo(original.at);
    expect(e.dur).toBeCloseTo(original.dur);
  }
  const last = full.events.at(-1);
  if (!last) throw new Error("Empty comparison");
  expect(full.durationSec - last.at - last.dur).toBeGreaterThan(1.19);
  const wet = reverse.events[half - 1];
  const dry = reverse.events[half];
  if (!dry || !wet) throw new Error("Missing bar");
  expect(dry.at - wet.at - wet.dur).toBeGreaterThan(1.7);
}

test("lesson sound review plays the two bars at 75%, the changed bar alone and the reverse contrast", async ({
  page,
}) => {
  await seed(page, "A1.L05 next");
  await page.goto("/learn/A1.L04?step=S6");
  await stepIs(page, "S6");
  const play = page.getByTestId("play-stimulus");
  const slower = page.getByTestId("slow-stimulus");
  await expect(slower).toHaveCount(0);
  await play.click();
  await expect(play).toHaveText("Stop");
  await play.click();
  const hear = await listen(page);
  const original = await hear(play);
  // The actual wet signal must still be audible after the last dry note ends.
  const tail = await page.evaluate(async () => {
    const w = globalThis as unknown as Probe;
    const oak = w.__oakStrudel;
    const clip = w.clips[0];
    const event = clip?.plan.events.at(-1);
    if (!clip || !event) throw new Error("Missing final note");
    const off = clip.start + event.at + event.dur;
    let peak = 0;
    while (oak.ctx.currentTime < off + 0.37) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      if (oak.ctx.currentTime > off + 0.17) peak = Math.max(peak, oak.master.level().rms);
    }
    return peak;
  });
  expect(tail).toBeGreaterThan(0.001);
  await expect(play).toHaveText("Stop");
  await expect(play).toHaveText("Play again");
  await page.getByRole("radio").first().click();
  await page.getByTestId("check").click();
  await expect(slower).toHaveText("Play at 75%");
  const slow = await hear(slower);
  await play.click();
  const alone = await hear(page.getByTestId("hear-alone"));
  const reverse = await hear(page.getByTestId("hear-near"));
  checkReviews(original, slow, alone, reverse);
  await expect(page.getByTestId("hear-in-context")).toHaveCount(0);
});

test("Practice offers the same comparisons, with a full speed repeat", async ({ page }) => {
  await seed(page, "A1.L05 next");
  await page.addInitScript(() => {
    Object.assign(globalThis, {
      __oakDrillOpenAll: true,
      __oakDrillForce: { 0: { category: "room-delay", level: 4 } },
    });
  });
  await page.goto("/practice/fam.snd.params");
  await page.getByTestId("start-set").click();
  const pick = page.getByRole("radio").first();
  await expect(pick).toBeEnabled({ timeout: 40000 });
  const hear = await listen(page);
  const original = await hear(page.getByRole("button", { name: /^Hear it again/ }));
  await expect(pick).toBeEnabled();
  await pick.click();
  await expect(page.getByTestId("trial-feedback")).toBeVisible();
  const slow = await hear(page.getByRole("button", { name: /75%/ }));
  const alone = await hear(page.getByTestId("hear-alone"));
  const reverse = await hear(page.getByTestId("hear-near"));
  const repeat = await hear(page.getByTestId("hear-in-context"));
  checkReviews(original, slow, alone, reverse);
  expect(repeat).toEqual(original);
});
