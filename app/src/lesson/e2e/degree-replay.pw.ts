import type { OakStrudel } from "@oak/strudel";
import type { Page } from "@playwright/test";
import { expect, stepIs, test, trialAnswer, tryAgainIfShown } from "./support.ts";
import { noOverflow, reseedFresh, seed } from "./w3support.ts";

type Probe = { __oakStrudel: OakStrudel; heard: (number | string | undefined)[][] };

function capturePlans(page: Page) {
  return page.evaluate(() => {
    const w = globalThis as unknown as Probe;
    const oak = w.__oakStrudel;
    const original = oak.playEvents.bind(oak);
    w.heard = [];
    oak.playEvents = (plan, opts) => {
      w.heard.push(plan.events.map((e) => e.value.note));
      return original(plan, opts);
    };
  });
}

test.afterAll(async ({ request }) => reseedFresh(request));

test("a fresh degree dictation keeps comparisons locked until Check and plays the submitted line before the target", async ({
  page,
}, info) => {
  await seed(page, "after U03.L09");
  await page.goto("/learn/U03.L10?step=S2");
  await stepIs(page, "S2");
  const fresh = async (number: number) => {
    const next = page.getByTestId("ear-next");
    await expect(next).toBeEnabled();
    const response = page.waitForResponse(
      (r) => r.url().endsWith("/lessons/U03.L10/steps/S2/series") && r.ok(),
    );
    await next.click();
    await response;
    await expect(page.getByTestId("check")).toBeDisabled();
    await expect(page.getByTestId("ear-after")).toHaveCount(0);
    await expect(page.getByTestId("ear-progress")).toHaveAttribute("data-number", String(number));
  };
  await expect(page.getByTestId("check")).toBeDisabled();
  await expect(page.getByTestId("ear-after")).toHaveCount(0);
  await expect(page.getByTestId("ear-progress")).toHaveAttribute("data-number", "1");
  const expected = (await trialAnswer(page))?.degrees?.map(Number) ?? [];
  expect(expected.length).toBeGreaterThan(1);
  const delta = Math.max(...expected) < 5 ? 1 : -1;
  const submitted = expected.map((x) => x + delta);
  const play = page.getByTestId("play-stimulus");
  await play.click();
  await expect(play).toHaveText("Stop");
  await expect(play).toHaveText("Play again");
  const pick = async (values: number[]) => {
    for (const n of values) await page.locator(`[data-degree="${n}"]`).first().click();
  };
  await pick(submitted);
  await expect(page.getByTestId("ear-after")).toHaveCount(0);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "fail");
  await expect(page.getByTestId("step-feedback")).not.toContainText("That was");
  await expect(page.getByTestId("step-feedback")).not.toContainText("Listen to both");
  const box = page.getByTestId("ear-after");
  await expect(page.getByText("clear last")).not.toBeVisible();
  await expect(box.getByTestId("hear-yours")).toHaveText("Your answer");
  await expect(box.getByTestId("hear-compare")).toHaveText("Yours, then target");
  await expect
    .poll(() =>
      page.getByTestId("step-feedback").evaluate((el) => {
        const { left, bottom } = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(left + 3, bottom - 5));
      }),
    )
    .toBe(true);
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath("checked.png") });
  // Record notes on the real adapter without replacing the audio. Check
  // the master meter on each half, not just the pressed button state.
  await capturePlans(page);
  const sounding = async () =>
    expect
      .poll(() => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.master.level().rms), {
        intervals: [45],
        timeout: 3000,
      })
      .toBeGreaterThan(0.001);
  const replay = async (id: string) => {
    const b = box.getByTestId(id);
    await b.click();
    await expect(b).toHaveAttribute("aria-pressed", "true");
    if (id === "hear-compare") {
      await expect(box.getByRole("status")).toHaveText("Your answer");
      await sounding();
      await expect(box.getByRole("status")).toHaveText("Target");
      await sounding();
    }
    await expect(b).toHaveAttribute("aria-pressed", "false");
  };
  await replay("hear-yours");
  await expect(page.getByTestId("stimulus")).toContainText("3 plays included");
  await replay("hear-alone");
  await replay("hear-compare");
  await expect(page.getByTestId("stimulus")).toContainText("1 play included");
  const [mine, source, comparison] = await page.evaluate(() => (globalThis as unknown as Probe).heard);
  const pitches = [0, 2, 4, 5, 7];
  const tonic = Number(source?.[0]) - Number(pitches[Number(expected[0]) - 1]);
  const notes = (xs: number[]) => xs.map((n) => tonic + Number(pitches[n - 1]));
  expect(mine).toEqual(notes(submitted));
  expect(source).toEqual(notes(expected));
  expect(comparison).toEqual([...notes(submitted), ...notes(expected)]);
  await box.getByTestId("hear-compare").focus();
  await page.keyboard.press("Space");
  await expect(box.getByTestId("hear-compare")).toHaveText("Stop");
  await tryAgainIfShown(page);
  await expect(box).toHaveCount(0);
  await expect(page.getByTestId("stimulus")).toContainText("1 play included");
  await fresh(2);
});

