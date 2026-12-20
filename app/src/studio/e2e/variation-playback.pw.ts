// A sketch with no tempo statement remembers its pulse. An A/B render belongs to one
// particular arrangement and cannot be reused after a style or mode change.
import { expect, test } from "@playwright/test";
import { allStudioTools, api, createSketch, openSketch, rms, unlockFirstLessons } from "./helpers.ts";

test("the first number pattern on a blank page stays audible across repeated A/B switches", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  page.setDefaultTimeout(15000);
  expect((await api(page, "POST", "/dev/seed", { point: "fresh" })).status).toBe(200);
  await page.goto("/studio?new=true");
  const dialog = page.getByRole("dialog", { name: "New sketch" });
  await dialog.getByRole("button", { name: "Create sketch" }).click();
  await expect(page.getByTestId("first-notes")).toBeVisible({ timeout: 30000 });
  const editor = page.locator(".cm-content");
  const save = async (last: string, version: number) => {
    await editor.focus();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(
      `setcpm(90/4)\n\nmel: n("<[0 2 ~ 5] [7 5 ${last}]>").scale("C4:major").s("piano")`,
    );
    await page.keyboard.press("ControlOrMeta+Enter");
    await expect(page.getByTestId("save-state")).toContainText(`Saved v${version}`, { timeout: 30000 });
    await page.keyboard.press("ControlOrMeta+.");
  };
  await save("2 0", 2);
  await save("~ 7", 3);
  await expect(page.getByTestId("locked-hints")).toBeHidden();
  const named = page.getByRole("checkbox", { name: "Named only" });
  if (await named.isChecked()) await named.uncheck();
  await page.getByRole("button", { name: "Compare with version 2" }).click();
  const card = page.getByTestId("matched-version-compare");
  const a = card.getByTestId("compare-a");
  const b = card.getByTestId("compare-b");
  await a.click();
  await expect(a).toHaveAttribute("aria-pressed", "true", { timeout: 30000 });
  const bar = card.getByRole("progressbar", { name: "Version playback" });
  await expect.poll(async () => Number(await bar.getAttribute("max"))).toBeCloseTo(16 / 3, 2);
  await expect
    .poll(async () => Number(await bar.getAttribute("value")), { timeout: 10000 })
    .toBeGreaterThan(4.1);
  await expect.poll(async () => Number(await bar.getAttribute("value"))).toBeLessThan(1.5);
  expect(await rms(page, 780)).toBeGreaterThan(0.005);
  await b.click();
  await expect(b).toHaveAttribute("aria-pressed", "true");
  expect(await rms(page, 1200)).toBeGreaterThan(0.005);
  await card.getByRole("button", { name: "Hear from start" }).click();
  await expect.poll(async () => Number(await bar.getAttribute("value"))).toBeLessThan(1);
  await card.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(bar).toHaveCount(0);
  await expect.poll(() => rms(page, 100)).toBeLessThan(0.0001);
});

test("Tempo try and the matched history comparison follow the waltz in the editor", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const code = 'mel: note("c4 e4 g4").s("piano")';
  const id = await createSketch(page, "By the river", code, {
    bpm: 108,
    meter: "3/4",
    key: { tonic: "C", mode: "major" },
    band: { bandId: "band.waltz-vamp", flavour: "flavour.pop", mutes: ["bass"] },
  });
  await openSketch(page, id);
  await page.getByTestId("tempo-try").click();
  const panel = page.getByTestId("tempo-try-panel");
  await panel.getByTestId("back-to-back-play").click();
  const first = await page.waitForFunction(() => {
    const oak = (
      globalThis as unknown as {
        __oakStrudel: {
          transport: {
            get(): { playing: boolean; bpm: number; cps: number };
            haps(from: number, to: number): { track: string }[];
          };
        };
      }
    ).__oakStrudel;
    const state = oak.transport.get();
    return (
      state.playing && {
        bpm: state.bpm,
        cps: state.cps,
        tracks: oak.transport.haps(0, 1).map((h) => h.track),
      }
    );
  });
  const result = await first.jsonValue();
  if (!result) throw new Error("Missing first option");
  expect([100, 108, 116]).toContain(result.bpm);
  expect(result.cps).toBeCloseTo(result.bpm / 180);
  expect(result.tracks).toContain("band.chords");
  expect(result.tracks).not.toContain("band.bass");
  await expect(panel).not.toContainText("108 BPM");
  await panel.getByTestId("back-to-back-stop").click();
  await panel.getByTestId("tempo-pick").first().click();
  await expect(panel).toContainText(`A was ${result.bpm} BPM.`);
  await expect(panel).toContainText("Your loop is at 108 BPM.");
  await panel.getByRole("button", { name: "Keep mine" }).click();
  await expect(page.locator(".cm-content")).toContainText(code);

  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText('\nhats: s("hh*6").gain(.2)');
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.getByTestId("save-state")).toContainText("Saved v2");
  await page.keyboard.press("ControlOrMeta+.");
  const named = page.getByRole("checkbox", { name: "Named only" });
  if (await named.isChecked()) await named.uncheck();
  await page.getByRole("button", { name: "Compare with version 1" }).click();
  const card = page.getByTestId("matched-version-compare");
  const a = card.getByTestId("compare-a");
  const b = card.getByTestId("compare-b");
  await a.click();
  await expect(a).toHaveAttribute("aria-pressed", "true", { timeout: 30000 });
  expect(await rms(page, 600)).toBeGreaterThan(0.001);
  await b.click();
  await expect(b).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("radiogroup", { name: "Band style" })
    .getByRole("radio", { name: "Jazz-soul" })
    .click();
  await expect(b).toHaveAttribute("aria-pressed", "false");
  await expect(card.getByTestId("compare-note")).toContainText("Each version is rendered once");
  await b.click();
  await expect(b).toHaveAttribute("aria-pressed", "true", { timeout: 30000 });
  await page.getByRole("combobox", { name: "Key: mode" }).selectOption("minor");
  await expect(b).toHaveAttribute("aria-pressed", "false");
  await expect(card.getByTestId("compare-note")).toContainText("Each version is rendered once");
});

test("Tempo try at the upper limit plays only A and B and applies the chosen pulse", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const loop = 'mel: note("c4 e4 g4 a4").s("piano")';
  const id = await createSketch(page, "Cut time", loop, { bpm: 240 });
  await openSketch(page, id);
  await allStudioTools(page);
  await page.getByTestId("tempo-try").click();
  const panel = page.getByTestId("tempo-try-panel");
  await expect(panel).toContainText("two tempos");
  await expect(panel.getByTestId("tempo-pick")).toHaveCount(2);
  await panel.getByRole("button", { name: "Play A and B", exact: true }).click();
  await expect(panel.getByTestId("back-to-back-stop")).toBeEnabled();
  await panel.getByTestId("back-to-back-stop").click();
  await panel.getByRole("button", { name: "I pick B" }).click();
  const chosen = (await panel.getByTestId("tempo-reveal").textContent())?.match(/B was (232|240) BPM/);
  if (!chosen) throw Error("The choice did not reveal its tempo");
  await panel.getByRole("button", { name: "Use it" }).click();
  const editor = page.locator(".cm-content").first();
  await expect(editor).toContainText(`setcpm(${chosen[1]}/4)`);
  await expect(editor).toContainText(loop);
  await editor.press("ControlOrMeta+z");
  await expect(editor).toHaveText(loop);
});
