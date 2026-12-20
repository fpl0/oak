import type { SketchDetail } from "@oak/api";
import { expect, test } from "@playwright/test";
import { allStudioTools, api, createSketch, openSketch, rms, unlockFirstLessons } from "./helpers.ts";

test("return to an arrangement, hear the change, then shelve the live waltz with its pickup", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const code = [
    "setcpm(120/3)",
    'const melIntro = note("~ ~ g4")',
    'const melVerse = note("c4 d4 e4")',
    'const melChorus = note("g4 d4 c4")',
    'const bassVerse = note("c2 ~ g2")',
    'const bassChorus = note("g2 ~ c2")',
    'mel: arrange([1, melIntro], [2, melVerse], [2, melChorus]).s("sine")',
    'bass: arrange([1, silence], [2, bassVerse], [2, bassChorus]).s("triangle")',
  ].join("\n");
  const pickup = { units: [1, 1] };
  const id = await createSketch(page, "Around the bend", code, {
    bpm: 120,
    meter: "3/4",
    analysis: {
      pickup,
      bars: 5,
      bpm: 120,
      durationSec: 6.5,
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
  const arrange = page.getByRole("button", { name: "Arrange sections" });
  const dialog = page.getByRole("dialog", { name: "Arrange sections" });
  await arrange.click();
  const bass = dialog.getByTestId("carve-bass-2");
  await bass.uncheck();
  await dialog.getByRole("button", { name: "Close" }).last().click();
  await arrange.click();
  await expect(bass).not.toBeChecked();
  const listen = dialog.getByRole("button", { name: "Hear the transition" });
  const position = dialog.getByTestId("finish-position");
  await listen.click();
  await expect(position).toHaveText("Section 2 · Bar 1", { timeout: 25000 });
  expect(await rms(page, 400)).toBeGreaterThan(0.001);
  await dialog.getByRole("button", { name: "Stop" }).click();
  await dialog.getByRole("combobox", { name: "Transition" }).selectOption("1");
  await listen.click();
  await expect(position).toHaveText("Section 2 · Bar 1");
  await expect(position).toHaveText("Section 3 · Bar 3", { timeout: 10000 });
  await bass.check();
  await expect(position).toHaveCount(0);
  await bass.uncheck();
  await dialog.getByTestId("shelve").click();
  await expect(dialog.getByTestId("finish-shelved")).toHaveText("Around the bend");
  const saved = (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body.versions.at(-1);
  expect(saved).toMatchObject({
    code: code.replace("[2, bassChorus]", "[2, silence /* bassChorus */]"),
    meter: "3/4",
    bpm: 120,
    analysis: { pickup, bars: 5, durationSec: 6.5 },
  });
});

test("zero-gain and unreadable music stay in the editor until repaired", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const code = 'setcpm(120/4)\nmel: arrange([2, note("d4")], [2, note("c4")]).s("sine").gain(0)';
  const id = await createSketch(page, "The quiet one", code);
  await openSketch(page, id);
  await allStudioTools(page);
  const arrange = page.getByRole("button", { name: "Arrange sections" });
  const dialog = page.getByRole("dialog", { name: "Arrange sections" });
  await arrange.click();
  await dialog.getByTestId("shelve").click();
  await expect(dialog.getByRole("alert")).toContainText("silent");
  await dialog.getByRole("button", { name: "Close" }).last().click();
  await page.locator(".cm-content").first().click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(code.replace('note("c4")', "missingPhrase"));
  await arrange.click();
  await dialog.getByTestId("shelve").click();
  await expect(dialog.getByRole("alert")).toContainText("couldn’t read");
  await expect(dialog.getByTestId("finish-shelved")).toHaveCount(0);
  const saved = (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body.versions;
  expect(saved.every((v) => v.note !== "Finished anyway")).toBe(true);
});
