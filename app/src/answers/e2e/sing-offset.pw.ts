import { expect, test } from "@playwright/test";
import { fakeMicArgs, MIC_FILES, openGallery } from "./fixtures.ts";

test.use({ launchOptions: { args: fakeMicArgs(MIC_FILES.patternOffset) } });

test("a restored pattern labels the graded values without guessing how it was sung", async ({ page }) => {
  await openGallery(page, "?only=sing-degrees&state=correct");
  const saved = page.locator('[data-fixture="sing-degrees"] [data-state="correct"]');
  await expect(saved.getByTestId("sing-phase")).toContainText("Saved score. 3 of 3 matched.");
  await expect(saved.getByRole("button", { name: "Play graded pitches" })).toBeVisible();
  await expect(saved.getByRole("button", { name: "Play my pitches" })).toHaveCount(0);
  await expect(saved).not.toContainText(/flat overall|sharp overall/);
});

test("the measured pitches survive a tuning adjustment, playback and Check", async ({ page }) => {
  await openGallery(page, "?only=sing-degrees&state=idle");
  const widget = page.locator('[data-live="sing-degrees"]');
  await widget.getByRole("button", { name: "Sing", exact: true }).click();
  const phase = widget.getByTestId("sing-phase");
  await expect(phase).toContainText("3 of 3 matched", { timeout: 30_000 });
  await expect(phase).toContainText(/2\d¢ flat overall/);
  const chips = widget.getByRole("list", { name: "Notes" }).getByRole("listitem");
  await expect(chips.first()).toHaveAccessibleName(/−2\d¢ as sung, 0¢ after adjustment, matched/);
  await expect(chips.last()).toHaveAccessibleName(/\+1\d¢ as sung, \+3\d¢ after adjustment, matched/);
  const first = (await chips.first().textContent()) ?? "";
  const last = (await chips.last().textContent()) ?? "";
  expect(first).toMatch(/−2\d¢/);
  expect(last).toMatch(/\+1\d¢/);
  const pitches: number[] = [];
  await page.exposeFunction("pitchPlayed", (midi: number) => pitches.push(midi));
  await page.evaluate(async (url) => {
    const { getOak } = (await import(/* @vite-ignore */ url)) as typeof import("../../lib/oak.ts");
    const oak = await getOak();
    const original = oak.playNote.bind(oak);
    oak.playNote = (value) => {
      const report = (globalThis as unknown as { pitchPlayed(midi: number): void }).pitchPlayed;
      if (typeof value.note === "number") report(value.note);
      return original(value);
    };
  }, "/src/lib/oak.ts");
  await widget.getByRole("button", { name: "Play my pitches" }).click();
  await expect.poll(() => pitches.length).toBe(3);
  expect(pitches[0]).toBeCloseTo(56.76, 1);
  expect(pitches[2]).toBeCloseTo(64.12, 1);
  await widget.getByRole("button", { name: "Check" }).click();
  await expect(widget.getByTestId("answer-status")).toHaveText("That's it.");
  await expect(phase).toContainText(/2\d¢ flat overall/);
  await expect(chips.first()).toHaveText(first);
  await expect(chips.last()).toHaveText(last);
});