test("authored bass comparison plays every repeated attack with no guitar", async ({ page }) => {
  await seed(page, "after U03.L09");
  await page.goto("/learn/U15.L05?preview=true&step=S6");
  await stepIs(page, "S6");
  const play = page.getByTestId("play-stimulus");
  await play.click();
  await expect(play).toHaveText("Stop");
  await play.click();
  await capturePlans(page);
  for (const n of [1, 3, 6, 4, 5, 1]) await page.locator(`[data-degree="${n}"]`).first().click();
  await expect(page.getByTestId("ear-after")).toHaveCount(0);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "fail");
  const box = page.getByTestId("ear-after");
  await expect(box.getByTestId("hear-alone")).toHaveText("The bass alone");
  await box.getByTestId("hear-compare").click();
  await expect(box.getByRole("status")).toHaveText("Your answer");
  const [comparison] = await page.evaluate(() => (globalThis as unknown as Probe).heard);
  const hits = (xs: number[]) => xs.flatMap((n) => [n, n]);
  expect(comparison).toEqual(hits([36, 40, 45, 41, 43, 36, 36, 40, 45, 38, 43, 36]));
  await box.getByTestId("hear-compare").click();
  await expect(box.getByRole("status")).toHaveText("");
});

test("Solfège offers an audible path home only after grading a note", async ({ page }) => {
  await seed(page, "after U03.L07");
  await page.goto("/learn/U03.L08?step=S5");
  await stepIs(page, "S5");
  const home = page.getByTestId("hear-way-home");
  const play = page.getByTestId("play-stimulus");
  const choice = (await trialAnswer(page))?.degrees?.[0];
  expect(choice).toBeTruthy();
  await play.click();
  await expect(play).toHaveText("Play again", { timeout: 14000 });
  await page
    .locator(`[data-degree="${choice === "1" ? "2" : "1"}"]`)
    .first()
    .click();
  await expect(home).toHaveCount(0);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("step-feedback")).toContainText("Hear the way home");
  await expect(home).toHaveText("Hear the way home");
  await capturePlans(page);
  await home.focus();
  await page.keyboard.press("Enter");
  await expect(home).toHaveText("Stop");
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.master.level().rms), {
      intervals: [20],
    })
    .toBeGreaterThan(0.001);
  await expect(home).toHaveText("Hear the way home");
  await expect(page.getByTestId("ear-progress")).toContainText("0 of 1 right on the first try");
  await page.getByTestId("ear-next").click();
  await expect(home).toHaveCount(0);
  await noOverflow(page);
});

