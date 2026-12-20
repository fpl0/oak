import type { FamilyState } from "@oak/api";
import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";

type Clip = { pitches: number[]; starts: number[]; levels: number[] };
type QA = { __oakStrudel: OakStrudel; clips: Clip[]; mic: number };

async function setup(page: Page, maxOpenLevel: number) {
  const state: FamilyState = {
    familyId: "fam.int.in-key",
    level: 1,
    maxOpenLevel,
    categoryStats: {},
    confusion: {},
    blockedRemaining: 2,
    compositeId: null,
    graduatedAt: null,
    promoDay: null,
    openCategories: ["i2", "i3", "i4", "i5", "i6", "i7", "i8"],
  };
  const writes: string[] = [];
  await page.routeWebSocket(/.*/, () => {});
  await page.route("**/api/drills/families", (r) => r.fulfill({ json: { families: [state], cards: [] } }));
  await page.route(/\/api\/(drills|srs)\/(?!families)/, (r) => {
    if (r.request().method() !== "POST") return r.continue();
    writes.push(new URL(r.request().url()).pathname);
    return r.abort();
  });
  await page.addInitScript(() => {
    const qa = globalThis as unknown as QA;
    qa.mic = 0;
    navigator.mediaDevices.getUserMedia = async () => {
      qa.mic++;
      throw new Error("Unexpected microphone request");
    };
  });
  await page.goto("/practice/fam.int.in-key");
  const enter = page.getByRole("button", { name: "Separate the notes" });
  await expect(enter).toBeVisible({ timeout: 30000 });
  const panel = page.getByTestId("interval-preview");
  const control = (name: string) => panel.getByRole("button", { name, exact: true });
  return { writes, enter, panel, control, status: panel.getByRole("status") };
}

// Measure each scheduled fundamental independently on the master mix.
async function measure(page: Page) {
  await page.evaluate(() => {
    const state = globalThis as unknown as QA;
    const oak = state.__oakStrudel;
    state.clips = [];
    const play = oak.playEvents.bind(oak);
    const meter = oak.ctx.createAnalyser();
    meter.fftSize = 8192;
    oak.master.analyser.connect(meter);
    const wave = new Float32Array(meter.fftSize);
    oak.playEvents = (plan, opts) => {
      const handle = play(plan, opts);
      const pitches = plan.events.map((e) => Number(e.value.note));
      const starts = plan.events.map((e) => e.at);
      const levels = pitches.map(() => 0);
      state.clips.push({ pitches, starts, levels });
      const timer = window.setInterval(() => {
        const t = oak.ctx.currentTime - handle.startTime;
        pitches.forEach((midi, i) => {
          const age = t - Number(starts[i]);
          if (age < 0.21 || age > 0.4) return;
          meter.getFloatTimeDomainData(wave);
          const omega = (2 * Math.PI * 440 * 2 ** ((midi - 69) / 12)) / oak.ctx.sampleRate;
          let real = 0;
          let imag = 0;
          wave.forEach((x, n) => {
            const y = x * (1 - Math.cos((2 * Math.PI * n) / wave.length));
            real += Math.cos(omega * n) * y;
            imag += Math.sin(omega * n) * y;
          });
          levels[i] = Math.max(levels[i] ?? 0, (2 * Math.hypot(real, imag)) / wave.length);
        });
      }, 30);
      void handle.done.then(() => clearInterval(timer));
      return handle;
    };
  });
}
const clips = (page: Page) => page.evaluate(() => (globalThis as unknown as QA).clips);

