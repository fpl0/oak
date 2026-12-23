import { expect, test } from "@playwright/test";
import { FULL_LOOP } from "../examples.ts";

test.beforeEach(async ({ page }) => {
  await page.goto("/?example=full-loop");
  await page.waitForSelector("[data-testid=workbench][data-analysis=ready]");
  await page.locator("[data-testid=workbench] .cm-content").click();
});
test("follow a melody across chords and rests, complete a scale step, then double a hit", async ({
  page,
}) => {
  const tools = page.getByTestId("live-tools");
  const hits = tools.getByTestId("live-rhythm").getByRole("button");
  const code = page.locator("[data-testid=workbench] .cm-content");
  await page.keyboard.press("ControlOrMeta+End");
  await expect(hits).toHaveText(["D4", "F4", "A4", "F4"]);
  await hits.first().click();
  await expect(tools.locator(".oak-live-chord")).toHaveText("Dm7");
  await expect(tools.locator('[data-chord="true"]')).toHaveText(["C4", "D4", "F4", "A4"]);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Control+Space");
  await expect(page.locator(".cm-tooltip-autocomplete")).toContainText("Dm7");
  await page.keyboard.press("Tab");
  await expect(code).toContainText("[0 3 5 3]");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(code).toContainText("[1 3 5 3]");
  await hits.first().click();
  await tools.getByRole("button", { name: "Double" }).click();
  await expect(code).toContainText("[1*2 3 5 3]");
  await expect(hits).toHaveCount(5);
  await tools.getByRole("button", { name: "Next pattern bar" }).click();
  await expect(hits).toHaveText(["G4", "F4", "D4"]);
  await hits.first().click();
  await expect(tools.locator(".oak-live-chord")).toHaveText("G7");
  await page.keyboard.press("Alt+Shift+Enter");
  await expect(tools.getByRole("button", { name: "Stop preview" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tools.getByRole("button", { name: "Stop preview" })).toHaveCount(0);
  await page.setViewportSize({ width: 365, height: 795 });
  expect(await tools.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await page.getByLabel("read-only").check();
  await expect(tools).toHaveCount(0);
  await expect(page.locator(".oak-dial")).toHaveCount(0);
});

test("completing in the middle of a pitch replaces its accidental and octave together", async ({ page }) => {
  const code = page.locator("[data-testid=workbench] .cm-content");
  const text = `${FULL_LOOP.slice(0, FULL_LOOP.indexOf("mel:"))}mel: note("f#4 [e4 g4] ~ a4").s("triangle")`;
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(text);
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-analysis", "ready");
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("Home");
  for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Control+Space");
  await expect(page.locator(".cm-tooltip-autocomplete")).toContainText("C4");
  await page.keyboard.press("Tab");
  await expect(code).toContainText('note("c4 [e4 g4] ~ a4")');
});

test("Shift-click compares a phrase in place, Escape discards it and one undo restores it", async ({
  page,
}) => {
  const t = page.getByTestId("live-tools");
  const code = page.locator("[data-testid=workbench] .cm-content");
  const hits = t.getByTestId("live-rhythm").getByRole("button");
  const button = (name: string) => t.getByRole("button", { name, exact: true });
  await page.keyboard.press("ControlOrMeta+End");
  await hits.first().click();
  await hits.last().click({ modifiers: ["Shift"] });
  await button("Reverse").click();
  await expect(t.locator(".oak-phrase-line code")).toHaveText(["1 3 5 3", "3 5 3 1"]);
  await expect(t.locator(".oak-phrase-line").last().locator("[data-sounding]")).toHaveCount(1);
  await expect(code).toContainText("[1 3 5 3]");
  await button("Original").click();
  await expect(t.locator(".oak-phrase-line").first().locator("[data-sounding]")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(button("Apply variation")).toHaveCount(0);
  await expect(code).toBeFocused();
  await expect(code).toContainText("[1 3 5 3]");
  await button("+1 step").click();
  await expect(t.locator(".oak-phrase-line").last().locator("code")).toHaveText("2 4 6 4");
  await page.setViewportSize({ width: 365, height: 795 });
  expect(await t.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await button("Apply variation").click();
  await expect(code).toContainText("[2 4 6 4]");
  await expect(hits).toHaveText(["E4", "G4", "B4", "G4"]);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(code).toContainText("[1 3 5 3]");
  await expect(hits).toHaveText(["D4", "F4", "A4", "F4"]);
});

test("Follow pages on the audio clock until the musician selects a note", async ({ page }) => {
  const t = page.getByTestId("live-tools");
  const follow = t.getByRole("button", { name: "Follow", exact: true });
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(t.locator(".oak-live-state")).toHaveText("Playing", { timeout: 15000 });
  await follow.click();
  await expect(t.locator(".oak-live-pager")).toContainText("Bar 2", { timeout: 8000 });
  await t.getByTestId("live-rhythm").getByRole("button").first().click();
  await expect(follow).toHaveAttribute("aria-pressed", "false");
  await expect(t.locator(".oak-live-pager")).toContainText("Bar 2");
  await page.keyboard.press("ControlOrMeta+.");
});

test("replacing a pending Run restores the last heard version and skips the superseded one", async ({
  page,
}) => {
  const t = page.getByTestId("live-tools");
  const code = page.locator("[data-testid=workbench] .cm-content");
  const state = t.locator(".oak-live-state");
  const set = async (pitch: string) => {
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(`setcpm(60/4)\nmel: note("${pitch}*4").s("triangle")`);
  };
  await set("c4");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(state).toHaveText("Playing");
  await set("e4");
  await expect(state).toHaveText("Draft");
  await expect(t.locator(".oak-live-head")).toBeHidden();
  await page.keyboard.press("ControlOrMeta+Alt+Enter");
  await expect(state).toHaveText("Queued");
  await set("g4");
  await expect(state).toHaveText("Draft");
  await expect(t).toContainText("An earlier edit is queued");
  await page.keyboard.press("ControlOrMeta+Alt+Enter");
  await expect(state).toHaveText("Queued");
  await expect(code).toContainText("g4*4");
  await expect(page.getByTestId("roll-stale").first()).toContainText("Playing a different version");
  await expect(state).toHaveText("Playing", { timeout: 7500 });
  await expect(page.getByTestId("roll-stale")).toHaveCount(0);
  await t.getByRole("button", { name: "Restore" }).click();
  await expect(code).toContainText("c4*4");
  await page.keyboard.press("ControlOrMeta+.");
});