for (const descending of [false, true]) {
  test(`${descending ? "Back to home" : "From home"} lets the learner count both ends after grading and clears that aid on a new question`, async ({
    page,
  }) => {
    await seed(page, descending ? "after U03.CP" : "after U03.L11");
    await page.goto(descending ? "/learn/U04.L02?step=S6" : "/learn/U04.L01?step=S5");
    await stepIs(page, descending ? "S6" : "S5");
    const walk = page.getByTestId("hear-interval-walk");
    const play = page.getByTestId("play-stimulus");
    const degree = (await trialAnswer(page))?.degrees?.[descending ? 0 : 1];
    expect(degree).toBeTruthy();
    await play.click();
    await expect(play).toHaveText("Play again", { timeout: 14000 });
    const pair = ["1", degree === "5" ? "1" : "5"];
    for (const d of descending ? pair.reverse() : pair)
      await page.locator(`[data-degree="${d}"]`).first().click();
    await expect(walk).toHaveCount(0);
    await page.getByTestId("check").click();
    await expect(page.getByTestId("step-feedback")).toContainText("Hear the steps between");
    await capturePlans(page);
    await walk.focus();
    await page.keyboard.press("Enter");
    await expect(walk).toHaveText("Stop");
    await expect
      .poll(() => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.master.level().rms), {
        intervals: [20],
      })
      .toBeGreaterThan(0.001);
    const values = await page.evaluate(() => (globalThis as unknown as Probe).heard.at(-1));
    expect(values).toHaveLength(degree === "1" ? 8 : Number(degree));
    expect(Number(values?.[0]) > Number(values?.at(-1))).toBe(descending);
    await walk.click();
    await expect(walk).toHaveText("Hear the steps between");
    await expect(page.getByTestId("ear-progress")).toContainText("0 of 1 right on the first try");
    await page.getByTestId("ear-next").click();
    await expect(walk).toHaveCount(0);
    await noOverflow(page);
  });
}

test("Two at once separates the actual pair after grading only, then clears the replay", async ({ page }) => {
  await seed(page, "U04.CP due");
  await page.goto("/learn/U04.L03?step=S5");
  await stepIs(page, "S5");
  const demo = page.getByRole("button", { name: "Hear the example", exact: true });
  const plays = page.getByTestId("stimulus");
  const allowance = (await plays.textContent()) ?? "";
  expect(allowance).toContain("Play");
  await demo.click({ timeout: 5000 });
  await expect(page.locator('[data-example="two-voices"]')).toHaveText("Stop");
  // MDX examples play twice. Four bars at 84 BPM take 11.43 seconds.
  await expect(demo).toBeVisible({ timeout: 16500 });
  await expect(plays).toHaveText(allowance);
  await page.getByTestId("new-series").click();
  const walk = page.getByTestId("hear-interval-walk");
  const play = page.getByTestId("play-stimulus");
  await expect(page.getByTestId("check")).toBeDisabled();
  const pair = (await trialAnswer(page))?.degrees;
  if (pair?.length !== 2) throw Error("missing harmonic pair");
  await play.click();
  await expect(play).toHaveText("Play again", { timeout: 14000 });
  for (const d of pair)
    await page
      .locator(`[data-degree="${d === "1" ? "5" : "1"}"]`)
      .first()
      .click();
  await expect(walk).toHaveCount(0);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("step-feedback")).toContainText("Hear each down to do");
  await expect(walk).toHaveText("Hear each down to do");
  await capturePlans(page);
  await walk.click();
  await expect(walk).toHaveText("Stop");
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.master.level().rms), {
      intervals: [20],
    })
    .toBeGreaterThan(0.001);
  const values = await page.evaluate(() => (globalThis as unknown as Probe).heard.at(-1));
  expect(values).toHaveLength(Number(pair[0]) + Number(pair[1]));
  expect(Number(values?.[0])).toBeLessThan(Number(values?.[Number(pair[0])]));
  await page.getByTestId("new-series").click();
  await expect(walk).toHaveCount(0);
  await noOverflow(page);
});

