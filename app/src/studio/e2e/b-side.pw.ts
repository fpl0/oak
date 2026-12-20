// A 7/8 sketch has one bar of music, performed for four bars. Its audition gets a
// contrasting count-in. The WAV and the released source start right on the kick.
import { readFile } from "node:fs/promises";
import type { SketchDetail } from "@oak/api";
import { expect, test } from "@playwright/test";
import { allStudioTools, api, createSketch, openSketch, rms, unlockFirstLessons } from "./helpers.ts";

test("R2 · count in a sketch, keep it as a B-side and hear four bars of seven in the WAV", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Other workspaces may be saving while this isolated project runs.
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const title = "Late in seven";
  const code = 'setcpm(240/7)\n\nkick: s("bd ~ bd ~ bd ~ ~") // groups of 2, 2 and 3\n';
  const id = await createSketch(page, title, code, {
    meter: "7/8",
    bpm: 240,
    originKind: "lesson-make",
    originId: "R2.L02",
  });
  await openSketch(page, id);
  await allStudioTools(page);
  await expect(page.getByRole("combobox", { name: "Meter", exact: true })).toHaveValue("7/8");
  await page.getByRole("button", { name: "Make a B-side" }).click();
  const dialog = page.getByRole("dialog", { name: "Make a B-side" });
  await expect(dialog).toContainText("7/8 (2+2+3) · 4 bars · 240 eighths/min · 7 s");
  const count = dialog.getByRole("combobox", { name: /Count in one bar/ });
  await expect(count).toHaveValue("2+2+3");
  await count.selectOption("3+2+2");
  await expect(dialog).toContainText("7/8 (3+2+2) · 4 bars · 240 eighths/min · 7 s");
  await dialog.getByRole("button", { name: "Hear it once" }).click();
  await expect(dialog).toContainText("Counting in", { timeout: 30000 });
  const pulses = dialog.getByTestId("pulse-strip");
  await expect(pulses.locator("[data-pulse]")).toHaveCount(7);
  await expect(pulses.locator('[data-pulse="3"]')).toHaveAttribute("data-weight", "group");
  await expect(pulses.locator('[data-pulse="5"]')).toHaveAttribute("data-weight", "group");
  await expect(dialog.locator('[data-count-at][aria-current="step"]')).toHaveCount(1);
  await expect(pulses.locator('[data-current="true"]')).toHaveCount(0);
  await expect(dialog).toContainText("Bar 1 of 4");
  expect(await rms(page, 1550)).toBeGreaterThan(0.001);
  await expect(dialog).toContainText("Bar 4 of 4", { timeout: 8000 });
  await dialog.getByRole("button", { name: "Save as B-side" }).click();
  await page.getByRole("link", { name: "Open the track", exact: true }).click({ timeout: 15000 });
  await expect(page.getByTestId("track-eyebrow")).toContainText("B-side");
  await expect(page.getByText("7/8 (3+2+2) · 4 bars · 240 eighths/min · 7 s", { exact: true })).toBeVisible();
  await expect(page.getByRole("combobox", { name: /Count in one bar/ })).toHaveValue("3+2+2");
  const track = new URL(page.url()).pathname.split("/").at(-1);
  const source = await api(page, "GET", `/album/tracks/${track}/versions/1/source`);
  expect(source.body).toMatchObject({ code, meter: "7/8", loopBars: 4 });
  const download = page.waitForEvent("download", { timeout: 60000 });
  await page.getByTestId("export-wav").click();
  const wav = await download;
  expect(wav.suggestedFilename()).toMatch(/late-in-seven-v1\.wav$/);
  const bytes = await readFile(await wav.path());
  expect(bytes.subarray(8, 12).toString()).toBe("WAVE");
  expect(bytes.readUInt16LE(22)).toBe(2);
  expect(bytes.readUInt16LE(34)).toBe(16);
  const rate = bytes.readUInt32LE(24);
  const seconds = bytes.readUInt32LE(40) / (rate * 4);
  expect(seconds).toBeGreaterThanOrEqual(7);
  expect(seconds).toBeLessThan(8);
  const peak = (t: number) => {
    let loudest = 0;
    for (let i = 44 + Math.round(rate * t) * 4; i < 44 + Math.round(rate * (t + 0.09)) * 4; i += 4)
      loudest = Math.max(loudest, Math.abs(bytes.readInt16LE(i)) / 32768);
    return loudest;
  };
  // No count-in accents added and no truncation after the ostinato's first bar.
  for (let bar = 0; bar < 4; bar++) {
    for (const beat of [0, 2, 4]) expect(peak(bar * 1.75 + beat * 0.25)).toBeGreaterThan(0.04);
    expect(peak(bar * 1.75 + 1.6)).toBeLessThan(0.02);
  }
  await page.getByRole("button", { name: "Play it live" }).click();
  await expect(page.getByTestId("metronome-toggle")).toHaveAttribute("title", /3\+2\+2/);
  await expect(page.getByRole("combobox", { name: "Group the count" })).toHaveCount(0);
  await page.getByRole("link", { name: "Open the sketch", exact: true }).click();
  await expect(page.getByTestId("sketch-title")).toHaveText(title);
  await allStudioTools(page);
  const grouping = page.getByRole("combobox", { name: "Group the count" });
  await expect(grouping).toHaveValue("3+2+2");
  await grouping.selectOption("2+3+2");
  await page.getByRole("combobox", { name: "Length", exact: true }).selectOption("8");
  await page.getByRole("button", { name: "Make a B-side" }).click();
  await expect(dialog).toContainText("Version 2 of");
  await expect(count).toHaveValue("2+3+2");
  await dialog.getByRole("button", { name: "Save next version" }).click();
  await page.getByRole("link", { name: "Open the track", exact: true }).click();
  await expect(
    page.getByText("7/8 (2+3+2) · 8 bars · 240 eighths/min · 14 s", { exact: true }),
  ).toBeVisible();
  const first = await api(page, "GET", `/album/tracks/${track}/versions/1/source`);
  expect(first.body).toMatchObject({ code, meter: "7/8", loopBars: 4 });
  const sketch = await api<SketchDetail>(page, "GET", `/sketches/${id}`);
  // Rehearsal changes never make a version. Each intentional release freezes its own guide.
  expect(sketch.body.versions.map((v) => v.analysis?.countGrouping)).toEqual([
    undefined,
    [3, 2, 2],
    [2, 3, 2],
  ]);
  expect(sketch.body.versions.every((v) => v.code === code)).toBe(true);
  await page.goto("/album");
  await expect(page.locator("section[data-side=Bside]")).toContainText(title);
  await page.evaluate((id) => localStorage.removeItem(`oak.studio.length.${id}`), id);
  await openSketch(page, id);
  await allStudioTools(page);
  await expect(page.getByRole("combobox", { name: "Length", exact: true })).toHaveValue("8");
  expect(errors).toEqual([]);
});

