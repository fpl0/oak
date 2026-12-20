import type { AudioPlan } from "@oak/drills";
import type { OakStrudel } from "@oak/strudel";
import type { Page } from "@playwright/test";
import { expect, setCode, stepIs, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

type Capture = { __oakStrudel: OakStrudel; heard: AudioPlan[]; starts: number[] };
test.afterAll(async ({ request }) => reseedFresh(request));

// Wrap the real player after the first press unlocks it. Keep playback audible.
async function capture(page: Page) {
  await page.evaluate(() => {
    const w = globalThis as unknown as Capture;
    const oak = w.__oakStrudel;
    const original = oak.playEvents.bind(oak);
    w.heard = [];
    w.starts = [];
    oak.playEvents = (plan, opts) => {
      w.heard.push(plan);
      const handle = original(plan, opts);
      w.starts.push(handle.startTime);
      return handle;
    };
  });
}

async function replay(page: Page) {
  const play = page.getByTestId("play-stimulus");
  await play.click();
  await expect(play).toHaveText("Stop");
  await play.click();
  await capture(page);
  await play.click();
  await expect(play).toHaveText("Stop");
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Capture).__oakStrudel.master.level().rms))
    .toBeGreaterThan(0.001);
  return play;
}

async function sourceTracks(page: Page, bars: number) {
  const play = page.getByTestId("play-source");
  await play.click();
  await expect(play).toHaveAttribute("data-playing", "1");
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Capture).__oakStrudel.master.level().rms))
    .toBeGreaterThan(0.001);
  const tracks = await page.evaluate(
    (to) =>
      [
        ...new Set((globalThis as unknown as Capture).__oakStrudel.transport.haps(0, to).map((e) => e.track)),
      ].sort(),
    bars,
  );
  await play.click();
  return tracks;
}

test("the bass recording keeps the lower fifth and offers an optional comparison only after credit", async ({
  page,
}) => {
  await seed(page, "after GYM.04");
  await page.goto("/learn/U08.L05?step=S2");
  await stepIs(page, "S2");
  const pair = page.getByTestId("bass-motion");
  await expect(pair).toHaveCount(0);
  await expect(page.getByTestId("source-revealed")).toHaveCount(0);
  expect(await sourceTracks(page, 4)).toEqual(["bass", "chords"]);
  await page.getByTestId("hear-part").click();
  expect(await sourceTracks(page, 4)).toEqual(["bass"]);
  await capture(page);
  const line = (bass: string) => `setcpm(96/4)

chords: n("[0,2,4]").add(n("<0 3 5 4>")).scale("C3:major").s("piano")
bass: n("<${bass}>").scale("C2:major").s("ebass").lpf(600)`;
  await setCode(page, line("[0 ~ 0 ~] [3 ~ 7 ~] [-2 ~ 2 ~] [-3 ~ 1 ~]"));
  await page.getByTestId("check").click();
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "fail");
  await expect(pair).toHaveCount(0);
  await setCode(page, line("[0 ~ 4 ~] [3 ~ 7 ~] [-2 ~ 2 ~] [-3 ~ 1 ~]"));
  await page.getByTestId("check").click();
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "pass");
  await expect(pair).toContainText("rises 7 half steps");
  await expect(pair).toContainText("falls 5 half steps");
  await expect(page.getByTestId("continue")).toBeEnabled();
  await pair.getByRole("button").click();
  await expect(pair.getByRole("status")).toHaveText("Your answer");
  const heard = await page.evaluate(() =>
    (globalThis as unknown as Capture).heard.at(-1)?.events.map((e) => e.value.note),
  );
  expect(heard).toEqual([36, 43, 36, 31]);
  await expect(pair.getByRole("status")).toHaveText("Target");
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Capture).__oakStrudel.master.level().rms))
    .toBeGreaterThan(0.001);
  await pair.getByRole("button", { name: "Stop comparison" }).click();
  await expect(pair.getByRole("status")).toBeEmpty();
  await expect(page.getByTestId("continue")).toBeEnabled();
});

test("the ballad includes tenor and keys and accepts one register for the entire bass", async ({ page }) => {
  await seed(page, "after U17.L03");
  await page.goto("/learn/U17.L04?step=S5");
  await stepIs(page, "S5");
  await expect(page.getByTestId("by-ear")).toContainText("whole line");
  expect(await sourceTracks(page, 6)).toEqual(["bass", "chords", "mel"]);
  await page.getByTestId("hear-part").click();
  expect(await sourceTracks(page, 6)).toEqual(["bass"]);
  const bass = (line: string, register: number) =>
    `setcpm(72/4)\n\nbass: n("<${line}>").scale("<Db${register}:major!2 D${register}:major!4>").s("upright")`;
  await setCode(page, bass("[1 11] 0 [8 4] 7 [5 8] 4", 2));
  await page.getByTestId("check-part").click();
  const verdict = page.getByTestId("part-verdict");
  await expect(verdict).toHaveAttribute("data-status", "fail");
  await expect(verdict).toContainText(/bars? 1/i);
  await expect(verdict).not.toContainText("[1 4]");
  const again = page.getByTestId("listen-again");
  await expect(again).toHaveText("Listen to bar 1");
  await again.click();
  await expect(page.getByTestId("play-source")).toHaveAttribute("data-playing", "1");
  await page.getByTestId("play-source").click();
  await expect(page.getByTestId("source-revealed")).toHaveCount(0);
  await expect(page.getByTestId("check")).toBeDisabled();
  await setCode(page, bass("[1 4] 0 [1 4] 0 [5 1] 4", 3));
  await page.getByTestId("check-part").click();
  await expect(verdict).toHaveAttribute("data-status", "pass");
  await page.getByTestId("check").click();
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "pass");
  await expect(page.getByTestId("source-revealed")).toBeVisible();
  await expect(page.getByTestId("continue")).toBeEnabled();
});

