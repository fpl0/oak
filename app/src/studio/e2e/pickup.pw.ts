// A student's swung two-note pickup, followed by eight full bars. Only the
// Studio pattern travels with the sketch. No source audio is needed.
import { readFile } from "node:fs/promises";
import type { SketchDetail } from "@oak/api";
import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";
import { allStudioTools, api, createSketch, openSketch, rms, unlockFirstLessons } from "./helpers.ts";

const code = `setcpm(108/4)
melody: note("<[~ ~ ~ ~ ~ ~ g4 c5] [bb4 ~ eb5 c5 bb4 ~ eb5 c5] [d5@2 ~ c5 bb4@2 g4@2] [bb4@3 ~ c5 d5 f5@2] [eb5@4 ~ ~ g4 c5] [bb4 ~ eb5 c5 bb4 ~ eb5 g5] [d5@2 eb5 c5 bb4@2 ~ g4] [bb4 c5 ~ f5@2 d5 c5@2] eb5>").swingBy(1/3,4).s("sawtooth").lpf(2250).gain(.55)
bass: note("<~ [f2 c2] [bb1 f2] [eb2 bb1] [c2 g2] [f2 c2] [bb1 f2] [f2 bb1] eb2>").s("triangle").gain(.65)
chords: chord("<~ Fm7 Bb7 Eb^7 Cm7 Fm7 Bb7 [Fm7 Bb7] Eb^7>").dict("guidetones").voicing().struct("<~ [x ~ ~ x ~ ~ ~ ~] [x ~ ~ x ~ ~ ~ ~] [x ~ ~ x ~ ~ ~ ~] [x ~ ~ x ~ ~ ~ ~] [x ~ ~ x ~ ~ ~ ~] [x ~ ~ x ~ ~ ~ ~] [x ~ x ~] x>").swingBy(1/3,4).s("rhodes").gain(.52)
hats: s("<~ [~ hh ~ hh] [~ hh ~ hh] [~ hh ~ hh] [~ hh ~ hh] [~ hh ~ hh] [~ hh ~ hh] [~ hh ~ hh] ~>").gain(.25)`;
const pickup = { units: [1, 1] };

