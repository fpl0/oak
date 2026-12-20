import type { FamilyState } from "@oak/api";
import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";
import { stack } from "./playwright.config.ts";

type Seen = { notes: number[]; voiceDb: number; rootDb: number; thirdDb: number };
type Probe = { __oakStrudel: OakStrudel; clips: Seen[] };
async function setup(page: Page, early = false) {
  const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers: { "X-Oak": "1", Origin: stack.baseURL },
    data: { point: "after U06.L10", practice: false },
  });
  expect(seed.ok()).toBe(true);
  const writes: string[] = [];
  await page.routeWebSocket(/.*/, () => {});
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/api\/(drills|srs)\//.test(r.url()))
      writes.push(new URL(r.url()).pathname);
  });
  const family: FamilyState = {
    familyId: "fam.chd.quality-triad",
    level: 1,
    maxOpenLevel: early ? 2 : 4,
    categoryStats: {},
    confusion: {},
    blockedRemaining: 2,
    compositeId: null,
    graduatedAt: null,
    promoDay: null,
    openCategories: early ? ["maj", "min"] : ["maj", "min", "dim", "aug"],
  };
  await page.route("**/api/drills/families", (route) =>
    route.fulfill({ json: { families: [family], cards: [] } }),
  );
  await page.goto("/practice/fam.chd.quality-triad");
  const open = page.getByTestId("listen-first");
  await expect(open).toContainText("Compare triads", { timeout: 30000 });
  const panel = page.getByTestId("triad-preview");
  const control = (name: string) => panel.getByRole("button", { name, exact: true });
  return { writes, open, panel, control, status: panel.getByRole("status") };
}

// A short spectrum of each comparison recorded inside the real playback path.
// Look for the changed note on the master mix along with the same root.
async function measure(page: Page, voice: 1 | 2) {
  await page.evaluate((voice) => {
    const state = globalThis as unknown as Probe;
    state.clips = [];
    const oak = state.__oakStrudel;
    const meter = oak.ctx.createAnalyser();
    meter.fftSize = 16384;
    meter.smoothingTimeConstant = 0;
    oak.master.analyser.connect(meter);
    const levels = new Float32Array(meter.frequencyBinCount);
    const play = oak.playEvents.bind(oak);
    oak.playEvents = (plan, opts) => {
      const handle = play(plan, opts);
      const notes = plan.events.map((e) => Number(e.value.note));
      const changed = notes.length === 2 ? notes[1] : notes[voice];
      if (!changed) return handle;
      const shift = plan.events[notes.length === 2 ? 1 : voice]?.at ?? 0;
      const read = (note: number, partial = 1) =>
        levels[Math.round((440 * partial * 2 ** ((note - 69) / 12) * meter.fftSize) / oak.ctx.sampleRate)] ??
        -Infinity;
      const seen = { notes, voiceDb: -Infinity, rootDb: -Infinity, thirdDb: -Infinity };
      state.clips.push(seen);
      const sample = setInterval(() => {
        const elapsed = oak.ctx.currentTime - handle.startTime;
        if (elapsed < 0.26 || elapsed > 1.15) return;
        meter.getFloatFrequencyData(levels);
        seen.rootDb = Math.max(seen.rootDb, read(Number(notes[0])));
        if (elapsed >= shift + 0.26) {
          seen.voiceDb = Math.max(seen.voiceDb, read(changed));
          seen.thirdDb = Math.max(seen.thirdDb, read(changed, 3));
        }
      }, 30);
      void handle.done.then(() => clearInterval(sample));
      return handle;
    };
  }, voice);
}
const clips = (page: Page) => page.evaluate(() => (globalThis as unknown as Probe).clips);

// A piano sample can have a quiet fundamental and a strong third harmonic.
// Measure both as well as the root, during the attack and early decay.
function verifySound(heard: Seen[]) {
  expect(heard).toHaveLength(2);
  for (const note of heard) {
    expect(note.rootDb).toBeGreaterThan(-55);
    expect(note.voiceDb).toBeGreaterThan(-70);
    expect(Math.max(note.voiceDb, note.thirdDb)).toBeGreaterThan(-59);
  }
}