test("the first swing comparison has equal-length cards and isolates each version’s hats after answering", async ({
  page,
}) => {
  await seed(page, "after U01.L08");
  await page.goto("/learn/U01.L09?step=S5");
  await stepIs(page, "S5");
  const solos = page.getByTestId("hear-alone");
  await expect(page.getByTestId("editor-root")).toBeHidden();
  await expect(solos).toHaveCount(0);
  await expect(page.getByTestId("play-stimulus")).toHaveCount(0);
  for (const [card, offbeat] of [
    ["A", 1 / 8],
    ["B", 1 / 6],
  ] as const) {
    const play = page.getByRole("button", { name: `Play Card ${card}`, exact: true });
    await expect(play).toHaveAttribute("data-audio-bars", "2");
    await play.click();
    await expect
      .poll(() =>
        page.evaluate(() => (globalThis as unknown as Capture).__oakStrudel?.master.level().rms ?? 0),
      )
      .toBeGreaterThan(0.001);
    const hats = await page.evaluate(() =>
      (globalThis as unknown as Capture).__oakStrudel.transport
        .haps(0, 3)
        .filter((e) => e.track === "hats")
        .map((e) => e.begin),
    );
    expect(hats).toHaveLength(16);
    expect(hats[1]).toBeCloseTo(offbeat);
    await page.getByRole("button", { name: `Stop Card ${card}`, exact: true }).click();
  }
  await capture(page);
  await page.locator('[data-option="a"]').click();
  await page.getByTestId("check").click();
  await expect(solos).toHaveText(["Card A · The hats alone", "Card B · The hats alone"]);
  for (const [i, offbeat] of [
    [0, 1 / 8],
    [1, 1 / 6],
  ] as const) {
    await solos.nth(i).click();
    await expect.poll(() => page.evaluate(() => (globalThis as unknown as Capture).heard.length)).toBe(i + 1);
    const plan = await page.evaluate(() => (globalThis as unknown as Capture).heard.at(-1));
    expect(plan?.events).toHaveLength(16);
    expect(plan?.events.every((e) => e.value.s === "hh" && e.value.bank === "LinnDrum")).toBe(true);
    expect(plan?.durationSec).toBeCloseTo(5);
    expect(plan?.events[1]?.at).toBeCloseTo(offbeat * 2.5);
  }
  await solos.last().click();
});

test("the funk tapping groove keeps ghost strokes and the full snare on different velocity layers", async ({
  page,
}) => {
  await page.goto("/learn/R1.L03?preview=true&step=S2");
  await stepIs(page, "S2");
  const phase = page.getByTestId("tap-phase");
  await phase.click();
  await page.waitForFunction(() => !!(globalThis as unknown as Capture).__oakStrudel);
  await capture(page);
  await page.getByRole("button", { name: "Start tapping" }).click();
  await expect(phase).toContainText("Tap now", { timeout: 15000 });
  const plan = await page.evaluate(() => (globalThis as unknown as Capture).heard.at(-1));
  const snare = plan?.events.filter((e) => e.value.s === "sd");
  expect(snare).toHaveLength(24);
  expect(snare?.slice(0, 6).map((e) => e.value.velocity)).toEqual([1, 0.3, 0.3, 0.3, 1, 0.3]);
  expect(snare?.every((e) => e.value.gain === 0.8)).toBe(true);
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Capture).__oakStrudel.master.level().rms))
    .toBeGreaterThan(0.001);
});

