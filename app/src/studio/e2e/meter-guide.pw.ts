// Read the actual editor clock, Strudel's events and the click notes going to
// Web Audio. Keep the profile isolated and always let the oscillator play.
import type { SketchDetail } from "@oak/api";
import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";
import { allStudioTools, api, createSketch, openSketch, rms, WB } from "./helpers.ts";

type Sound = typeof globalThis & {
  __oakStrudel: OakStrudel;
  pulses: { at: number; note: number }[];
};

test.use({ viewport: { width: 1280, height: 800 } });
test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  expect((await api(page, "POST", "/dev/seed", { point: "fresh" })).status).toBe(200);
});

async function hear(page: Page) {
  await page.evaluate(() => {
    const w = globalThis as Sound;
    const { ctx, transport } = w.__oakStrudel;
    const oscillator = ctx.createOscillator.bind(ctx);
    w.pulses = [];
    ctx.createOscillator = () => {
      const o = oscillator();
      const start = o.start.bind(o);
      o.start = (t = 0) => {
        const note = 69 + 12 * Math.log2(o.frequency.value / 440);
        if (o.type === "sine" && note > 88)
          w.pulses.push({ at: t - transport.timeOfCycle(0), note: Math.round(note) });
        start(t);
      };
      return o;
    };
  });
  await page.getByTestId("metronome-toggle").click();
  await page.getByTestId("play-toggle").click();
  await expect(page.locator(WB)).toHaveAttribute("data-playing", "1", { timeout: 20000 });
  expect(await rms(page, 600)).toBeGreaterThan(0.001);
}

test("a first 5/8 bar · change the meter, choose a pace, and place a hit on each eighth", async ({
  page,
}) => {
  const id = await createSketch(page, "Count by five", "setcpm(120/4)\n", { bpm: 120 });
  await openSketch(page, id);
  await allStudioTools(page);
  await page.getByRole("combobox", { name: "Meter", exact: true }).selectOption("5/8");
  await expect(page.getByText(/Same bar length · 150 eighths/)).toBeVisible();
  await expect(page.getByText(/Try s\("hh\*5"\) for 5 even eighths. Count 2\+3/)).toBeVisible();
  await page.getByRole("button", { name: "Keep 120 BPM" }).click();
  const editor = page.locator(".cm-content");
  await expect(editor).toContainText("setcpm(120/5)");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText('\ndrums: s("hh*5")');
  await expect(page.getByTestId("odd-meter-facts")).toContainText("5/8 in 2+3");
  await expect(page.getByTestId("tempo")).toContainText("120 BPM · 5/8 · eighth");
  await hear(page);
  await expect.poll(() => page.evaluate(() => (globalThis as Sound).pulses.length)).toBeGreaterThanOrEqual(5);
  const { haps, cps, pulses } = await page.evaluate(() => {
    const {
      __oakStrudel: { transport },
      pulses,
    } = globalThis as Sound;
    return { haps: transport.haps(0, 1).map((h) => h.begin), cps: transport.cps(), pulses };
  });
  expect(cps).toBeCloseTo(0.4);
  expect(haps).toHaveLength(5);
  expect(pulses.slice(0, 5).map((p) => p.note)).toEqual([96, 89, 93, 89, 89]);
  for (const [i, beat] of haps.entries()) {
    expect(beat / cps).toBeCloseTo(i / 2);
    expect(pulses[i]?.at).toBeCloseTo(i / 2);
  }
  await expect(page.getByTestId("bar-counter")).toHaveText(/^1\.5 |^2\.1 /);
  await page.getByTestId("play-toggle").click();
});

