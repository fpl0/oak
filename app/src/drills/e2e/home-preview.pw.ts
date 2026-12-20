import type { FamilyId } from "@oak/api";
import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";
import { DAY, fixturePlan, warmItem } from "../../session/fixtures.ts";

type WithAudio = { __oakStrudel: OakStrudel };

async function open(page: Page) {
  const { warmup } = fixturePlan();
  const familyId = "fam.deg.tonic" as FamilyId;
  warmup.items = [warmItem(`${DAY}:w:0`, { kind: "anchor", familyId, rated: false })];
  await page.routeWebSocket(/.*/, () => {});
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => route.fulfill({ json: warmup }));
  await page.goto("/practice/review");
  const buttons = page.locator("[data-audio-bars]");
  await expect(buttons).toHaveCount(3, { timeout: 30_000 });
  return buttons;
}

test("Find home plays three separated preview notes at 850 ms intervals", async ({ page }) => {
  const buttons = await open(page);
  await expect(buttons.first()).toBeDisabled();
  await expect(buttons.first()).toBeEnabled({ timeout: 30_000 });
  const notes = await buttons.evaluateAll(async (nodes) => {
    const oak = (globalThis as unknown as WithAudio).__oakStrudel;
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const { preload, playEvents } = oak;
    const warmed = new Set<number | string>();
    const heard = new Set<number | string>();
    oak.preload = async (spec) => {
      const report = await preload(spec);
      for (const sound of spec.sounds) for (const note of sound.notes ?? []) warmed.add(note);
      return report;
    };
    oak.playEvents = (plan, opts) => {
      const note = plan.events[0]?.value.note;
      if (note !== undefined && warmed.has(note)) heard.add(note);
      return playEvents(plan, opts);
    };
    const results = [];
    for (const button of nodes as HTMLButtonElement[]) {
      const start = performance.now();
      button.click();
      let peak = 0;
      let showingStop = false;
      while (performance.now() - start < 800) {
        peak = Math.max(peak, oak.master.level().rms);
        showingStop ||= button.getAttribute("aria-label")?.startsWith("Stop ") ?? false;
        await wait(20);
      }
      results.push({ peak, showingStop, tail: oak.master.level().rms });
      await wait(850 - (performance.now() - start));
    }
    return { results, warmedAndPlayed: heard.size };
  });
  expect(notes.warmedAndPlayed).toBe(3);
  for (const { peak, showingStop, tail } of notes.results) {
    expect(peak).toBeGreaterThan(0.002);
    expect(showingStop).toBe(true);
    expect(tail).toBeLessThan(0.0001);
  }
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
});

test("keyboard previews stop or switch without picking, grading or masking a replay", async ({ page }) => {
  const buttons = await open(page);
  const first = buttons.nth(0);
  const second = buttons.nth(1);
  const active = page.locator('[data-audio-bars][aria-pressed="true"]');
  const peak = () =>
    page.evaluate(() => (globalThis as unknown as WithAudio).__oakStrudel.master.level().peak);
  await expect(first).toBeEnabled({ timeout: 30_000 });
  await page.getByRole("radio").first().press("Shift+Digit1");
  await expect(first).toHaveAccessibleName(/^Stop /);
  await expect.poll(peak, { intervals: [20] }).toBeGreaterThan(0.001);
  await page.keyboard.press("Shift+Digit2");
  await expect(first).toHaveAccessibleName(/^Play /);
  await expect(second).toHaveAccessibleName(/^Stop /);
  await expect(active).toHaveCount(1);
  // Sample past the first attack and short master fade, so the first note cannot mask a dropped second one.
  await page.waitForTimeout(170);
  await expect.poll(peak, { intervals: [20] }).toBeGreaterThan(0.001);
  await second.press("Enter");
  await expect(active).toHaveCount(0);
  await expect.poll(peak, { intervals: [20], timeout: 300 }).toBeLessThan(0.0001);
  await second.press("Space");
  await expect(second).toHaveAccessibleName(/^Stop /);
  await page.keyboard.press("r");
  await expect(first).toBeDisabled();
  await expect(active).toHaveCount(0);
  await page.getByRole("radio").first().press("Shift+Digit2");
  await expect(active).toHaveCount(0);
  await expect(first).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await first.click();
  await expect(first).toHaveAccessibleName(/^Stop /);
  await page.keyboard.press("1");
  await expect(active).toHaveCount(0);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(1);
  await expect(first).toBeEnabled();
  await first.press("Enter");
  await expect(first).toHaveAccessibleName(/^Stop /);
  await page.keyboard.press("Control+.");
  await expect(active).toHaveCount(0);
});

test("Stop cancels loading and an unavailable or silent preview can be retried", async ({ page }) => {
  const buttons = await open(page);
  const first = buttons.first();
  await expect(first).toBeEnabled({ timeout: 30_000 });
  const notice = page.getByText("This clip couldn’t play.", { exact: false });
  await page.evaluate(() => {
    const oak = (globalThis as unknown as WithAudio).__oakStrudel;
    const preload = oak.preload;
    oak.preload = async (...args) => {
      oak.preload = preload;
      const report = await preload(...args);
      await new Promise((resolve) => setTimeout(resolve, 600));
      return report;
    };
  });
  await first.click();
  await expect(first).toHaveAccessibleName(/^Stop /);
  await page.keyboard.press("Control+.");
  await expect(first).toHaveAccessibleName(/^Play /);
  await page.waitForTimeout(1000);
  expect(
    await page.evaluate(() => (globalThis as unknown as WithAudio).__oakStrudel.master.level().peak),
  ).toBeLessThan(0.0001);
  await expect(notice).toHaveCount(0);
  await page.evaluate(() => {
    const oak = (globalThis as unknown as WithAudio).__oakStrudel;
    const unlock = oak.unlock;
    oak.unlock = async () => {
      oak.unlock = unlock;
      return false;
    };
  });
  await first.click();
  await expect(notice).toBeVisible();
  await page.evaluate(() => {
    const oak = (globalThis as unknown as WithAudio).__oakStrudel;
    const preload = oak.preload;
    oak.preload = async () => {
      oak.preload = preload;
      return { missing: ["piano"], warmed: 0, synths: 0, ms: 0 };
    };
  });
  await first.click();
  await expect(notice).toBeVisible();
  await page.evaluate(() => {
    const oak = (globalThis as unknown as WithAudio).__oakStrudel;
    const play = oak.playEvents;
    let remaining = 2;
    oak.playEvents = (plan, opts) => {
      if (--remaining === 0) oak.playEvents = play;
      return play({ ...plan, events: [] }, opts);
    };
  });
  await first.click();
  await expect(first).toHaveAccessibleName(/^Stop /);
  await expect(notice).toBeVisible();
  await first.click();
  await expect(notice).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as WithAudio).__oakStrudel.master.level().rms), {
      intervals: [20],
    })
    .toBeGreaterThan(0.001);
  await expect(first).toHaveAccessibleName(/^Play /);
  await expect(notice).toHaveCount(0);
});