test("the pad’s filter moves in the unlabelled mix and in the learner’s isolated replay", async ({
  page,
}) => {
  await seed(page, "after A1.L05");
  await page.goto("/learn/A1.L06?step=S6");
  await stepIs(page, "S6");
  const solo = page.getByTestId("hear-alone");
  await expect(solo).toHaveCount(0);
  const play = await replay(page);
  const pad = () =>
    page.evaluate(() =>
      (globalThis as unknown as Capture).heard
        .at(-1)
        ?.events.filter((e) => e.value.s === "sawtooth")
        .map((e) => e.value),
    );
  const full = await pad();
  expect(full?.map((e) => e.note)).toEqual([60, 64, 67, 60, 64, 67]);
  expect(full?.every((e) => e.cutoff === 700 && e.lprate === 1 && e.lpdepth === 0.8)).toBe(true);
  await play.click();
  await page.locator('[data-option="pitch"]').click();
  await page.getByTestId("check").click();
  await expect(solo).toHaveText("The pad alone");
  await solo.click();
  await expect(solo).toHaveText("Stop");
  expect(await pad()).toEqual(full);
  expect(await page.evaluate(() => (globalThis as unknown as Capture).heard.at(-1)?.events.length)).toBe(6);
  // Compare the upper harmonics with the fundamental band in the actual solo.
  const sweep = await page.evaluate(async () => {
    const w = globalThis as unknown as Capture;
    const analyser = w.__oakStrudel.master.analyser;
    const data = new Float32Array(analyser.frequencyBinCount);
    const strength = (lo: number, hi: number) => {
      const bin = (hz: number) => Math.round((hz * analyser.fftSize) / analyser.context.sampleRate);
      return Math.max(...data.slice(bin(lo), bin(hi)));
    };
    const at = w.starts.at(-1) as number;
    const values: number[] = [];
    while (analyser.context.currentTime - at < 3.6) {
      await new Promise((resolve) => setTimeout(resolve, 35));
      analyser.getFloatFrequencyData(data);
      if (analyser.context.currentTime - at > 0.55 && strength(210, 430) > -70)
        values.push(strength(950, 1800) - strength(210, 430));
    }
    return Math.max(...values) - Math.min(...values);
  });
  expect(sweep).toBeGreaterThan(3);
  await solo.click();
});

test("the second bar actually swaps the middle beats of the sample", async ({ page }) => {
  await seed(page, "A2.L04 next");
  await page.goto("/learn/A2.L04?step=S5");
  await stepIs(page, "S5");
  const label = page.getByTestId("count-in-label");
  const slow = page.getByTestId("slow-stimulus");
  await expect(label).toHaveText("4 clicks before bar 1");
  await expect(slow).toHaveCount(0);
  const play = await replay(page);
  await expect(label).toHaveText("Count-in");
  const cuts = await page.evaluate(() =>
    (globalThis as unknown as Capture).heard
      .flatMap((p) => p.events)
      .filter((e) => e.value.s === "brk")
      .map(({ value: v }) => [v.begin, v.end]),
  );
  expect(cuts).toEqual([0, 1, 2, 3, 0, 2, 1, 3].map((i) => [i / 4, (i + 1) / 4]));
  await expect(label).toHaveText("Bar 1");
  await expect(label).toHaveText("Bar 2");
  await play.click();
  await page.locator('[data-option="recorded"]').click();
  await page.getByTestId("check").click();
  await expect(slow).toHaveText("Play at 75%");
  await slow.click();
  await expect(label).toHaveText("Count-in");
  const plan = await page.evaluate(() => (globalThis as unknown as Capture).heard.at(-1));
  expect(plan?.events.filter((e) => e.value.s === "rim")).toHaveLength(4);
  expect(plan?.durationSec).toBeCloseTo(10);
  const drums = plan?.events.filter((e) => e.value.s === "brk");
  expect(drums?.every((e) => e.value.speed === 0.75)).toBe(true);
  expect(drums?.map((e) => [e.value.begin, e.value.end])).toEqual(cuts);
  await expect(label).toHaveText("Bar 1");
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Capture).__oakStrudel.master.level().rms))
    .toBeGreaterThan(0.001);
  await play.click();
  await expect(label).toHaveText("4 clicks before bar 1");
});

test("Once keeps the first full bar separate from the pickup even after changing speed", async ({ page }) => {
  await seed(page, "after U10.L08");
  await page.goto("/learn/U10.L09?step=S2");
  await stepIs(page, "S2");
  const play = page.getByTestId("play-source");
  const loop = page.getByTestId("loop-source");
  await page.getByTestId("loop-bar-1").click();
  await loop.click();
  await expect(loop).toHaveText("Once");
  await play.click();
  await expect(play).toHaveAttribute("data-playing", "1");
  const notes = () =>
    page.evaluate(() =>
      (globalThis as unknown as Capture).__oakStrudel.transport
        .haps(0, 3)
        .filter((e) => e.track === "mel")
        .map((e) => e.begin),
    );
  expect(await notes()).toEqual([0, 0.25, 0.5, 0.75]);
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Capture).__oakStrudel.master.level().rms))
    .toBeGreaterThan(0.001);
  await page.getByTestId("rate-0.75").click();
  expect(await notes()).toEqual([0, 0.25, 0.5, 0.75]);
  await expect(play).toHaveAttribute("data-playing", "0", { timeout: 8000 });
  await page.getByTestId("loop-bar-0").click();
  await play.click();
  await expect(play).toHaveAttribute("data-playing", "1");
  expect(await notes()).toEqual([0.75]);
  await loop.click();
  expect(await notes()).toEqual([0.75, 1.75, 2.75]);
  await loop.click();
  expect(await notes()).toEqual([0.75]);
  await play.click();
});
