import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";

type Probe = { __oakStrudel: OakStrudel; plans: { note: unknown; s: unknown }[][] };

test("step practice pairs the two distances after a choice and hides them on retry", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.addInitScript(() => {
    (window as Window & { __oakDrillOpenAll?: boolean }).__oakDrillOpenAll = true;
  });
  await page.goto("/practice/fam.pit.steps");
  await page.getByTestId("start-set").click({ timeout: 40_000 });
  const compare = page.getByRole("button", { name: /Half step, then whole step/ });
  const pick = page.getByRole("radio").first();
  await expect(pick).toBeEnabled({ timeout: 40_000 });
  await expect(compare).toHaveCount(0);
  await pick.click();
  const feedback = page.getByTestId("trial-feedback");
  await expect(feedback).toBeVisible();
  const correct = (await feedback.getAttribute("data-correct")) === "true";
  await expect(compare).toBeVisible();
  await expect(page.getByRole("button", { name: /Hear the answer/ })).toHaveCount(0);
  await page.evaluate(() => {
    const w = globalThis as unknown as Probe;
    const play = w.__oakStrudel.playEvents.bind(w.__oakStrudel);
    w.plans = [];
    w.__oakStrudel.playEvents = (plan, opts) => {
      w.plans.push(plan.events.map(({ value: { note, s } }) => ({ note, s })));
      return play(plan, opts);
    };
  });
  const stage = page.getByTestId("stage-text");
  await page.keyboard.press("a");
  await expect(stage).toHaveText("Half step");
  await expect(stage).toHaveText("Whole step");
  await page.keyboard.press("r");
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as Probe).plans.length)).toBe(2);
  const [steps, original] = await page.evaluate(() => (globalThis as unknown as Probe).plans);
  const start = Number(original?.[0]?.note);
  const direction = Math.sign(Number(original?.[1]?.note) - start);
  expect(steps?.map((e) => e.note)).toEqual([start, start + direction, start, start + direction * 2]);
  expect(steps?.every((e) => e.s === original?.[0]?.s)).toBe(true);
  await page.getByTestId("result-retry").click();
  await expect(compare).toHaveCount(0);
  await expect(pick).toBeEnabled();
  if (correct) await page.getByRole("radio").last().click();
  else await pick.click();
  await expect(feedback).toHaveAttribute("data-correct", "false");
  await expect(feedback).toContainText("A whole step skips one key");
});