test("R2 · keep the Band's two big beats under the last bar's hemiola", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const code = [
    "setcpm(60/2)",
    'chords: chord("<Am7 Dm7 F^7 Em7>").voicing().struct("<[x ~ ~ x ~ ~]!3 [x ~ x ~ x ~]>").s("rhodes").gain(.6)',
    'bass: n("<0 3 5 4>").struct("x ~ ~ x ~ ~").scale("A1:minor").s("fingerbass").lpf(800)',
  ].join("\n");
  const band = { bandId: "band.soul-68", flavour: "flavour.pop", mutes: ["bass", "chords"] };
  const id = await createSketch(page, "Two behind three", code, {
    meter: "6/8",
    bpm: 60,
    originKind: "lesson-make",
    originId: "R2.L03",
    key: { tonic: "A", mode: "minor" },
    band,
  });
  await openSketch(page, id);
  await allStudioTools(page);
  await page.getByRole("button", { name: "Make a B-side" }).click();
  const dialog = page.getByRole("dialog", { name: "Make a B-side" });
  await expect(dialog).toContainText("6/8 (3+3) · 4 bars · 60 dotted quarters/min · 8 s");
  await dialog.getByRole("combobox", { name: /Count in one bar/ }).selectOption("2+2+2");
  await dialog.getByRole("button", { name: "Hear it once" }).click();
  await expect(dialog).toContainText("Counting in", { timeout: 30000 });
  await expect(dialog).toContainText("Bar 1 of 4");
  expect(await rms(page, 1000)).toBeGreaterThan(0.001);
  await dialog.getByRole("button", { name: "Save as B-side" }).click();
  await page.getByRole("link", { name: "Open the track", exact: true }).click();
  await expect(page.getByTestId("track-eyebrow")).toContainText("B-side");
  const track = new URL(page.url()).pathname.split("/").at(-1);
  const source = await api(page, "GET", `/album/tracks/${track}/versions/1/source`);
  expect(source.body).toMatchObject({
    code,
    meter: "6/8",
    loopBars: 4,
    band,
    mutes: { bass: true, chords: true },
  });
  await page.getByRole("button", { name: "Play it live" }).click();
  await expect(page.getByTestId("record-version")).toBeVisible({ timeout: 20000 });
  const record = await page.getByTestId("record-version").boundingBox();
  const workbench = await page.getByTestId("workbench").boundingBox();
  expect(record && workbench && record.y < workbench.y).toBe(true);
  await expect(page.getByTestId("mute-band.drums")).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId("mute-band.chords")).toHaveCount(0);
  await expect(page.getByTestId("mute-band.bass")).toHaveCount(0);
});

