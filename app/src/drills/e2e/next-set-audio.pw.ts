import type { FamilyId } from "@oak/api";
import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";
import { DAY, fixturePlan, warmItem } from "../../session/fixtures.ts";

type Meter = { idle: number; before: number; clean: number; attack: number; gap: number };
type Probe = { __oakStrudel: OakStrudel; idle: Promise<number>; levels: Promise<Meter> };

test("the final piano comparison rings in silence, then clears before rhythm dictation", async ({ page }) => {
  const { warmup } = fixturePlan();
  warmup.items = ["fam.pit.steps", "fam.rhy.dictation"].map((id, i) =>
    warmItem(`${DAY}:w:${i}`, {
      kind: i === 0 ? "anchor" : "family-set",
      familyId: id as FamilyId,
      cardIds: [id],
      rated: false,
      trials: 4,
    }),
  );
  await page.routeWebSocket(/.*/, () => {});
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => route.fulfill({ json: warmup }));
  await page.goto("/practice/review");
  const pick = page.getByRole("radio").first();
  await expect(pick).toBeEnabled({ timeout: 60_000 });
  const next = page.getByTestId("next-trial");
  for (let i = 0; i < 4; i++) {
    await pick.click();
    await expect(next).toBeEnabled();
    if (i < 3) await next.click();
  }
  await page.evaluate(async () => {
    const w = globalThis as unknown as Probe;
    const oak = w.__oakStrudel;
    const play = oak.playEvents.bind(oak);
    // Keep the actual comparison, envelope and timing, with a reproducible ringing piano register.
    const piano = [59, 60, 59, 61];
    await oak.preload({ sounds: [{ s: "piano", notes: piano }] });
    const until = async (at: number) => {
      const end = performance.now() + 7000;
      while (oak.ctx.currentTime < at) {
        if (performance.now() > end) throw new Error("Audio clock did not advance");
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      return oak.master.level().rms;
    };
    let first = true;
    oak.playEvents = (plan, opts) => {
      if (first) {
        first = false;
        const events = plan.events.map((e, i) => ({
          ...e,
          value: { ...e.value, note: piano[i] as number, s: "piano" },
        }));
        const h = play({ ...plan, events }, opts);
        w.idle = h.done.then(() => until(h.startTime + plan.durationSec + 0.24));
        return h;
      }
      oak.playEvents = play;
      const before = oak.master.level().rms;
      const h = play(plan, opts);
      w.levels = (async () => {
        const idle = await w.idle;
        const clean = await until(h.startTime - 0.025);
        const attack = await until(h.startTime + 0.06);
        const gap = await until(h.startTime + 0.4);
        return { idle, before, clean, attack, gap };
      })();
      return h;
    };
  });
  await page.keyboard.press("a");
  await expect(page.getByTestId("stage-text")).toHaveText("Half step");
  await page.evaluate(() => (globalThis as unknown as Probe).idle);
  await next.click();
  await page.getByRole("button", { name: /^Next set/ }).click();
  await page.waitForFunction(() => !!(globalThis as unknown as Probe).levels, null, { timeout: 12_000 });
  const levels = await page.evaluate(() => (globalThis as unknown as Probe).levels);
  const report = JSON.stringify(levels);
  expect(levels.idle, report).toBeGreaterThan(0.001);
  expect(levels.clean, report).toBeLessThan(0.0001);
  expect(levels.attack, report).toBeGreaterThan(0.001);
  expect(levels.gap, report).toBeLessThan(0.0001);
});