test("a missed triad can be broken into notes and compared with the submitted chord after Check", async ({
  page,
}) => {
  await seed(page, "after U04.CP");
  await page.goto("/learn/U05.L02?step=S5");
  await stepIs(page, "S5");
  const box = page.getByTestId("ear-after");
  const quality = (await trialAnswer(page))?.qualities?.[0];
  expect(["maj", "min"]).toContain(quality);
  const play = page.getByTestId("play-stimulus");
  await play.click();
  await expect(play).toHaveText("Play again");
  const picked = quality === "maj" ? "min" : "maj";
  await page.locator(`[data-quality="${picked}"]`).click();
  await expect(box).toHaveCount(0);
  await page.getByTestId("check").click();
  await expect(box.getByTestId("hear-alone")).toHaveText("Hear each note");
  await expect(page.getByTestId("step-feedback")).toContainText("first two notes");
  await capturePlans(page);
  await box.getByTestId("hear-alone").click();
  await expect(box.getByTestId("hear-alone")).toHaveText("Hear each note");
  await box.getByRole("button", { name: "Your chord, then target" }).click();
  await expect(box.getByRole("status")).toHaveText("Your answer");
  await expect(box.getByRole("status")).toHaveText("Target");
  const [chord, pair] = await page.evaluate(() => (globalThis as unknown as Probe).heard);
  expect(chord).toHaveLength(4);
  expect(Number(chord?.[3]) - Number(chord?.[0])).toBe(12);
  expect(pair?.slice(4)).toEqual(chord);
  expect(pair?.[3]).toBe(chord?.[3]);
  expect(pair?.[0]).toBe(chord?.[0]);
  expect(pair?.[2]).toBe(chord?.[2]);
  expect(Number(pair?.[1]) - Number(chord?.[1])).toBe(picked === "maj" ? 1 : -1);
  await page.getByRole("button", { name: /^Try again/ }).click();
  await expect(box).toHaveCount(0);
  await page.locator(`[data-quality="${quality}"]`).click();
  await page.getByTestId("check").click();
  await box
    .getByRole("button", { name: quality === "maj" ? "Minor, then major" : "Major, then minor" })
    .click();
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as Probe).heard[2])).toEqual(pair);
  await page.getByRole("button", { name: "Next question" }).click();
  await expect(box).toHaveCount(0);
});

test("Four colours compares a fifth to the actual span only after an attempt", async ({ page }) => {
  await seed(page, "after U05.L02");
  await page.goto("/learn/U05.L03?step=S5");
  await stepIs(page, "S5");
  const box = page.getByTestId("ear-after");
  const listen = box.getByRole("button", { name: "Compare the 5th" });
  const play = page.getByTestId("play-stimulus");
  const target = (await trialAnswer(page))?.qualities?.[0] ?? "";
  await play.click();
  await expect(play).toHaveText("Play again");
  const wrong = target === "maj" ? "dim" : "maj";
  await page.locator(`[data-quality="${wrong}"]`).click();
  await expect(listen).toHaveCount(0);
  await page.getByTestId("check").click();
  await expect(listen).toBeVisible();
  await capturePlans(page);
  await listen.focus();
  await page.keyboard.press("Enter");
  await expect(box.getByRole("status")).toHaveText("Perfect 5th");
  await expect(box.getByRole("status")).toHaveText("From this chord");
  const [first, reference, lower, upper] = (
    await page.evaluate(() => (globalThis as unknown as Probe).heard[0] ?? [])
  ).map(Number);
  expect(Number(reference) - Number(first)).toBe(7);
  expect(first).toBe(lower);
  expect(Number(upper) - Number(lower)).toBe(target === "dim" ? 6 : target === "aug" ? 8 : 7);
  await page.getByRole("button", { name: /^Try again/ }).click();
  await expect(box).toHaveCount(0);
  await page.locator(`[data-quality="${target}"]`).click();
  await page.getByTestId("check").click();
  await expect(listen).toBeVisible();
});