test("the first level keeps the introduction and listens without opening the set", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  const { enter, panel, status, control, writes } = await setup(page, 1);
  await expect(page.getByTestId("listen-first")).toBeVisible();
  await expect(page.getByText(/^Level 1:/)).toContainText("Up from home");
  // The full free set can include other sizes even during the guided introduction.
  await expect(page.getByText(/^Level 1:/)).toContainText("2nd");
  await expect(page.getByRole("button", { name: "Increase Start at level" })).toBeDisabled();
  await enter.press("Enter");
  await expect(panel).toContainText("C major");
  await expect(panel).toContainText("Unscored");
  await expect(panel).not.toContainText("together");
  await expect(control("2nd")).toHaveCount(0);
  await expect(control("Another 5th")).toHaveCount(0);
  await expect(status).toHaveText("Home · C", { timeout: 20000 });
  await measure(page);
  await control("Octave").press("Space");
  await expect(panel.getByTestId("interval-degrees")).toHaveText("1 (do) then 1 (do) · an octave");
  await expect(status).toContainText("Listen again", { timeout: 8000 });
  const line = await clips(page);
  expect(line.map((c) => c.pitches)).toEqual([[60], [60, 72]]);
  expect(line[1]?.starts[1]).toBeGreaterThan(0);
  expect(Math.min(...line.flatMap((c) => c.levels))).toBeGreaterThan(0.003);
  await control("Try one by ear").press("Enter");
  await expect(control("Reveal degrees")).toBeDisabled();
  await control("Stop").click();
  await expect(status).toHaveText("Stopped");
  await expect(control("Reveal degrees")).toBeDisabled();
  await page.keyboard.press("r");
  await expect(control("Reveal degrees")).toBeEnabled({ timeout: 8000 });
  await expect(panel.getByTestId("interval-degrees")).toHaveCount(0);
  expect(await page.locator("main").evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  await panel.screenshot({ path: test.info().outputPath("blind.png") });
  await control("Back to setup").press("Space");
  await expect(enter).toBeVisible();
  expect(writes).toEqual([]);
});

test("a descending example can recover from missing audio before self-check", async ({ page }) => {
  const { enter, panel, control, status, writes } = await setup(page, 2);
  await page.getByRole("spinbutton", { name: "Start at level" }).fill("2");
  await enter.press("Enter");
  await expect(panel).toContainText("Down to home");
  await expect(panel.getByTestId("interval-degrees")).toHaveText("3 (mi) then 1 (do) · a 3rd");
  await expect(status).toHaveText("Home · C", { timeout: 20000 });
  await control("Stop").click();
  await page.evaluate(() => {
    const oak = (globalThis as unknown as QA).__oakStrudel;
    const preload = oak.preload;
    oak.preload = async () => {
      oak.preload = preload;
      return { missing: ["piano"], warmed: 0, synths: 0, ms: 0 };
    };
  });
  await control("Try one by ear").click();
  await expect(status).toContainText("Sound did not play");
  await expect(control("Reveal degrees")).toBeDisabled();
  await measure(page);
  await page.keyboard.press("r");
  await expect(control("Reveal degrees")).toBeEnabled({ timeout: 8000 });
  const last = (await clips(page)).at(-1)?.pitches;
  expect(last?.[1]).toBe(60);
  expect(last?.[0]).toBeGreaterThan(60);
  await control("Back to setup").click();
  expect(writes).toEqual([]);
});

test("selected simultaneous level separates two real tones and hides fresh labels through replay", async ({
  page,
}) => {
  const { enter, panel, status, control, writes } = await setup(page, 5);
  const level = page.getByRole("spinbutton", { name: "Start at level" });
  await level.fill("5");
  await expect(page.getByText(/^Level 5:/)).toContainText("Both notes together");
  await enter.click();
  await expect(panel).toContainText("lower degree first");
  await expect(status).toHaveText("Home · C", { timeout: 20000 });
  await measure(page);
  await control("5th").press("Space");
  await expect(status).toContainText("Listen again", { timeout: 10000 });
  const opening = await clips(page);
  expect(opening.map((c) => c.pitches)).toEqual([[60], [60, 67], [60], [67]]);
  expect(opening[1]?.starts).toEqual([0, 0]);
  expect(Math.min(...opening.flatMap((c) => c.levels))).toBeGreaterThan(0.003);
  await panel.screenshot({ path: test.info().outputPath("voices.png") });
  await control("Another 5th").press("Space");
  await expect(panel.getByTestId("interval-degrees")).toContainText("2 (re) and 6 (la)");
  await expect(status).toHaveText("Both notes together");
  expect((await clips(page)).at(-1)?.pitches).toEqual([62, 69]);
  await control("Try one by ear").press("Enter");
  const reveal = control("Reveal degrees");
  await expect(reveal).toBeEnabled({ timeout: 8000 });
  const hidden = (await clips(page)).at(-1)?.pitches;
  await page.keyboard.press("r");
  await expect(status).toContainText("Home");
  await expect(reveal).toBeEnabled({ timeout: 8000 });
  expect((await clips(page)).at(-1)?.pitches).toEqual(hidden);
  await control("Compare each with home").press("Enter");
  await expect(status).toContainText("Say both", { timeout: 9000 });
  expect((await clips(page)).slice(-2).map((c) => c.pitches)).toEqual(hidden?.map((n) => [60, n]));
  await expect(panel.getByTestId("interval-degrees")).toHaveCount(0);
  await expect(panel.getByRole("button", { pressed: true })).toHaveCount(0);
  expect(await panel.ariaSnapshot()).not.toMatch(/\b(3rd|5th|octave|mi|sol)\b/i);
  await reveal.press("Space");
  const degrees = panel.getByTestId("interval-degrees");
  await expect(degrees).toContainText(" and ");
  await control("Hear the steps down to home").press("Enter");
  await control("Try another").press("Space");
  await expect(degrees).toHaveCount(0);
  await expect(reveal).toBeEnabled({ timeout: 8000 });
  expect((await clips(page)).at(-1)?.pitches).not.toEqual(hidden);
  await control("Back to examples").press("Space");
  await expect(degrees).toContainText("3rd");
  await control("Back to setup").press("Enter");
  await expect(level).toHaveValue("5");
  expect(await page.evaluate(() => (globalThis as unknown as QA).mic)).toBe(0);
  expect(writes).toEqual([]);
});