test("a B-side with no tempo statement keeps the Studio pulse without changing the learner’s code", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const code = 'kick: s("bd ~ ~")';
  // Three quarter-note clicks a bar at 72 BPM. Four bars take 10 seconds.
  const id = await createSketch(page, "Walking in three", code, { meter: "3/4", bpm: 72 });
  await openSketch(page, id);
  await allStudioTools(page);
  await page.getByRole("button", { name: "Make a B-side" }).click();
  const dialog = page.getByRole("dialog", { name: "Make a B-side" });
  const timing = "3/4 · 4 bars · 72 quarters/min · 10 s";
  await expect(dialog).toContainText(timing);
  await dialog.getByRole("combobox", { name: "Count in one bar" }).selectOption({ label: "3 beats" });
  await expect(dialog).toContainText("1 2 3");
  await expect(dialog).not.toContainText("1 | 1 | 1");
  await dialog.getByRole("button", { name: "Save as B-side" }).click();
  await page.getByRole("link", { name: "Open the track", exact: true }).click();
  await expect(page.getByText(timing, { exact: true })).toBeVisible();
  const track = new URL(page.url()).pathname.split("/").at(-1);
  const source = await api(page, "GET", `/album/tracks/${track}/versions/1/source`);
  expect(source.body).toMatchObject({ code, meter: "3/4", bpm: 72, loopBars: 4 });
  const pending = page.waitForEvent("download", { timeout: 60000 });
  await page.getByTestId("export-wav").click();
  const wav = await pending;
  const bytes = await readFile(await wav.path());
  const rate = bytes.readUInt32LE(24);
  const seconds = bytes.readUInt32LE(40) / (rate * 4);
  expect(seconds).toBeGreaterThanOrEqual(10);
  expect(seconds).toBeLessThan(11);
  const peak = (sec: number) => {
    let loudest = 0;
    for (let i = 44 + Math.round(rate * sec) * 4; i < 44 + Math.round(rate * (sec + 0.12)) * 4; i += 4)
      loudest = Math.max(loudest, Math.abs(bytes.readInt16LE(i)));
    return loudest;
  };
  for (const onset of [0, 2.5, 5, 7.5]) expect(peak(onset)).toBeGreaterThan(100);
  expect(peak(2)).toBeLessThan(peak(2.5) / 10);
  await page.getByRole("button", { name: "Play it live" }).click();
  await page.getByTestId("play-toggle").click();
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-playing", "1");
  const live = await page.evaluate(() =>
    (
      globalThis as unknown as { __oakStrudel: { transport: { get(): { bpm: number; cps: number } } } }
    ).__oakStrudel.transport.get(),
  );
  expect(live).toMatchObject({ bpm: 72, cps: 0.4 });
});
