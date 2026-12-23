import { expect, stepIs, test } from "./support.ts";
import { noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("the drum grid and keyboard answer stay in sync without jumping to the editor", async ({ page }) => {
  await seed(page, "after U01.L03");
  await page.goto("/learn/U01.L04?step=S4");
  await stepIs(page, "S4");
  const grid = page.getByTestId("beat-grid");
  const hit = grid.getByRole("button", { name: /^Hi-hat, bar 1, beat 1, subdivision 2.*Choose as answer/ });
  const select = page.getByRole("combobox", { name: /select a note by keyboard/i });
  await expect(grid).toContainText("Select a hit as your answer");
  await hit.focus();
  await hit.press("Space");
  await expect(hit).toHaveAttribute("aria-pressed", "true");
  await expect(hit).toBeFocused();
  await expect(select.locator("option:checked")).toContainText("beat 1&");
  await select.focus();
  await select.selectOption({ index: 1 });
  await expect(hit).toHaveAttribute("aria-pressed", "false");
  await expect(select).toBeFocused();
  await expect(grid.getByRole("button", { pressed: true, name: /^Kick/ })).toHaveCount(1);
});

test("the drum grid follows the sound, and the guide explains code in place", async ({ page }) => {
  await seed(page, "after U00.L02");
  await page.goto("/learn/U01.L01?step=S1");
  await stepIs(page, "S1");
  const grid = page.getByTestId("beat-grid");
  await expect(grid.getByRole("button", { name: /^Kick, bar 1, beat 1\./ })).toBeVisible();
  await page.getByRole("button", { name: "Read the code" }).click();
  await page.locator('[data-tool="tb.s"]').click();
  await expect(page.getByTestId("pattern-meaning")).toContainText("sounds by name");
  await page.getByRole("button", { name: "Read the code" }).click();
  await page.getByTestId("play-toggle").click();
  await expect(grid.locator("button[data-playing]").first()).toBeVisible();
  await page.getByTestId("mute-drums").click();
  await expect(grid.getByRole("button", { name: /^Kick, .*muted/ }).first()).toBeVisible();
  await page.getByTestId("play-toggle").click();
  await expect(grid.locator("[data-playing]")).toHaveCount(0);
});

test("a learner can audition and reverse an edit without exposing the investigation answer", async ({
  page,
}) => {
  await seed(page, "after U00.L02");
  await page.goto("/learn/U01.L01?step=S4");
  await stepIs(page, "S4");
  await expect(page.getByRole("button", { name: "Read the code" })).toHaveCount(0);
  const code = page.getByTestId("editor-root").locator(".cm-content");
  await page.getByTestId("play-toggle").click();
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-playing", "1");
  await code.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText('setcpm(70/4)\ndrums: s("bd sd bd sd")');
  await page.getByTestId("play-changes").click();
  await expect(page.getByTestId("play-changes")).toHaveCount(0);
  await expect(page.getByTestId("tempo")).toContainText("70 BPM");
  await page.getByRole("button", { name: "Restore starter" }).click();
  await expect(code).toContainText("setcpm(132/4)");
  await page.getByRole("button", { name: "Bring back my edit" }).click();
  await expect(code).toContainText("setcpm(70/4)");
  await noOverflow(page);
});

test("a listening comparison explains the difference after both full loops, in either order", async ({
  page,
}) => {
  await seed(page, "after U01.L02");
  await page.goto("/learn/U01.L03?step=S1");
  await stepIs(page, "S1");
  const explanation = page.getByTestId("on-pass");
  const progress = page.getByTestId("listen-progress");
  const first = page.getByRole("button", { name: /^Play Loop 1,/ });
  await expect(explanation).toHaveCount(0);
  await expect(page.getByTestId("recall-cue")).toContainText("missing part");
  const editor = page.getByTestId("editor-root");
  await expect(editor).toBeHidden();
  await expect(page.getByTestId("beat-grid")).toBeHidden();
  await first.click();
  await page.getByRole("button", { name: /^Stop Loop 1,/ }).click();
  await page.getByRole("button", { name: /^Play Loop 2,/ }).click();
  await expect(page.getByRole("button", { name: /^Stop Loop 2,.*heard/ })).toBeVisible({ timeout: 20000 });
  await expect(progress).toHaveText("1 of 2 heard");
  await expect(explanation).toHaveCount(0);
  await first.click();
  await expect(progress).toContainText("Both heard", { timeout: 20000 });
  await expect(explanation).toHaveCount(0);
  await page.getByRole("button", { name: "Show Strudel" }).click();
  await expect(editor).toBeVisible();
  await expect(page.getByTestId("beat-grid")).toBeVisible();
  await expect(explanation).toContainText("The second groove lost its snare", { timeout: 20000 });
  await page.getByRole("button", { name: "Listen without looking" }).click();
  await expect(editor).toBeHidden();
  await expect(explanation).toHaveCount(0);
  await expect(progress).toContainText("Both heard");
  await noOverflow(page);
});

test("a prediction stays hidden until the learner commits and listens, and clears on retry", async ({
  page,
}) => {
  await seed(page, "after U00.L02");
  await page.goto("/learn/U01.L01?step=S3");
  await stepIs(page, "S3");
  const result = page.getByTestId("prediction-result");
  await expect(page.getByTestId("predict-outcome")).toHaveCount(0);
  await expect(page.getByText("lock in my guess", { exact: true }).first()).toBeVisible();
  await page.locator('[data-option="slower"]').click();
  await page.getByTestId("check").click();
  await expect(result).toHaveCount(0);
  await expect(page.getByTestId("predict-outcome")).toContainText("Before you continue, play the whole loop");
  await page.getByTestId("play-toggle").click();
  await expect(result).toContainText("The same groove, faster", { timeout: 10000 });
  await page.getByTestId("result-retry").click();
  await expect(result).toHaveCount(0);
  await expect(page.getByTestId("predict-outcome")).toHaveCount(0);
});

test("a tune reused for transcription keeps the source out of the editor and guide", async ({ page }) => {
  await seed(page, "after U03.L09");
  await page.goto("/learn/U03.L10?step=S1");
  await stepIs(page, "S1");
  await expect(page.getByTestId("play-toggle")).toBeVisible();
  await expect(page.getByTestId("editor-root")).toBeHidden();
  await expect(page.getByRole("button", { name: "Show Strudel" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Read the code" })).toHaveCount(0);
  await page.getByTestId("play-toggle").click();
  await expect(page.getByTestId("on-pass")).toContainText("starts on home", { timeout: 20000 });
  await expect(page.getByTestId("editor-root")).toBeHidden();
  await noOverflow(page);
});
