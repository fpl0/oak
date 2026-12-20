import type { OakStrudel } from "@oak/strudel";
import { startCapture, stopCapture } from "../../album/e2e/support.ts";
import { expect, stepIs, test } from "./support.ts";

type Probe = { __oakStrudel: OakStrudel };

function rms(wave: Float32Array) {
  return Math.sqrt(wave.reduce((sum, sample) => sum + sample ** 2, 0) / wave.length);
}

test("the chord comparison removes the Band only on its solo loop", async ({ page }) => {
  await page.goto("/learn/U05.L01?preview=true&step=S1");
  await stepIs(page, "S1");
  const loops = page.getByRole("group", { name: "Loops" }).getByRole("button");
  await expect(loops).toHaveCount(2);
  const progress = page.getByTestId("listen-progress");
  const play = async (index: number) => {
    const button = loops.nth(index);
    await button.press("Enter");
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(
        () => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.transport.audibleCycle()),
        { intervals: [30] },
      )
      .toBeGreaterThan(0.06);
    await startCapture(page, true);
    await page.waitForTimeout(1450);
    const { a, b, sr } = await stopCapture(page);
    const tracks = await page.evaluate(() => {
      const { transport } = (globalThis as unknown as Probe).__oakStrudel;
      return [...new Set(transport.haps(0, 4).map((e) => e.track))].sort();
    });
    const chips = await page
      .locator(".oak-track-chip")
      .evaluateAll((els) => els.map((el) => el.getAttribute("data-track")));
    // Capture the sustained chord across the next two beats. The Band has a
    // prominent snare and hats here, well above the piano's upper harmonics.
    const high = rms(b);
    const low = rms(a);
    expect(a.length).toBeGreaterThan(sr);
    expect(low).toBeGreaterThan(0.001);
    return { tracks, chips, high };
  };
  const mix = await play(0);
  const chords = page.getByTestId("mute-chords");
  await chords.click();
  await expect(chords).toHaveAttribute("aria-pressed", "true");
  const solo = await play(1);
  await expect(chords).toHaveAttribute("aria-pressed", "false");
  await expect(loops.nth(1)).toBeFocused();
  const again = await play(0);
  await startCapture(page, false);
  await loops.first().press("Space");
  await expect(loops.first()).toHaveAttribute("aria-pressed", "false");
  await page.waitForTimeout(800);
  const stopped = await stopCapture(page);
  const tail = rms(stopped.a.slice(-Math.floor(stopped.sr * 0.4)));
  const playing = await page.evaluate(() => {
    const oak = (globalThis as unknown as Probe).__oakStrudel;
    return oak.transport.get().playing || oak.coordinator.get().activeId !== null;
  });
  expect(playing).toBe(false);
  expect(stopped.a.length).toBeGreaterThan(stopped.sr * 0.7);
  expect(tail).toBeLessThan(0.0001);
  await expect(progress).toHaveText("0 of 2 heard");
  expect(mix.tracks).toEqual(["band.bass", "band.drums", "chords", "mel"]);
  expect(again.tracks).toEqual(mix.tracks);
  expect(solo.tracks).toEqual(["chords"]);
  expect(solo.chips).toEqual(["chords"]);
  expect(again.chips).toEqual(mix.chips);
  expect(solo.high).toBeLessThan(Math.min(mix.high, again.high) / 3);
});
