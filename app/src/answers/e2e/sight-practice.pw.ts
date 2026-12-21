import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";
import { fakeMicArgs, MIC_FILES } from "./fixtures.ts";

test.use({ launchOptions: { args: fakeMicArgs(MIC_FILES.a4) } });
type Readout = {
  __oakStrudel: OakStrudel;
  plans: { notes: number[]; at: number[]; liveMic: boolean; sound: string }[];
};

async function open(page: Page, query: string) {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`/src/answers/e2e/reading.html${query}`);
  const button = page.getByRole("button", { name: "Sing", exact: true });
  await expect(button).toBeVisible({ timeout: 15000 });
  await page.evaluate(() => {
    const state = globalThis as unknown as Readout;
    const oak = state.__oakStrudel;
    const play = oak.playEvents.bind(oak);
    const acquire = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    let stream: MediaStream | null = null;
    navigator.mediaDevices.getUserMedia = async (opts) => (stream = await acquire(opts));
    state.plans = [];
    oak.playEvents = (plan, opts) => {
      const events = plan.events.filter((e) => typeof e.value.note === "number");
      if (events.length)
        state.plans.push({
          notes: events.map((e) => Number(e.value.note)),
          at: events.map((e) => e.at),
          liveMic: stream?.active ?? false,
          sound: String(events[0]?.value.s),
        });
      return play(plan, opts);
    };
  });
  return {
    button,
    phase: page.getByTestId("sing-phase"),
    plans: () => page.evaluate(() => (globalThis as unknown as Readout).plans),
    level: () => page.evaluate(() => (globalThis as unknown as Readout).__oakStrudel.master.level().rms),
  };
}

for (const scenario of ["lesson", "rest"]) {
  test(`sight ${scenario} reads first, hears one stoppable model after capture and can compare detected pitches`, async ({
    page,
  }) => {
    const { button, phase, plans, level } = await open(page, `?${scenario}`);
    const hear = page.getByRole("button", { name: "Hear it", exact: true });
    await expect(page.locator("figure svg").first()).toBeVisible({ timeout: 8000 });
    await expect(hear).toHaveCount(0);
    await expect.soft(page.getByRole("img", { name: /^Pitch lane/ })).toHaveCount(0, { timeout: 500 });
    await button.click();
    await expect(phase).toContainText("Sing now", { timeout: 13000 });
    await expect.soft(page.getByRole("img", { name: /^Pitch lane/ })).toHaveCount(0, { timeout: 300 });
    await expect.soft(page.getByTestId("sing-needle")).not.toBeVisible({ timeout: 300 });
    expect((await plans()).flatMap((p) => p.notes)).not.toContain(71);
    await expect(phase).toContainText(scenario === "rest" ? "Take recorded." : "Done", { timeout: 8000 });
    await expect(page.getByRole("img", { name: /^Pitch lane/ })).toBeVisible();
    const stop = page.getByRole("button", { name: "Stop", exact: true });
    await expect(stop).toBeVisible({ timeout: 800 });
    const model = () => plans().then((plans) => plans.filter((p) => p.sound === "sine"));
    await expect.poll(async () => (await model()).length, { timeout: 1500 }).toBe(1);
    const at = scenario === "rest" ? [0.5, 1] : [0, 1];
    expect((await model())[0]).toMatchObject({ liveMic: false, notes: [71, 65], at });
    await expect.poll(level).toBeGreaterThan(0.005);
    await stop.click();
    await expect(hear).toBeVisible();
    await expect.poll(level).toBeLessThan(0.0001);
    await hear.click();
    await expect.poll(async () => (await model()).length).toBe(2);
    await expect.poll(level).toBeGreaterThan(0.005);
    await stop.click();
    const detected = page.getByRole("button", { name: "Play my pitches", exact: true });
    await detected.click();
    await expect.poll(async () => (await plans()).at(-1)?.sound).toBe("piano");
    const part = (await plans()).at(-1);
    expect(part?.at).toEqual(at);
    expect(part?.notes).not.toEqual([71, 65]);
    await expect.poll(level).toBeGreaterThan(0.005);
    await stop.click();
    await expect.poll(level).toBeLessThan(0.0001);
    await expect(detected).toBeVisible();
  });
}

test("an interrupted take stays silent and a failed comparison can be replayed", async ({ page }) => {
  const { button, phase, plans, level } = await open(page, "?lesson");
  const stop = page.getByRole("button", { name: "Stop", exact: true });
  await button.click();
  await expect(phase).toContainText("Sing now", { timeout: 13000 });
  await stop.click();
  await expect(button).toBeVisible();
  expect((await plans()).filter((p) => p.sound === "sine")).toHaveLength(0);
  await page.evaluate(() => {
    const oak = (globalThis as unknown as Readout).__oakStrudel;
    const preload = oak.preload.bind(oak);
    oak.preload = async (spec, progress) => {
      if (spec.sounds.some((s) => s.s === "sine")) {
        oak.preload = preload;
        throw new Error("Missing instrument");
      }
      return preload(spec, progress);
    };
  });
  await button.click();
  await expect(page.getByRole("alert")).toContainText("Try playing it again", { timeout: 16000 });
  await page.getByRole("button", { name: "Hear it", exact: true }).click();
  await expect.poll(level).toBeGreaterThan(0.005);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.evaluate(async () => {
    const path = "/src/lib/oak.ts";
    ((await import(path)) as typeof import("../../lib/oak.ts")).stopAllAudio();
  });
  await expect.poll(level).toBeLessThan(0.0001);
  await expect(page.getByRole("button", { name: "Hear it", exact: true })).toBeVisible();
  expect((await plans()).filter((p) => p.sound === "sine")).toHaveLength(1);
});
