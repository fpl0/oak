import { expect, test } from "@playwright/test";
import { api, seed } from "./support.ts";
import { makeWav } from "./wav.ts";

test("tap one bar from memory, adjust its starts and keep the result as an undoable line", async ({
  page,
}, info) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (value: string) => sessionStorage.setItem("test.copy", value) },
    });
  });
  await seed(page, "own-audio project");
  await page.setViewportSize({ width: 900, height: 760 });
  await page.goto("/transcribe");
  await page
    .getByTestId("import")
    .locator("input[type=file]")
    .setInputFiles({
      name: "Plucks.wav",
      mimeType: "audio/wav",
      buffer: makeWav({ bpm: 120, bars: 8, leadInSec: 0.5 }),
    });
  await expect(page).toHaveURL(/\/transcribe\/tr/, { timeout: 30000 });
  const transport = page.getByTestId("transport-play");
  await expect(transport).toBeEnabled({ timeout: 30000 });
  const path = `/transcriptions/${page.url().split("/").pop()}`;
  const grid = { bpm: 120, meter: "4/4", downbeatS: 0.5 };
  expect((await api(page, "PATCH", path, grid)).status).toBe(200);
  await page.reload();
  await expect(transport).toBeEnabled({ timeout: 30000 });
  const editor = page.locator(".cm-content").first();
  const original = 'melody: note("c4 g4 a4 g4").s("piano")';
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(original);
  await page.getByRole("button", { name: "Low end", exact: true }).click();
  await page.getByRole("button", { name: "Tap a rhythm", exact: true }).click();
  const card = page.getByRole("region", { name: "Tap a rhythm" });
  const click = async (name: string) => card.getByRole("button", { name, exact: true }).click();
  await expect(card.getByLabel("Write as")).toHaveValue("bass");
  const sound = async () => {
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const analyser = (globalThis as { __oakStrudel?: { master: { analyser: AnalyserNode } } })
              .__oakStrudel?.master.analyser;
            if (!analyser) return -Infinity;
            const bins = new Float32Array(analyser.frequencyBinCount);
            analyser.getFloatFrequencyData(bins);
            return Math.max(...bins);
          }),
        { intervals: [80, 100], timeout: 1800 },
      )
      .toBeGreaterThan(-70);
  };
  await click("Listen then tap");
  await expect(card).toContainText("Listen · bar 1");
  await sound();
  await expect(card).toContainText("Tap it back");
  await expect(card.getByRole("button", { name: "Tap here" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(card.locator("fieldset [aria-pressed=true]")).toHaveCount(1);
  // A second entrance with the mouse, well away from the first.
  await card
    .locator("fieldset [aria-current=step]:is(:nth-child(4), :nth-child(5), :nth-child(6))")
    .waitFor({ state: "visible", timeout: 2500 });
  await click("Tap here");
  await expect(card).toContainText("2 starts");
  await expect(editor).toHaveText(original);
  await click("Clear this bar");
  await click("Next bar");
  await click("Step 1 · 1");
  await click("Step 6 · &");
  await expect(card.locator("code")).toHaveText("c3 ~ ~ ~ ~ c3 ~ ~");
  await page.getByRole("button", { name: "Slow to 75%" }).click();
  await click("Hear my taps with the recording");
  await expect(card).toContainText("Recording and taps");
  await sound();
  await click("Stop taps");
  await card.screenshot({ path: info.outputPath("rhythm.png") });
  await click("Write my rhythm in Strudel");
  await expect(editor).toContainText(original);
  await expect(editor).toContainText('bass: note("<~ [c3 ~ ~ ~ ~ c3 ~ ~] ~@6>")');
  await expect(editor).toBeFocused();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(editor).toHaveText(original);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(editor).toContainText("fingerbass");
  await click("Next bar");
  await click("Step 3 · 2");
  await click("Write my rhythm in Strudel");
  await expect(editor).toContainText("~ [c3 ~ ~ ~ ~ c3 ~ ~] [~ ~ c3 ~ ~ ~ ~ ~] ~@5");
  await card.getByLabel("Write as").selectOption("drums");
  await expect(card).toContainText("0 starts");
  await click("Step 1 · 1");
  await expect(card).toContainText("Writing includes bar 3.");
  await card.getByLabel("Write as").selectOption("bass");
  await expect(card).toContainText("Writing includes bars 2, 3.");
  await expect(card).toContainText("1 start");
  await editor.focus();
  await page.keyboard.insertText("d3");
  await expect(editor).toContainText("[~ ~ d3 ~");
  const current = await editor.textContent();
  await click("Write my rhythm in Strudel");
  await expect(card).toContainText("already have a bass: line");
  expect(await editor.textContent()).toBe(current);
  await click("Copy this bar");
  await expect(card).toContainText("Copied bar 3");
  expect(await page.evaluate(() => sessionStorage.getItem("test.copy"))).toBe("~ ~ c3 ~ ~ ~ ~ ~");
  await click("Next bar");
  await click("Step 3 · 2");
  await click("Write my rhythm in Strudel");
  await expect(editor).toContainText("[~ ~ d3 ~ ~ ~ ~ ~] [~ ~ c3 ~ ~ ~ ~ ~] ~@4");
  await page.keyboard.press("ControlOrMeta+z");
  expect(await editor.textContent()).toBe(current);
  const line = 'bass: note("<[d2 e2] [ab2 d3] [b2 e3] ~ ~ ~ ~ ~>").s("sine").gain(.55)';
  const named = `${original}\n${line}`;
  await editor.focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(named);
  await click("Previous bar");
  await expect(card).toContainText("Tap a rhythm · bar 3");
  await card.getByLabel("Hold to next tap").check();
  await expect(card.locator("code")).toHaveText("~@2 c3@6");
  await click("Step 1 · 1");
  await expect(card.locator("code")).toHaveText("c3@2 c3@6");
  await click("Write my rhythm in Strudel");
  await expect(card).toContainText("[b2 e3] → [b2@2 e3@6]");
  await expect(editor).toContainText("[b2 e3]");
  await card.screenshot({ path: info.outputPath("keep-pitches.png") });
  await click("Keep my rhythm");
  await expect(editor).toContainText("[b2 e3]");
  await click("Write my rhythm in Strudel");
  await click("Change only bar 3");
  await expect(editor).toContainText("[ab2 d3] [b2@2 e3@6] ~ ~ ~ ~ ~>");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(editor).toContainText(line);
  await click("Write my rhythm in Strudel");
  await editor.focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(named.replace("b2 e3", "g2 e3"));
  await click("Change only bar 3");
  await expect(card).toContainText("Your draft changed");
  await expect(editor).toContainText("[g2 e3]");
  await click("Close taps");
  await expect(card).toHaveCount(0);
  expect((await api(page, "GET", path)).body).toMatchObject(grid);
});
