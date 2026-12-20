// A synthetic WAV on the Transcribe test stack. No personal file, microphone or tutor.
import { expect, test } from "@playwright/test";
import { api, seed } from "./support.ts";
import { makeWav } from "./wav.ts";

test("try another reading, keep a doubt and recover the original without replacing a live edit", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await seed(page, "own-audio project");
  await page.goto("/transcribe");
  await page
    .getByTestId("import")
    .locator("input[type=file]")
    .setInputFiles({
      name: "test-pulse.wav",
      mimeType: "audio/wav",
      buffer: makeWav({ bpm: 120, bars: 6, leadInSec: 0.5 }),
    });
  await expect(page).toHaveURL(/\/transcribe\/tr/);
  const id = page.url().split("/").pop();
  const path = `/transcriptions/${id}`;
  const project = async () =>
    (
      await api<{ currentVersion: number; checklist: object; settings: { notes?: string } }>(
        page,
        "GET",
        path,
      )
    ).body;
  expect((await api(page, "PATCH", path, { bpm: 120, meter: "4/4", downbeatS: 0.5 })).status).toBe(200);
  await page.reload();
  const root = page.getByTestId("transcribe-project");
  const play = page.getByTestId("transport-play");
  await expect(play).toBeEnabled({ timeout: 30000 });
  await root.focus();
  await page.keyboard.press("l");
  await expect(page.getByTestId("loop-label")).toHaveText("bar 1");
  for (let i = 0; i < 5; i++) await page.keyboard.press(",");
  const panel = page.getByTestId("reading-comparison");
  const button = (name: string) => panel.getByRole("button", { name, exact: true });
  await panel.locator("summary").click();
  await expect(panel).toContainText("75%");
  const editor = page.locator(".cm-content").first();
  const type = async (code: string) => {
    await editor.click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.insertText(code);
  };
  await type('setcpm(120/4)\nmelody: note("a4").s("sine")');
  await button("Save version as original").click();
  await expect(button("Hear original v1")).toBeVisible();
  await expect(button("Hear recording")).toBeFocused();
  await type('setcpm(120/4)\nmelody: note("a4 d5").s("sine")');
  await panel.getByRole("checkbox").check();
  await expect(panel).toContainText("0:00.0–0:03.0");
  for (const which of ["recording", "original v1", "recording", "current draft"]) {
    await button(`Hear ${which}`).click();
    await expect(play).toHaveAccessibleName(/Pause/);
    await expect(button(which === "recording" ? "Stop playback" : `Stop ${which}`)).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByTestId("loop-label")).toHaveText("bar 1");
    await expect(editor).toContainText("a4 d5");
    // Measure the dominant pitch in Oak's own mix. The source plays A3, the first
    // version A4 and only the unsaved draft reaches D5. Slowing must preserve all three.
    const target = which === "recording" ? 220 : which === "original v1" ? 440 : 587;
    await expect
      .poll(
        () =>
          page.evaluate((hz) => {
            type Oak = { master: { analyser: AnalyserNode } };
            const a = (globalThis as { __oakStrudel?: Oak }).__oakStrudel?.master.analyser;
            if (!a) return Infinity;
            const bins = new Float32Array(a.frequencyBinCount);
            a.getFloatFrequencyData(bins);
            const peak = Math.max(...bins);
            if (peak < -60) return Infinity;
            return Math.abs((bins.indexOf(peak) * a.context.sampleRate) / a.fftSize - hz);
          }, target),
        { intervals: [100, 150, 200] },
      )
      .toBeLessThan(17);
  }
  await button("Stop current draft").click();
  await expect(play).toHaveAccessibleName(/Play/);
  expect((await project()).currentVersion).toBe(1);
  await button("Still unsure").click();
  const note = panel.getByRole("textbox");
  await note.fill("Did I hear the second note or an overtone?");
  await button("Save version as edit").click();
  await expect(button("Hear edit v2")).toBeVisible();
  const result = await project();
  expect(result.currentVersion).toBe(2);
  expect(result.checklist).toEqual({});
  expect(result.settings?.notes ?? "").toBe("");
  await page.reload();
  await expect(play).toBeEnabled();
  await panel.locator("summary").click();
  await expect(button("Hear edit v2")).toHaveCount(0);
  await button("Hear recording").click();
  await button("Show my readings").click();
  await expect(button("Still unsure")).toHaveAttribute("aria-pressed", "true");
  await expect(note).toHaveValue("Did I hear the second note or an overtone?");
  await button("Hear original v1").focus();
  await page.keyboard.press("Enter");
  await expect(play).toHaveAccessibleName(/Pause/);
  await panel.locator("summary").click();
  await expect(play).toHaveAccessibleName(/Play/);
  await panel.locator("summary").click();
  // A different region gets a different question. Revisiting either is explicit and source first.
  await root.focus();
  await page.keyboard.press("Alt+ArrowRight");
  await expect(page.getByTestId("loop-label")).toHaveText("bar 2");
  await button("Use v2 as original").click();
  await expect(note).toHaveValue("");
  await note.fill("How long does the high note ring?");
  await panel.getByRole("combobox").selectOption({ index: 1 });
  await expect(page.getByTestId("loop-label")).toHaveText("bar 1");
  await expect(panel.locator("summary")).toBeFocused();
  await button("Show my readings").click();
  await expect(note).toHaveValue("Did I hear the second note or an overtone?");
  await type('bass: note("g3 a3").s("sine")');
  page.once("dialog", (dialog) => dialog.dismiss());
  await button("Restore original").click();
  await expect(editor).toContainText("g3 a3");
  page.once("dialog", (dialog) => dialog.accept());
  await button("Restore original").click();
  await expect(editor).toContainText('note("a4")');
  await type('bass: note("c3").s("sine")');
  await page.keyboard.press("ControlOrMeta+Z");
  await expect(editor).toContainText('note("a4")');
  await page.keyboard.press("ControlOrMeta+Z");
  await expect(editor).toContainText("g3 a3");
  expect((await project()).currentVersion).toBe(2);
  const saved = () => page.evaluate((key) => localStorage.getItem(key), `oak.transcribe.readings.${id}`);
  expect(await saved()).toContain("overtone");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL(/\/transcribe$/);
  expect(await saved()).toBeNull();
});