test("level one contrasts share a real piano anchor and disappear before the blind self-check", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 740 });
  const { enter, panel, control, status, writes } = await setup(page, 1);
  await enter.press("Enter");
  await expect(status).toHaveText("Home · C", { timeout: 20000 });
  await measure(page);
  for (const [label, lower, higher, hint] of [
    ["3rd then 4th", 64, 65, "half step"],
    ["5th then octave", 67, 72, "back on do"],
    ["6th then 7th", 69, 71, "whole step"],
  ] as const) {
    await control(label).press("Space");
    await expect(control(label)).toHaveAttribute("aria-pressed", "true");
    await expect(control(label)).toBeFocused();
    await expect(panel).toContainText(hint);
    await expect(status).toContainText(label.split(" then ")[0] as string);
    await expect(status).toContainText(label.split(" then ")[1] as string);
    await expect(status).toContainText("Replay both", { timeout: 6000 });
    const last = (await clips(page)).slice(-2);
    expect(last.map((c) => c.pitches)).toEqual([
      [60, lower],
      [60, higher],
    ]);
    expect(Math.min(...last.flatMap((c) => c.levels))).toBeGreaterThan(0.003);
    expect(await page.locator("main").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(
      1,
    );
  }
  await panel.screenshot({ path: test.info().outputPath("contrasts.png") });
  await control("Compare the endings").press("Enter");
  await expect(status).toHaveText("The two endings");
  await expect(status).toContainText("Replay both");
  expect((await clips(page)).at(-1)?.pitches).toEqual([69, 71]);
  await page.keyboard.press("r");
  await expect(status).toContainText("6th");
  await expect(status).toContainText("7th");
  await expect(status).toContainText("Replay both");
  expect((await clips(page)).slice(-2).map((c) => c.pitches)).toEqual([
    [60, 69],
    [60, 71],
  ]);
  await control("3rd then 4th").press("Enter");
  await expect(status).toContainText("3rd");
  const count = (await clips(page)).length;
  await control("Try one by ear").press("Enter");
  await expect(control("Reveal degrees")).toBeEnabled({ timeout: 8000 });
  expect((await clips(page)).slice(count)).toHaveLength(2);
  expect(await panel.ariaSnapshot()).not.toMatch(
    /\b(3rd|4th|5th|octave|6th|7th|half step|whole step|mi|sol)\b/i,
  );
  await control("Back to examples").press("Space");
  await expect(control("3rd then 4th")).toHaveAttribute("aria-pressed", "false");
  await expect(control("3rd")).toHaveAttribute("aria-pressed", "true");
  await control("Back to setup").press("Enter");
  expect(await page.evaluate(() => (globalThis as unknown as QA).mic)).toBe(0);
  expect(writes).toEqual([]);
});