test("the first comparison stays unscored and hides later material and the blind answer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 740 });
  const { open, writes, panel, control, status } = await setup(page, true);
  await page.keyboard.press("l");
  await expect(control("Play both")).toBeFocused();
  await expect(panel).toContainText("Unscored");
  await expect(panel).not.toContainText(/diminished|augmented/i);
  await expect(status).toHaveText("D major", { timeout: 22000 });
  await expect(control("D major")).toHaveAttribute("aria-current", "true");
  await expect(control("D major")).toHaveAccessibleDescription(/F sharp/);
  await control("Stop").click();
  await expect(status).toHaveText("Stopped");
  await measure(page, 1);
  await control("Root and 3rd only").press("Space");
  await expect(status).toHaveText("3rd in D major");
  await expect(status).toHaveText("3rd in D minor");
  await expect(status).toContainText("Listen again", { timeout: 6500 });

  const heard = await clips(page);
  expect(heard.map((c) => c.notes)).toEqual([
    [50, 54],
    [50, 53],
  ]);
  verifySound(heard);
  await control("Try one by ear").press("Enter");
  await expect(status).toHaveText("Which chord did you hear?");
  await expect(panel.locator("[aria-current=true]")).toHaveCount(0);
  await expect(control("Reveal the chord")).toBeDisabled();
  await control("Stop").click();
  await expect(control("Reveal the chord")).toBeDisabled();
  await page.keyboard.press("r");
  await expect(control("Reveal the chord")).toBeEnabled({ timeout: 5000 });
  const played = await clips(page);
  const hidden = played.at(-1)?.notes;
  expect(hidden).toEqual(played.at(-2)?.notes);
  await control("Reveal the chord").press("Enter");
  await expect(control("Try another")).toBeFocused();
  await expect(status).toHaveText(`You heard D ${hidden?.[1] === 53 ? "minor" : "major"}.`);
  await control("Use C as root").click();
  await expect(status).toHaveText("C major");
  await expect(status).toContainText("Listen again", { timeout: 6500 });
  verifySound((await clips(page)).slice(-2));
  await expect(control("Reveal the chord")).toHaveCount(0);
  expect(await page.locator("main").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await control("Back to setup").press("Space");
  await expect(open).toBeVisible();
  expect(writes).toEqual([]);
});

test("opt-in fifth comparisons sound separately, then the active set has no preview or disclosure", async ({
  page,
}) => {
  const { open, writes, panel, control, status } = await setup(page);
  await open.press("Enter");
  await expect(status).toHaveText("D major", { timeout: 22000 });
  await control("Stop").click();
  await measure(page, 2);
  for (const [label, pitch] of [
    ["Minor and diminished", 56],
    ["Major and augmented", 58],
  ] as const) {
    await control(label).press("Enter");
    await expect(control(label)).toHaveAttribute("aria-pressed", "true");
    await expect(panel).toContainText("Extra comparison");
    await expect(status).toContainText("Listen again", { timeout: 7000 });
    const whole = (await clips(page)).slice(-2);
    expect(whole.map((c) => c.notes[2])).toEqual([57, pitch]);
    verifySound(whole);
    await control("Root and 5th only").press("Space");
    await expect(status).toContainText("Listen again", { timeout: 7000 });
    const focus = (await clips(page)).slice(-2);
    expect(focus.map((c) => c.notes)).toEqual([
      [50, 57],
      [50, pitch],
    ]);
    verifySound(focus);
  }
  expect(writes).toEqual([]);
  await control("Use C as root").click();
  await expect(status).toContainText("Listen again", { timeout: 6500 });
  verifySound((await clips(page)).slice(-2));
  await control("Use D as root").click();
  await control("D augmented").click();
  await expect(status).toHaveText("D augmented");
  await control("Start the set").click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByTestId("trial-counter")).toContainText("Trial 1 of 8", { timeout: 25000 });
  await expect(page.getByTestId("listen-first")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reveal the chord" })).toHaveCount(0);
  expect(writes.some((p) => p.includes("sessions"))).toBe(true);
});
