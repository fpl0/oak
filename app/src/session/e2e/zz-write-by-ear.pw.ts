import type { Goal, TranscriptionDetail } from "@oak/api";
import { expect, type Page, test } from "@playwright/test";
import { makeWav } from "../../transcribe/e2e/wav.ts";
import { api, expectNoOverflow, travel } from "./support.ts";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
});

async function write(page: Page, notes: string) {
  const editor = page.locator(".cm-content").first();
  const part = `mel: note("${notes}").s("piano")`;
  await editor.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(`setcpm(120/4)\n${part}`);
  await expect(editor).toContainText(part);
  return part;
}

test("write by ear from a blank, with an editable recall step and no added notes", async ({ page }) => {
  await page.goto("/goals");
  await page.getByRole("button", { name: /Compose from scratch/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Studio sketch")).toHaveValue("new-blank");
  await dialog.getByLabel("Goal name").fill("Crossing the canal");
  await dialog.getByLabel("Step 3", { exact: true }).fill("I can sing the low answer from memory.");
  await dialog.getByRole("button", { name: "Create goal and sketch" }).click();
  const card = page.getByTestId("goal").filter({ hasText: "Crossing the canal" });
  await expect(card).toContainText("I can sing the low answer");
  await card.getByRole("link", { name: "Open sketch" }).click();
  await expect(page.getByTestId("sketch-goal")).toContainText("Hum or tap an idea", { timeout: 30000 });
  await expect(page.locator(".cm-content").first()).toContainText("setcpm(");
  await expect(page.locator(".cm-content").first()).not.toContainText("note(");
});

test("one goal keeps an imported phrase, a return by ear and the Studio variation together", async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  // Today shows onboarding in a clean profile. This return visit also runs on its own.
  await api(request, "PUT", "/api/profile", { onboardedAt: new Date().toISOString() });
  const title = "The turn after A";
  const goals = async () => (await api<{ items: Goal[] }>(request, "GET", "/api/goals")).items;
  const before = (await goals()).length;
  await page.goto("/goals");
  await page.getByRole("button", { name: /Transcribe and vary/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Goal name").fill(title);
  await dialog.getByLabel(/Pin to Today/).check();
  await dialog.getByRole("button", { name: "Create goal" }).click();
  const card = page.getByTestId("goal").filter({ hasText: title });
  await card.getByRole("link", { name: "Open Transcribe" }).click();
  const step = page.getByTestId("project-step");
  await expect(step).toContainText(title);
  await page
    .getByTestId("import")
    .locator("input[type=file]")
    .setInputFiles({
      name: "autumn_turn.wav",
      mimeType: "audio/wav",
      buffer: makeWav({ bpm: 120, bars: 4 }),
    });
  await expect(page.getByTestId("project-title")).toHaveText("autumn turn", { timeout: 30000 });
  const projectUrl = page.url();
  const id = new URL(projectUrl).pathname.split("/").pop();
  if (!id) throw new Error("Missing recording project");
  const project = () => api<TranscriptionDetail>(request, "GET", `/api/transcriptions/${id}`);
  await step.getByRole("button", { name: "Link this recording" }).click();
  await expect(step.getByRole("button", { name: "Finish step" })).toBeVisible();
  expect((await goals())[0]?.steps.map((s) => s.transcriptionId)).toEqual([id, id, undefined, undefined]);
  await page.getByTestId("bpm-input").fill("120");
  await expect.poll(async () => (await project()).bpm).toBe(120);
  await page.getByRole("button", { name: "Bar 1 starts here" }).click();
  await expect(page.getByTestId("transport-play")).toBeEnabled();
  const phrase = await write(page, "<a3 c4>");
  const save = step.getByRole("button", { name: "Save version and finish step" });
  await expect(save).toBeVisible();
  // The goal can be visited safely while the tab has a recovery copy.
  await expect(page.getByTestId("recording-draft")).toContainText("kept in this tab");
  await step.getByRole("link", { name: /All goals/ }).click();
  await expect(page).toHaveURL(/\/goals#goal-/);
  await page.goBack();
  await expect(page).toHaveURL(projectUrl);
  await expect(page.getByTestId("recording-draft")).toContainText("restored in this tab");
  await expect(page.locator(".cm-content").first()).toContainText(phrase);
  expect((await project()).currentVersion).toBe(0);
  // A full tab store leaves the next edit without a recovery copy. Leaving via
  // the same goal link must now ask, and Cancel must preserve the newer music.
  await page.evaluate(() => {
    const store = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === sessionStorage && key.startsWith("oak.transcribe.draft.")) {
        throw new DOMException("Test tab full", "QuotaExceededError");
      }
      return store.call(this, key, value);
    };
  });
  const changed = await write(page, "<a3 d4>");
  await expect(page.getByTestId("recording-draft")).toContainText("before leaving");
  const leaving = page.waitForEvent("dialog", { timeout: 10000 });
  const click = step.getByRole("link", { name: /All goals/ }).click();
  const prompt = await leaving;
  expect(prompt.message()).toMatch(/without saving/);
  await prompt.dismiss();
  await click;
  await expect(page).toHaveURL(projectUrl);
  await expect(page.locator(".cm-content").first()).toContainText(changed);
  await write(page, "<a3 c4>");
  expect((await goals())[0]?.progress).toBe(0);
  // A failed save must leave both the code and the unchecked step in place.
  await page.route(`**/api/transcriptions/${id}/versions`, (route) => route.abort(), { times: 1 });
  await save.click();
  await expect(save).toBeEnabled();
  await expect(page.getByTestId("version-state")).toHaveText("Unsaved code");
  expect((await goals())[0]?.progress).toBe(0);
  await save.click();
  await expect(step).toContainText("1 of 4 steps");
  expect((await project()).versions.at(-1)?.code).toContain(phrase);
  travel(1);
  try {
    await page.goto("/");
    const today = page.getByTestId("goal-glance");
    await expect(today).toContainText("sing or tap it before pressing play", { timeout: 30000 });
    const recording = today.getByRole("link", { name: /autumn turn/ });
    await recording.click();
    await expect(page).toHaveURL(projectUrl);
    await expect(page.locator(".cm-content").first()).toContainText(phrase);
    const both = page.getByRole("radio", { name: "Both" });
    await both.click();
    const play = page.getByTestId("transport-play");
    await play.click();
    await expect(play).toHaveAccessibleName(/Pause/);
    await play.click();
    const answer = await write(page, "<a3 d4>");
    await save.click();
    await expect(step).toContainText("2 of 4 steps");
    await expect(step.getByRole("button", { name: "Finish step" })).toHaveCount(0);
    await page.goto("/");
    await today.getByRole("link", { name: /Copy to Studio from/ }).click();
    await expect(page).toHaveURL(projectUrl);
    const variation = page.getByTestId("transcription-variation");
    await step.getByRole("button", { name: "Go to Write in Studio" }).click();
    await expect(variation.getByLabel(/Link this Studio copy/)).toBeInViewport();
    await expect(variation.getByLabel(/Link this Studio copy/)).toBeChecked();
    await expect(variation.getByText(/three-step goal/)).toHaveCount(0);
    await variation.getByRole("button", { name: "Write in Studio" }).click();
    const sketchGoal = page.getByTestId("sketch-goal");
    await expect(sketchGoal).toContainText(title, { timeout: 30000 });
    const sketchUrl = page.url();
    await expect(page.locator(".cm-content").first()).toContainText(answer);
    await write(page, "<a3 [d4 c4]>");
    await page.keyboard.press("ControlOrMeta+s");
    await page.getByTestId("version-name").fill("Turn back down");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("version-row").first()).toContainText("v2 · Turn back down");
    await page.getByRole("button", { name: "Compare with version 1" }).click();
    const comparison = page.getByTestId("matched-version-compare");
    await comparison.getByTestId("compare-b").click();
    await expect(comparison.getByTestId("compare-b")).toHaveAttribute("aria-pressed", "true", {
      timeout: 30000,
    });
    await comparison.getByTestId("compare-a").click();
    await expect(comparison.getByTestId("compare-a")).toHaveAttribute("aria-pressed", "true");
    await comparison.getByRole("button", { name: "Stop" }).click();
    await sketchGoal.getByRole("button", { name: "Finish step" }).click();
    await sketchGoal.getByRole("link", { name: "Open Today" }).click();
    await expect(today).toContainText("Without the recording or code");
    await expect(recording).toHaveAttribute("href", new URL(projectUrl).pathname);
    await expect(today.getByRole("link", { name: "Open sketch" })).toHaveAttribute(
      "href",
      new URL(sketchUrl).pathname,
    );
    await today.getByRole("button", { name: "Finish step" }).click();
    await expect(today).toContainText("Goal reached");
    const after = await goals();
    expect(after).toHaveLength(before + 1);
    expect(after[0]).toMatchObject({
      title,
      progress: 4,
      sketchId: new URL(sketchUrl).pathname.split("/").pop(),
    });
    const versions = (await project()).versions;
    expect(versions).toHaveLength(2);
    expect(versions.at(-1)?.code).toContain(answer);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/goals");
    await expect(card.getByRole("link", { name: /autumn turn/ })).toBeVisible();
    await expectNoOverflow(page);
    // Existing recording can be selected before creating a second project. Cancelling leaves it untouched.
    await page.getByRole("button", { name: /Transcribe and vary/ }).click();
    await dialog.getByLabel(/Recording for Transcribe steps/).selectOption(id);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    expect(await goals()).toEqual(after);
    const sketchId = after[0]?.sketchId;
    if (!sketchId) throw new Error("Missing linked copy");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole("button", { name: /Transcribe and vary/ }).click();
    await dialog.getByLabel("Goal name").fill("Rehearse the opening");
    await dialog.getByLabel(/Recording for Transcribe steps/).selectOption(id);
    await dialog.getByLabel("Studio sketch").selectOption(sketchId);
    await dialog.getByRole("button", { name: "Create goal" }).click();
    const later = page.getByTestId("goal").filter({ hasText: "Rehearse the opening" });
    await later.getByRole("link", { name: /autumn turn/ }).click();
    await expect(step).toContainText("Rehearse the opening");
    await variation.getByText("Start another variation").click();
    await expect(variation.getByRole("checkbox")).toHaveCount(0);
    page.once("dialog", async (d) => {
      expect(d.message()).toMatch(/recording link/);
      await d.accept();
    });
    await page.getByTestId("transcribe-project").getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page).toHaveURL(/\/transcribe$/);
    await page.goto("/goals");
    await expect(later.getByRole("link", { name: "Open Transcribe" })).toBeVisible();
    await expect(card.getByRole("link", { name: /autumn turn/ })).toHaveCount(0);
    await expect(card.getByRole("link", { name: "Open sketch" })).toHaveAttribute(
      "href",
      new URL(sketchUrl).pathname,
    );
    await expect(card).toContainText("4 of 4 steps");
  } finally {
    travel(0);
  }
});
