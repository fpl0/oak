import type { FamilyState, SrsCard } from "@oak/api";
import { createDetector } from "@oak/pitch/detector";
import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";

type Heard = { notes: number[]; peak: number[]; samples: number[][]; rate: number };
type Probe = { __oakStrudel: OakStrudel; micOpens: number; heard: Heard[] };
async function open(page: Page, blockedRemaining: number, review = false) {
  const writes: string[] = [];
  const family: FamilyState = {
    familyId: "fam.deg.fet-major",
    level: 1,
    maxOpenLevel: 1,
    promoDay: null,
    categoryStats: {},
    confusion: {},
    blockedRemaining,
    compositeId: null,
    graduatedAt: null,
    openCategories: review ? ["deg.1", "deg.5"] : ["deg.1", "deg.3", "deg.5"],
  };
  const card: SrsCard = {
    cardId: family.familyId,
    kind: "family",
    status: "active",
    dueAt: "2026-03-10T12:00:00.000Z",
    lastReviewAt: "2026-03-08T12:00:00.000Z",
    scheduledDays: 2,
    desiredRetention: 0.9,
    state: 2,
    stability: 1,
    difficulty: 4,
    reps: 2,
    lapses: 1,
    model: "fixture",
    retrievability: 0.8,
    introducedBy: null,
    releasedAt: null,
  };
  await page.routeWebSocket(/.*/, () => {});
  await page.addInitScript(() => {
    const state = globalThis as unknown as Probe;
    state.micOpens = 0;
    navigator.mediaDevices.getUserMedia = async () => {
      state.micOpens++;
      throw new Error("Unexpected microphone request");
    };
  });
  await page.route("**/api/drills/families", (route) =>
    route.fulfill({ json: { families: [family], cards: review ? [card] : [] } }),
  );
  await page.route(/\/api\/(drills|srs)\/(?!families)/, (route) => {
    if (route.request().method() === "POST") {
      writes.push(new URL(route.request().url()).pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto("/practice/fam.deg.fet-major");
  const button = page.getByRole("button", { name: "Compare with home", exact: true });
  await expect(button).toBeVisible({ timeout: 30000 });
  const block = page.getByTestId("degree-anchor");
  return { button, writes, block, status: block.getByRole("status") };
}

// Read actual master-bus frequencies between attacks. Keep plans separate from the measured sound.
async function measure(page: Page) {
  await page.evaluate(() => {
    const state = globalThis as unknown as Probe;
    const oak = state.__oakStrudel;
    state.heard = [];
    const meter = oak.ctx.createAnalyser();
    meter.fftSize = 4096;
    oak.master.analyser.connect(meter);
    const wave = new Float32Array(meter.fftSize);
    const play = oak.playEvents.bind(oak);
    oak.playEvents = (plan, opts) => {
      const h = play(plan, opts);
      const measured: Heard = {
        notes: plan.events.map((e) => Number(e.value.note)),
        peak: [],
        samples: [],
        rate: oak.ctx.sampleRate,
      };
      state.heard.push(measured);
      const timer = window.setInterval(() => {
        const at = oak.ctx.currentTime - h.startTime;
        plan.events.forEach((event, i) => {
          const elapsed = at - event.at;
          if (elapsed < 0.24 || elapsed > 0.46) return;
          const peak = oak.master.level().peak;
          if ((measured.peak[i] ?? 0) >= peak) return;
          measured.peak[i] = peak;
          meter.getFloatTimeDomainData(wave);
          measured.samples[i] = Array.from(wave);
        });
      }, 15);
      void h.done.then(() => window.clearInterval(timer));
      return h;
    };
  });
}
const snapshot = (page: Page) => page.evaluate(() => (globalThis as unknown as Probe).heard);

test("the first practice intro keeps the third and syllables out of both listening choices", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 720 });
  const { button, block, status, writes } = await open(page, 2);
  await expect(page.getByText(/^Level 1:/)).toContainText("Degree 1, Degree 5");
  await button.press("Enter");
  await expect(block).toContainText("Unscored");
  await expect(block.getByRole("button", { name: "1 to 3" })).toHaveCount(0);
  await expect(status).toHaveText("Chords in C major", { timeout: 20000 });
  await block.getByRole("button", { name: "Stop" }).click();
  await expect(status).toHaveText("Stopped");
  await block.getByRole("button", { name: "Back to setup" }).click();
  await expect(button).toBeVisible();
  expect(await page.locator("main").evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  await page.keyboard.press("l");
  await expect(page.getByTestId("passive-caption")).toHaveText(/^[15]$/, { timeout: 15000 });
  expect(await page.evaluate(() => (globalThis as unknown as Probe).micOpens)).toBe(0);
  expect(writes).toEqual([]);
});

test("one piano compares both homes, the fifth and the introduced third without starting a session", async ({
  page,
}) => {
  const { button, block, status, writes } = await open(page, 1);
  await button.click();
  await expect(block.getByRole("button", { name: /Play all/ })).toBeFocused();
  await expect(status).toHaveText("Chords in C major", { timeout: 20000 });
  await measure(page);
  await expect(status).toContainText("Choose a pair", { timeout: 17000 });
  const heard = await snapshot(page);
  // The piano's loudest overtone can be an octave up. Measure the fundamental instead.
  const detector = createDetector({ windowSize: 4096 });
  const pitches = heard.map((clip) =>
    clip.samples.map((samples) => detector.detect(Float32Array.from(samples), clip.rate).hz),
  );
  expect(heard.map((h) => h.notes)).toEqual([
    [60, 60],
    [60, 67],
    [60, 72],
    [60, 64],
  ]);
  for (const [j, clip] of heard.entries()) {
    expect(clip.peak).toHaveLength(2);
    expect(Math.min(...clip.peak)).toBeGreaterThan(0.01);
    for (const [i, note] of clip.notes.entries()) {
      expect(Math.abs((pitches[j]?.[i] ?? 0) - 440 * 2 ** ((note - 69) / 12))).toBeLessThan(5);
    }
  }
  await block.getByRole("button", { name: "Home alone" }).press("Enter");
  await expect(status).toHaveText("Home alone");
  await block.getByRole("button", { name: "1 to 5", exact: true }).click();
  await expect(status).toHaveText("1 to 5");
  await page.keyboard.press("r");
  await expect(status).toHaveText("Chords in C major");
  expect(writes).toEqual([]);
  expect(await page.evaluate(() => (globalThis as unknown as Probe).micOpens)).toBe(0);
  await block.getByRole("button", { name: "Start the set" }).click();
  await expect(block).toHaveCount(0);
  await expect.poll(() => writes).toEqual(["/api/drills/sessions"]);
});

test("a due review stays within its saved categories and a failed replay can recover unscored", async ({
  page,
}) => {
  const { button, block, status, writes } = await open(page, 0, true);
  await expect(page.getByText(/a set can count as its review/)).toBeVisible();
  await button.click();
  await expect(status).toHaveText("Chords in C major", { timeout: 20000 });
  await block.getByRole("button", { name: "Stop" }).click();
  await expect(block.getByRole("button", { name: "1 to 3" })).toHaveCount(0);
  await page.evaluate(() => {
    const oak = (globalThis as unknown as Probe).__oakStrudel;
    const warm = oak.preload;
    oak.preload = async () => {
      oak.preload = warm;
      return { missing: ["piano"], warmed: 0, synths: 0, ms: 0 };
    };
  });
  const fifth = block.getByRole("button", { name: "1 to 5", exact: true });
  await fifth.press("Space");
  await expect(status).toContainText("Sound did not play");
  await fifth.press("Enter");
  await expect(status).toHaveText("1 to 5");
  await block.getByRole("button", { name: "Back to setup" }).click();
  await expect(button).toBeVisible();
  await expect(page.getByText(/^Level 1:/)).not.toContainText("Degree 3");
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.coordinator.get().activeId))
    .toBe(null);
  expect(writes).toEqual([]);
});

test("the blind comparison can be replayed and revealed without starting or grading a trial", async ({
  page,
}) => {
  const { button, block, writes } = await open(page, 2);
  await button.click();
  await block.getByRole("button", { name: "Try one by ear" }).click();
  const reveal = block.getByRole("button", { name: "Reveal degree" });
  await expect(reveal).toBeDisabled();
  await expect(block.getByText(/^You heard/)).toHaveCount(0);
  await block.getByRole("button", { name: "Stop" }).click();
  await expect(reveal).toBeDisabled();
  await block.getByRole("button", { name: "Home and target" }).click();
  await expect(reveal).toBeEnabled({ timeout: 10000 });
  await reveal.click();
  await expect(block.getByRole("status")).toContainText(/You heard (1|5)\./);
  await block.getByRole("button", { name: "Try another" }).click();
  await expect(reveal).toBeDisabled();
  await expect(block.getByText(/^You heard/)).toHaveCount(0);
  await block.getByRole("button", { name: "Back to pairs" }).click();
  await expect(block.getByRole("button", { name: "Home alone" })).toBeVisible();
  expect(writes).toEqual([]);
  expect(await page.evaluate(() => (globalThis as unknown as Probe).micOpens)).toBe(0);
});