test("in nine · change the count while playing and keep an unplayed edit through regrouping", async ({
  page,
}) => {
  const id = await createSketch(page, "Nine", 'setcpm(240/9)\ndrums: s("bd hh hh bd hh bd hh bd hh")', {
    meter: "9/8i",
    bpm: 240,
  });
  const versions = async () => (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body.versions;
  await openSketch(page, id);
  await allStudioTools(page);
  const count = page.getByRole("combobox", { name: "Group the count" });
  await expect(count).toHaveValue("2+2+2+3");
  const editor = await page.locator(".cm-content").elementHandle();
  await hear(page);
  await count.selectOption("3+2+2+2");
  await expect(page.getByTestId("odd-meter-facts")).toContainText("9/8 in 3+2+2+2");
  await expect(page.getByTestId("tempo")).toContainText("240 BPM · 9/8 · eighth");
  await expect(page.getByTestId("metronome-beats").locator("i")).toHaveCount(9);
  await expect(page.getByTestId("metronome-beats").locator("i").nth(3)).toHaveAttribute("data-group", "1");
  await expect(page.getByTestId("play-toggle")).toHaveAccessibleName("Stop");
  await expect
    .poll(() => page.evaluate(() => (globalThis as Sound).pulses.at(-1)?.at ?? 0), { timeout: 10000 })
    .toBeGreaterThan(4.3);
  const second = await page.evaluate(() =>
    (globalThis as Sound).pulses.filter((p) => p.at >= 2.24 && p.at < 4.49),
  );
  expect(second.map((p) => p.note)).toEqual([96, 89, 89, 93, 89, 93, 89, 93, 89]);
  for (const [i, p] of second.entries()) expect(p.at).toBeCloseTo(2.25 + i / 4);
  await page.getByTestId("play-toggle").click();
  await editor?.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText("\n// put the long group second");
  await count.selectOption("2+3+2+2");
  expect(await editor?.evaluate((e) => e.isConnected)).toBe(true);
  await expect(page.locator(".cm-content")).toContainText("put the long group second");
  await expect(page.getByTestId("save-state")).toContainText("Draft");
  expect(await versions()).toHaveLength(1);
  await page.reload();
  await allStudioTools(page);
  await expect(count).toHaveValue("2+3+2+2");
  await expect(page.locator(".cm-content")).toContainText("put the long group second");
  expect(await versions()).toHaveLength(1);
  await page.getByTestId("play-toggle").click();
  await expect(page.getByTestId("save-state")).toContainText("Saved v2");
  expect((await versions()).at(-1)?.analysis?.countGrouping).toEqual([2, 3, 2, 2]);
  await page.reload();
  await allStudioTools(page);
  await expect(count).toHaveValue("2+3+2+2");
  await page.getByRole("combobox", { name: "Meter", exact: true }).selectOption("9/8");
  // Same nine slots now last three compound beats. There is only one possible count.
  await expect(count).toHaveCount(0);
  await expect(page.getByText(/3 dotted quarters per bar, one click every three hits/)).toBeVisible();
  await expect(page.getByTestId("tempo")).toContainText("80 BPM · 9/8 · dotted quarter");
  await page.getByTestId("metronome-toggle").click();
  await expect(page.getByTestId("metronome-beats").locator("i")).toHaveCount(3);
  await expect(page.locator(".cm-content")).toContainText("put the long group second");
});

test("a local ear detour at the sketch pulse keeps an unsaved bass and a second draft with tutoring off", async ({
  page,
}, info) => {
  const prior = await api<{ value: unknown }>(page, "GET", "/settings/tutor");
  const off = await api(page, "PUT", "/settings/tutor", {
    value: { backend: "off", softMonthlyUsd: 25, softWarnedMonth: null },
  });
  expect(off.status).toBe(200);
  try {
    const id = await createSketch(
      page,
      "Before the rain",
      'setcpm(90/3)\nmel: note("c4 e4 g4").s("piano")\ndrums: s("bd hh hh")',
      { meter: "3/4", bpm: 90 },
    );
    await openSketch(page, id);
    const editor = page.locator(".cm-content");
    await editor.click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.insertText('\nbass: note("c2 ~ g2")');
    const before = await editor.elementHandle();
    const sent: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().includes("/api/tutor/")) sent.push(r.url());
    });
    const practice = page.getByRole("button", { name: "Quick ear practice", exact: true });
    await expect(practice).toBeVisible();
    await page.screenshot({ path: info.outputPath("waltz-editor.png") });
    await practice.click();
    const drawer = page.getByRole("dialog", { name: "Quick ear practice" });
    await expect(drawer.getByRole("combobox", { name: "Compare two loops" })).toHaveValue("U07.L09");
    await expect(drawer).toContainText("At your sketch tempo");
    await expect(drawer).toContainText("3/4 · 90");
    await drawer.getByRole("button", { name: "Play loop 1" }).click();
    await expect(drawer.getByRole("button", { name: "Stop loop 1", exact: true })).toBeVisible({
      timeout: 20000,
    });
    expect(await rms(page, 550)).toBeGreaterThan(0.001);
    await drawer.getByRole("button", { name: "Write by ear" }).click();
    await expect(drawer).toContainText("3/4 · 90");
    const line = drawer.getByRole("textbox", { name: "Your Strudel line" });
    await line.fill('note("a4 g4 e4")');
    await drawer.getByRole("button", { name: "Close", exact: true }).click();
    await expect(editor).toContainText('bass: note("c2 ~ g2")');
    expect(await before?.evaluate((el) => el.isConnected)).toBe(true);
    await practice.click();
    await expect(line).toHaveValue('note("a4 g4 e4")');
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await page.getByRole("combobox", { name: "Meter", exact: true }).selectOption("6/8");
    await page.getByRole("button", { name: "Keep bar length", exact: true }).click();
    await expect(editor).toContainText("setcpm(60/2)");
    await practice.click();
    await expect(line).toHaveValue('note("a4 g4 e4")');
    await expect(drawer).toContainText("3/4 · 90");
    await drawer.getByRole("button", { name: /Practise 6\/8/ }).click();
    await expect(drawer).toContainText("6/8 · 60 dotted quarters/min");
    await line.fill('note("c4@3 ~ ~ g4")');
    await drawer.getByRole("button", { name: /Resume 3\/4/ }).click();
    await expect(drawer).toContainText("3/4 · 90");
    await expect(line).toHaveValue('note("a4 g4 e4")');
    await drawer.getByRole("button", { name: /Practise 6\/8/ }).click();
    await expect(line).toHaveValue('note("c4@3 ~ ~ g4")');
    await drawer.getByRole("button", { name: "Compare", exact: true }).click();
    await page.screenshot({ path: info.outputPath("count-along.png") });
    await page.keyboard.press("Escape");
    await expect(editor).toContainText('bass: note("c2 ~ g2")');
    expect(sent).toEqual([]);
  } finally {
    if (prior.body?.value) await api(page, "PUT", "/settings/tutor", { value: prior.body.value });
  }
});
