import type { OakStrudel } from "@oak/strudel";
import { completeLessons, expect, stepIs, test, trialAnswer } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));
test.beforeEach(async ({ page }) => {
  await seed(page, "after U05.L04");
  // The added Chord Names lesson now sits between the seed and Inversions.
  completeLessons(["U05.L09"]);
});

test("the bass comparison explains both completed loops while the code stays hidden", async ({ page }) => {
  await page.goto("/learn/U05.L05?step=S1");
  await stepIs(page, "S1");
  const explanation = page.getByTestId("on-pass");
  const status = page.getByTestId("listen-progress");
  await expect(explanation).toHaveCount(0);
  await page.getByRole("button", { name: /^Play Loop 2,/ }).click();
  await expect(status).toContainText("1 of 2 heard", { timeout: 23000 });
  await expect(explanation).toHaveCount(0);
  await page.getByRole("button", { name: /^Play Loop 1,/ }).click();
  await expect(status).toContainText("Both heard", { timeout: 23000 });
  await expect(page.getByTestId("editor-root")).toBeHidden();
  await expect(explanation).toContainText("Loop 1 walks down by step");
  await expect(explanation).toContainText("Loop 2 leaps down");
  await page.getByRole("button", { name: "Show Strudel" }).click();
  await expect(explanation).toHaveCount(1);
});

type Probe = { __oakStrudel: OakStrudel; heard: number[][] };
test("an inversion miss unlocks only the actual low note and upper pair, then retry hides the controls", async ({
  page,
}) => {
  await page.goto("/learn/U05.L05?step=S5");
  await stepIs(page, "S5");
  const box = page.getByTestId("ear-after");
  const target = (await trialAnswer(page))?.choice?.[0];
  expect(["root", "first"]).toContain(target);
  const play = page.getByTestId("play-stimulus");
  await play.click();
  await expect(play).toHaveText("Play again");
  await page.locator(`[data-option="${target === "root" ? "first" : "root"}"]`).click({ timeout: 5000 });
  await expect(box).toHaveCount(0);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("step-feedback")).toContainText("Upper gap");
  await page.evaluate(() => {
    const state = globalThis as unknown as Probe;
    state.heard = [];
    const oak = state.__oakStrudel;
    const play = oak.playEvents.bind(oak);
    oak.playEvents = (plan, opts) => {
      state.heard.push(plan.events.map((e) => Number(e.value.note)));
      return play(plan, opts);
    };
  });
  for (const name of ["Low to high", "Lowest note", "Upper gap"]) {
    const control = box.getByRole("button", { name, exact: true });
    await control.press("Enter");
    await expect
      .poll(() => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.master.level().rms), {
        timeout: 1700,
        intervals: [20],
      })
      .toBeGreaterThan(0.001);
    await expect(control).toBeVisible({ timeout: 4500 });
  }
  const [notes, bass, gap] = await page.evaluate(() => (globalThis as unknown as Probe).heard);
  expect(notes).toHaveLength(3);
  expect(bass).toEqual(notes?.slice(0, 1));
  expect(gap).toEqual(notes?.slice(1, 3));
  expect(target === "root" ? [3, 4] : [5]).toContain(Number(gap?.[1]) - Number(gap?.[0]));
  await box.getByRole("button", { name: "Low to high" }).click();
  await page.getByRole("button", { name: /^Try again/ }).click();
  await expect(box).toHaveCount(0);
});