async function haps(page: Page) {
  return page.evaluate(() =>
    (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel.transport
      .haps(0, 9)
      .map(({ begin, track, value }) => ({ begin, track, note: value.note })),
  );
}

test("the pickup survives Studio, a short loop, a B-side, live Album playback and WAV", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const id = await createSketch(page, "Moonlit", code, {
    originKind: "transcription",
    originId: "test-transcription",
    bpm: 108,
    analysis: {
      pickup,
      bars: 9,
      bpm: 108,
      durationSec: 18.3,
      key: [],
      roles: {},
      slots: [],
      schemas: [],
      cadences: [],
      form: "",
      energy: [],
      devices: [],
    },
  });
  await openSketch(page, id);
  await allStudioTools(page);
  const length = page.getByRole("combobox", { name: "Length", exact: true });
  await expect(length.locator("option:checked")).toHaveText("pickup + 8 bars");
  await expect(page.getByTestId("bar-counter")).toHaveText("Pickup");
  await expect(page.getByTestId("loop-toggle")).toContainText("pickup + bars 1–3");
  await expect(page.getByTestId("piano-roll").locator("canvas").first()).toHaveAttribute(
    "data-window",
    "0.75-4",
  );
  await expect(page.getByTestId("piano-roll").locator("canvas").first()).toHaveAttribute(
    "aria-label",
    /pickup \+ 8 bars/,
  );
  const play = page.getByTestId("play-toggle");
  await play.click();
  await expect(play).toHaveAttribute("aria-pressed", "true");
  const notes = await haps(page);
  const melody = notes.filter((e) => e.track === "melody");
  expect(melody[0]?.begin).toBe(0);
  expect(melody[1]?.begin).toBeCloseTo(1 / 6, 6);
  expect(notes.find((e) => e.track === "bass")?.begin).toBe(0.25);
  expect(melody.find((e) => e.begin === 8.25)?.note).toBe(melody[0]?.note);
  expect(await rms(page, 500)).toBeGreaterThan(0.001);
  await expect(page.getByTestId("bar-counter")).toContainText("1.");
  await play.click();
  await page.getByTestId("loop-toggle").click();
  await play.click();
  await expect
    .poll(async () => (await haps(page)).filter((e) => e.track === "melody" && e.begin === 3.25).length)
    .toBe(1);
  await play.click();

  await page.getByRole("button", { name: "Make a B-side" }).click();
  const dialog = page.getByRole("dialog", { name: "Make a B-side" });
  await expect(dialog).toContainText("Only your Studio version");
  await expect(dialog).toContainText("pickup + 8 bars");
  await expect(dialog).toContainText("18.3 s");
  await dialog.getByRole("combobox", { name: "Count up to pickup" }).selectOption({ label: "3 clicks" });
  await expect(dialog).toContainText("1 2 3 → pickup");
  await expect(dialog.locator("[data-count-at]")).toHaveCount(3);
  await dialog.getByRole("button", { name: "Hear it once" }).click();
  await expect(dialog).toContainText("Counting in", { timeout: 30000 });
  await expect(dialog).toContainText("Pickup · beat 4");
  await expect(dialog).toContainText("Bar 1 of 8");
  await dialog.getByRole("button", { name: "Save as B-side" }).click();
  await page.getByRole("link", { name: "Open the track", exact: true }).click({ timeout: 15000 });
  await expect(page.getByTestId("track-eyebrow")).toContainText("B-side");
  const version = (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body.versions.at(-1);
  expect(version).toMatchObject({ code, analysis: { pickup, bars: 9, durationSec: 18.3 } });
  await expect(page.getByText(/pickup \+ 8 bars .*18\.3 s/)).toBeVisible();

  // Write into the old lead-in after release. The new note must survive Run
  // and a reload, while the released version should still have its pickup.
  const album = page.url();
  await openSketch(page, id);
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText('\nanswer: note("<[d4 ~ ~ ~] ~!8>").s("sine")');
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(play).toHaveAttribute("aria-pressed", "true");
  expect((await haps(page)).find((e) => e.track === "answer")?.begin).toBe(0);
  await expect(length.locator("option:checked")).toHaveText("9 bars");
  await expect(page.getByTestId("save-state")).toContainText("Saved v3");
  await play.click();
  const after = (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body.versions.at(-1);
  expect(after?.analysis?.bars).toBe(9);
  expect(after?.analysis?.pickup).toBeUndefined();
  await openSketch(page, id);
  await expect(length.locator("option:checked")).toHaveText("9 bars");
  await page.goto(album);
  await expect(page.getByText(/pickup \+ 8 bars .*18\.3 s/)).toBeVisible();

  // The Album queue plays from the frozen version too, before any audio
  // has been recorded. It must not loop over the boundary of the release.
  await page.goto("/album");
  const row = page.locator("section[data-side=Bside] li[data-track]").filter({ hasText: "Moonlit" });
  await row.getByRole("button", { name: /^Play / }).click();
  await page.waitForFunction(
    () => (globalThis as unknown as { __oakStrudel?: OakStrudel }).__oakStrudel?.transport.get().playing,
  );
  await expect.poll(async () => (await haps(page)).find((e) => e.track === "bass")?.begin).toBe(0.25);
  expect((await haps(page)).some((e) => e.begin >= 8.25 || e.track === "answer")).toBe(false);
  await row.getByRole("button", { name: /^Stop / }).click();
  await page.goto(album);

  const download = page.waitForEvent("download", { timeout: 60000 });
  await page.getByTestId("export-wav").click();
  const wav = await download;
  const bytes = await readFile(await wav.path());
  const rate = bytes.readUInt32LE(24);
  const seconds = bytes.readUInt32LE(40) / (rate * 4);
  expect(seconds).toBeGreaterThanOrEqual(18.33);
  expect(seconds).toBeLessThan(20);
  const peak = (t: number) => {
    let loudest = 0;
    for (let i = 44 + Math.round(rate * t) * 4; i < 44 + Math.round(rate * (t + 0.15)) * 4; i += 4)
      loudest = Math.max(loudest, Math.abs(bytes.readInt16LE(i)));
    return loudest;
  };
  expect(peak(0)).toBeGreaterThan(100);
  expect(peak(16.2)).toBeGreaterThan(100);
  await page.getByRole("button", { name: "Play it live" }).click();
  await play.click();
  await expect(play).toHaveAttribute("aria-pressed", "true");
  expect((await haps(page)).find((e) => e.track === "bass")?.begin).toBe(0.25);
  await play.click();
  await page.getByTestId("record-version").click();
  await expect(page.getByTestId("stop-recording")).toBeVisible();
  await expect.poll(async () => (await haps(page)).find((e) => e.track === "bass")?.begin).toBe(0.25);
  expect((await haps(page)).some((e) => e.begin >= 8.25)).toBe(false);
  await expect(page.getByTestId("record-version")).toContainText("Record another take", { timeout: 35000 });
});

test("a transcription marked for review cannot be released or played until checked", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  const id = await createSketch(page, "Unreviewed copy", code, {
    originKind: "transcription",
    originId: "test-import",
    bpm: 108,
    flags: { lockedTools: [], previewTools: [], reviewBeforeRun: true },
  });
  await page.goto(`/studio/${id}`);
  await expect(page.getByTestId("review-panel")).toBeVisible({ timeout: 30000 });
  await allStudioTools(page);
  await expect(page.getByTestId("workbench")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Make a B-side" })).toHaveCount(0);
});

test("three ordinary opening rests still sound in full without a pickup declaration", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  const id = await createSketch(page, "Measured rest", code, { bpm: 108 });
  await openSketch(page, id);
  await allStudioTools(page);
  await page.getByTestId("play-toggle").click();
  await expect(page.getByTestId("play-toggle")).toHaveAttribute("aria-pressed", "true");
  expect((await haps(page))[0]?.begin).toBe(0.75);
  await page.getByTestId("play-toggle").click();
});
