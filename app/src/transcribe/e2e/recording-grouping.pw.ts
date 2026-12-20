import type { SketchDetail, TranscriptionDetail } from "@oak/api";
import { expect, test } from "@playwright/test";
import { api, seed } from "./support.ts";

test("try another 7/8 grouping over the recording and keep the draft, tempo and first reading", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await seed(page, "own-audio project");
  await page.goto("/transcribe");
  await page.getByText("No file? Try an Oak recording").click();
  await page.getByLabel("Pick by title").selectOption("ear.linnet");
  await page.getByRole("button", { name: "New blank take" }).click();
  await expect(page.getByTestId("project-title")).toHaveText("Linnet", { timeout: 30000 });
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30000 });
  const path = `/transcriptions/${page.url().split("/").pop()}`;
  const read = async () => (await api<TranscriptionDetail>(page, "GET", path)).body;
  const grid = { meter: "7/8", bpm: 154, downbeatS: 0 };
  expect((await api(page, "PATCH", path, grid)).status).toBe(200);
  await page.reload();
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30000 });
  const saved = page.getByLabel("Group the count");
  await expect(saved).toHaveValue("2+2+3");
  const cm = page.locator(".cm-content").first();
  const code = 'bass: note("a2@3 e3@2 a2@2")';
  await cm.click();
  await page.keyboard.insertText(code);
  await page.getByRole("button", { name: "Find one note" }).click();
  const pitch = page.getByTestId("find-pitch");
  const next = pitch.getByRole("button", { name: "Next step of the count" });
  await next.click();
  await next.click();
  await pitch.getByRole("button", { name: "Keep this note" }).click();
  await expect(pitch).toContainText("Kept c4 at Bar 1 · beat 2.");
  const disclosure = page.getByRole("button", { name: "Hear count over recording" });
  await disclosure.click();
  const count = page.getByRole("region", { name: "Count over recording" });
  const trial = count.getByLabel("Try a grouping");
  await expect(count.getByRole("button", { name: "Stop count" })).toBeFocused();
  await count.getByRole("button", { name: "Close count" }).click();
  await expect(disclosure).toBeFocused();
  await page.keyboard.press("Enter");
  await trial.selectOption("3+2+2");
  await expect(count.locator('[aria-current="step"]')).toHaveCount(1);
  expect(
    await count
      .locator("[data-count-weight]")
      .evaluateAll((ticks) => ticks.map((t) => t.getAttribute("data-count-weight"))),
  ).toEqual(["down", "division", "division", "group", "division", "group", "division"]);
  await expect(saved).toHaveValue("2+2+3");
  expect((await read()).settings?.countGrouping).toBeUndefined();
  await count.getByRole("button", { name: "Use 3+2+2" }).click();
  await expect(saved).toHaveValue("3+2+2");
  await expect(pitch).toContainText("Kept c4 at Bar 1 · beat 1 · 3.");
  await expect(cm).toHaveText(code);
  await expect(page.getByTestId("version-state")).toHaveText("Unsaved code");
  expect(await read()).toMatchObject({ ...grid, settings: { countGrouping: [3, 2, 2] } });
  await expect(disclosure).toBeFocused();
  await page.keyboard.press("ControlOrMeta+s");
  const copy = page.getByTestId("transcription-variation");
  await expect(copy).toContainText("copy covers 8 bars");
  const check = page.getByTestId("by-ear");
  const click = (name: string) => check.getByRole("button", { name, exact: true }).click();
  await click("Check by ear");
  await click("Check my count");
  await expect(check).toContainText("Your bars line up. Oak accents different ticks.");
  await expect(check).not.toContainText("2+2+3");
  await expect.poll(async () => (await read()).settings?.firstCheck?.countGrouping).toEqual([3, 2, 2]);
  await page.reload();
  await expect(saved).toHaveValue("3+2+2");
  await click("Check by ear");
  await click("Show Oak’s count");
  await click("Use this count");
  await expect(saved).toHaveValue("2+2+3");
  expect((await read()).settings?.firstCheck?.countGrouping).toEqual([3, 2, 2]);
  await saved.selectOption("2+3+2");
  await expect.poll(async () => (await read()).settings?.countGrouping).toEqual([2, 3, 2]);
  await expect(
    page.getByText("The grid marks the eighths in their groups (2+3+2)", { exact: false }),
  ).toBeVisible();
  await copy.getByRole("button", { name: "Write in Studio" }).click();
  await expect(page).toHaveURL(/\/studio\/[^/?]+$/);
  const sketch = await api<SketchDetail>(page, "GET", `/sketches/${page.url().split("/").at(-1)}`);
  expect(sketch.body.versions[0]).toMatchObject({ code, analysis: { bars: 8, countGrouping: [2, 3, 2] } });
  await page.reload();
  const all = page.getByTestId("studio-tools").getByRole("radio", { name: "All tools" });
  if (!(await all.isChecked())) await all.click();
  await expect(saved).toHaveValue("2+3+2");
  await expect(cm).toHaveText(code);
});
