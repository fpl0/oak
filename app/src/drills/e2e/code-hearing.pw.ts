import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";

type Probe = { __oakStrudel: OakStrudel; plans: { note: unknown; s: unknown; at: number }[][] };

async function open(page: Page, category: string, level: number) {
  await page.routeWebSocket(/.*/, () => {});
  await page.addInitScript(
    ({ level, category }) =>
      Object.assign(globalThis, {
        __oakDrillOpenAll: true,
        __oakDrillForce: { 0: { level, category } },
      }),
    { level, category },
  );
  await page.goto("/practice/fam.code.functions");
  await page.getByTestId("start-set").click({ timeout: 40000 });
  await expect(page.getByTestId("stage-text")).toHaveText("Your turn.", { timeout: 25000 });
  await page.evaluate(() => {
    const w = globalThis as unknown as Probe;
    const play = w.__oakStrudel.playEvents.bind(w.__oakStrudel);
    w.plans = [];
    w.__oakStrudel.playEvents = (plan, opts) => {
      w.plans.push(plan.events.map(({ at, value: { note, s } }) => ({ at, note, s })));
      return play(plan, opts);
    };
  });
}
async function replay(page: Page, key: string) {
  const count = await page.evaluate(() => (globalThis as unknown as Probe).plans.length);
  await page.keyboard.press(key);
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as Probe).plans.length)).toBe(count + 1);
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.master.level().rms), {
      intervals: [30],
    })
    .toBeGreaterThan(0.001);
  return page.evaluate(() => (globalThis as unknown as Probe).plans.at(-1) ?? []);
}
test("scale choices have a neutral reference and a keyboard comparison of the missed bar", async ({
  page,
}) => {
  await open(page, "scale-patterned", 1);
  await expect(page.getByTestId("code-guide")).toContainText("one scale per bar");
  const button = page.getByRole("button", { name: /Your choice, then the target/ });
  await expect(button).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Hear [A-G][b#]?4, then/ })).toBeVisible();
  const cue = await replay(page, "c");
  expect(cue.length).toBeGreaterThanOrEqual(2);
  expect(cue.map((e) => Number(e.note))).toEqual(cue.map((e) => Number(e.note)).sort((a, b) => a - b));
  const stage = page.getByTestId("stage-text");
  await expect(stage).toHaveText("Your turn.");
  const answer = page.getByTestId("trial-feedback");
  await page.keyboard.press("1");
  await expect(answer).toBeVisible();
  if ((await answer.getAttribute("data-correct")) === "true") {
    await page.getByTestId("result-retry").click();
    await expect(page.getByRole("radio").first()).toBeEnabled({ timeout: 16000 });
    await page.keyboard.press("2");
  }
  await expect(answer).toHaveAttribute("data-correct", "false");
  await expect(answer).toContainText(/starts bar [12] (higher|lower)/);
  await expect(answer).toContainText("Press P");
  await expect(button).toBeVisible();
  await expect(page.getByRole("button", { name: /Play at 75%/ })).toBeVisible();
  const compare = await replay(page, "p");
  expect(compare).toHaveLength(8);
  expect(compare[0]?.note).not.toEqual(compare[4]?.note);
  expect(compare.every((e) => e.s === cue[0]?.s)).toBe(true);
  await page.getByTestId("result-retry").click();
  await expect(button).toHaveCount(0);
  await expect(answer).toHaveCount(0);
});

test("a shifted motif has a tick in each bar including the leading rest", async ({ page }) => {
  await open(page, "time-shift", 4);
  await expect(page.getByTestId("code-guide")).toContainText("tick");
  const target = await replay(page, "r");
  const ticks = target.filter((e) => e.s === "rim");
  expect(ticks).toHaveLength(2);
  expect(ticks[0]?.at).toBe(0);
  expect(Number(target.find((e) => e.note)?.at)).toBeCloseTo(Number(ticks[1]?.at) / 6);
});
