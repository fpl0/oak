import type { SketchDetail } from "@oak/api";
import { lintOak } from "@oak/grader";
import { expect, type Page, test } from "@playwright/test";
import { toolbox } from "../../../../content/toolbox.ts";
import { ONBOARDING_LOOP } from "../../onboarding/loop.ts";
import { api, createSketch, openSketch, rms, WB } from "./helpers.ts";

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(12000);
  await page.routeWebSocket(/.*/, () => {});
  expect((await api(page, "POST", "/dev/seed", { point: "fresh" })).status).toBe(200);
});

function selectTools(page: Page, name: string) {
  return page.getByTestId("studio-tools").getByRole("radio", { name, exact: true }).click();
}
async function hear(page: Page) {
  const transport = page.getByTestId("transport");
  await transport.getByRole("button", { name: "Play", exact: true }).click();
  await expect(transport.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
  expect(await rms(page, 1100)).toBeGreaterThan(0.001);
}

test("a first melody can be heard, edited, compared and turned into two parts", async ({ page }, info) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Try four notes" }).click();
  await expect(page.locator(`${WB}[data-analysis=ready]`)).toBeVisible({ timeout: 60000 });
  await expect(page.getByRole("textbox", { name: "Strudel code" })).toContainText("c4 d4 e4 g4");
  const guide = page.getByTestId("first-notes");
  await expect(guide).toContainText("Press Play");
  await expect(page.getByTestId("bar-counter")).toHaveText("Beat 1 of 4");
  await expect(page.getByTestId("loop-control")).toBeHidden();
  await expect(page.getByTestId("locked-hints")).toBeHidden();
  await hear(page);
  await expect(guide).toContainText("Stop");
  await page.getByTestId("play-toggle").click();
  await expect(guide).toContainText("type c4");
  await guide.getByRole("button", { name: "Select g4" }).click();
  await page.keyboard.insertText("c");
  await hear(page);
  await expect(guide).toContainText("as c3");
  await page.getByTestId("play-toggle").click();
  await guide.getByRole("button", { name: "Select c", exact: true }).click();
  await page.keyboard.insertText("c4");
  await expect(page.locator(".cm-content")).toContainText("c4 d4 e4 c4");
  await hear(page);
  await expect(page.getByTestId("save-state")).toContainText("Saved v3");
  await expect(guide).toContainText("Press Stop to compare");
  await page.getByTestId("play-toggle").click();
  await expect(guide).toContainText("C4 is lower than G4. C4 now repeats");
  await page.screenshot({ path: info.outputPath("hear-edit.png") });
  await guide.getByRole("button", { name: "Hear original" }).click();
  expect(await rms(page, 1000)).toBeGreaterThan(0.001);
  await guide.getByRole("button", { name: "Hear mine" }).click();
  await expect(guide.getByRole("button", { name: "Stop mine" })).toBeVisible();
  expect(await rms(page, 1000)).toBeGreaterThan(0.001);
  await expect(page.getByTestId("save-state")).toContainText("Saved v3");
  await page.reload();
  await expect(guide).toContainText("Compare your saved ending", { timeout: 30000 });
  await expect(guide.getByRole("button", { name: "Hear original" })).toBeVisible();
  await guide.getByRole("button", { name: "Hear mine" }).click();
  expect(await rms(page, 1000)).toBeGreaterThan(0.001);
  await expect(page.getByTestId("save-state")).toContainText("Saved v3");
  await guide.getByRole("button", { name: "Add a beat" }).click();
  await expect(page.locator(".cm-content")).toContainText("bd hh ~ hh");
  await hear(page);
  await expect(page.locator("[data-studio-stage=layers]")).toBeVisible();
  await expect(page.getByTestId("loop-control")).toBeVisible();
  await expect(page.getByTestId("solo-mel")).toBeVisible();
  await expect(page.getByTestId("save-state")).toContainText("Saved v4");
  const beat = page.getByTestId("first-beat");
  await expect(beat).toContainText("leaves beat 3 silent");
  await expect(page.getByTestId("locked-hints")).toBeHidden();
  await expect(page.getByTestId("version-history")).not.toContainText("tools ahead");
  await page.getByTestId("solo-drums").click();
  await page.getByTestId("clear-solo").click();
  await page.getByTestId("play-toggle").click();
  await beat.getByRole("button", { name: "Select ~" }).click();
  await page.keyboard.insertText("bd");
  await expect(page.locator(".cm-content")).toContainText("bd hh bd hh");
  await hear(page);
  await expect(beat).toContainText("Two kicks");
  await expect(page.getByTestId("save-state")).toContainText("Saved v5");
  await page.getByTestId("play-toggle").click();
  await beat.getByRole("button", { name: "Answer over this beat" }).click();
  const reply = page.getByTestId("two-bars");
  await expect(reply).toContainText("The melody repeats");
  const cm = page.locator(".cm-content");
  await expect(cm).toContainText("c4 d4 e4 c4 c4 d4 e4 c4");
  await expect(page.getByRole("combobox", { name: "Length", exact: true })).toHaveValue("2");
  await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe("c4");
  await page.keyboard.insertText("g4");
  await expect(reply).toContainText("Bar 2 ends higher than bar 1");
  await expect(cm).toContainText("c4 d4 e4 c4 c4 d4 e4 g4");
  await expect(cm).toContainText("bd hh bd hh");
  await reply.getByRole("button", { name: "Hear both bars" }).click();
  await expect(reply.getByRole("button", { name: "Stop both bars" })).toBeVisible();
  expect(await rms(page, 700)).toBeGreaterThan(0.001);
  await expect(page.getByTestId("roll-stale")).toBeHidden();
  await expect(reply).toContainText("Bar 2 · Listen for the reply");
  await expect(page.getByTestId("bar-counter")).toHaveText(/^2\./);
  await expect(page.getByTestId("play-toggle")).toHaveAttribute("aria-label", "Stop");
  await page.getByTestId("play-toggle").click();
  await expect(reply.getByRole("button", { name: "Hear both bars" })).toBeVisible();
  await expect(page.getByTestId("roll-stale")).toBeVisible();
  await expect(page.getByTestId("save-state")).not.toContainText("Saved v6");
  await reply.getByRole("button", { name: "Select final step" }).click();
  await page.keyboard.insertText("~");
  await expect(reply).toContainText("gap at the end");
  await hear(page);
  await expect(page.getByTestId("locked-hints")).toBeHidden();
  await expect(page.getByTestId("save-state")).toContainText("Saved v6");
  await page.getByTestId("play-toggle").click();
  await expect(reply.getByRole("button", { name: "Hear both bars" })).toBeEnabled();
  await page.screenshot({ path: info.outputPath("beat-reply.png") });
  // Visiting Settings to disable the tutor should leave the unfinished
  // answer and its listening controls together on return.
  await reply.getByRole("button", { name: "Select final step" }).click();
  await page.keyboard.insertText("d4");
  await expect(page.getByTestId("save-state")).toContainText("Draft on this device");
  await page.locator('a[data-nav="settings"]').click();
  await expect(page).toHaveURL(/\/settings/);
  await page.goBack();
  await expect(cm).toContainText("c4 d4 e4 c4 c4 d4 e4 d4", { timeout: 30000 });
  await expect(reply.getByRole("button", { name: "Hear both bars" })).toBeVisible();
  await expect(reply).toContainText("Bar 2 ends higher than bar 1");
});

test("a blank sketch keeps its live buffer, selection, play state and undo across tool changes", async ({
  page,
}) => {
  const id = await createSketch(page, "Try it", "setcpm(90/4)\n");
  await openSketch(page, id);
  await page.getByRole("button", { name: "Add four notes" }).click();
  await hear(page);
  const editor = await page.locator(".cm-content").elementHandle();
  await page.getByRole("button", { name: "Select g4" }).click();
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await palette.locator("input").fill("performance");
  await palette.getByText("Show all Studio tools").click();
  await expect(palette).toBeHidden();
  await expect(page.getByTestId("loop-control")).toBeVisible();
  await expect(page.getByTestId("play-toggle")).toHaveAccessibleName("Stop");
  await expect(page.getByLabel("Key: mode").locator("option[value='dorian']")).toHaveCount(1);
  await expect(page.getByLabel("Key: mode").locator("option[value='blues']")).toHaveCount(1);
  await expect(
    page.getByRole("combobox", { name: "Meter", exact: true }).locator("option[value='7/8']"),
  ).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Jam", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Circle", exact: true }).click();
  await expect(page.locator(WB)).toHaveAttribute("data-panels", /circle/);
  await selectTools(page, "Follow course");
  expect(await editor?.evaluate((e) => e.isConnected)).toBe(true);
  await expect(page.getByTestId("play-toggle")).toHaveAccessibleName("Stop");
  await page.getByTestId("play-toggle").click();
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator(".cm-content")).toBeFocused();
  expect(await page.evaluate(() => document.getSelection()?.toString())).toBe("g4");
  await page.keyboard.insertText("d4");
  await expect(page.locator(".cm-content")).toContainText("c4 d4 e4 d4");
  await selectTools(page, "All tools");
  await page.locator(".cm-content").focus();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.locator(".cm-content")).toContainText("c4 d4 e4 g4");
  await page.reload();
  await expect(page.getByTestId("studio-tools").getByRole("radio", { name: "All tools" })).toBeChecked();
  await selectTools(page, "Follow course");
  await expect(page.getByTestId("first-notes")).toBeVisible();
});

for (const originId of ["U00.L01", "U00.L02"] as const) {
  test(`returning to the onboarding loop from ${originId} offers a safe piano edit without claiming the backing`, async ({
    page,
  }) => {
    const previewTools = lintOak(
      ONBOARDING_LOOP,
      {
        profile: "studio",
        unlocked: new Set(),
        allowPreview: true,
        meter: "4/4",
        key: { tonic: "C", mode: "major" },
      },
      toolbox,
    ).lockedTools;
    expect(previewTools.length).toBeGreaterThan(0);
    const id = await createSketch(page, "Sketch 001", ONBOARDING_LOOP, {
      bpm: 92,
      originKind: "lesson-make",
      originId,
      key: { tonic: "C", mode: "major" },
      flags: { lockedTools: [], previewTools: originId === "U00.L01" ? previewTools : [] },
    });
    await page.goto("/studio");
    await expect(page.getByRole("button", { name: "Try four notes" })).toBeVisible({ timeout: 30000 });
    await page
      .getByRole("link", { name: /Sketch 001/ })
      .first()
      .click();
    await expect(page.locator(`${WB}[data-analysis=ready]`)).toBeVisible({ timeout: 60000 });
    const guide = page.getByTestId("first-notes");
    await hear(page);
    await page.getByTestId("play-toggle").click();
    await guide.getByRole("button", { name: "Select last note" }).click();
    await page.keyboard.insertText("0");
    await expect(page.locator(".cm-content")).toContainText("[0 ~ ~ ~]");
    await hear(page);
    await expect(page.getByTestId("save-state")).toContainText("Saved v2");
    await page.getByTestId("play-toggle").click();
    await expect(guide).toContainText("0 plays C.");
    await guide.getByRole("button", { name: "Hear original" }).click();
    expect(await rms(page, 1100)).toBeGreaterThan(0.001);
    await guide.getByRole("button", { name: "Hear mine" }).click();
    expect(await rms(page, 1100)).toBeGreaterThan(0.001);
    await expect(page.getByTestId("locked-hints")).toBeHidden();
    const versions = (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body.versions;
    expect(versions[1]?.flags.lockedTools).toEqual([]);
    expect(versions[1]?.flags.previewTools).toEqual(expect.arrayContaining(previewTools));
  });
}

test("move the note in bar four and hear both rhythms before saving", async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const id = await createSketch(page, "Sketch 001", ONBOARDING_LOOP, {
    bpm: 92,
    originKind: "lesson-make",
    originId: "U00.L01",
    key: { tonic: "C", mode: "major" },
  });
  await openSketch(page, id);
  const guide = page.getByTestId("first-notes");
  await guide.getByRole("button", { name: "Select last note" }).click();
  await page.keyboard.insertText("7");
  await hear(page);
  await page.getByTestId("play-toggle").click();
  await guide.getByRole("button", { name: "Move the note" }).click();
  const task = page.getByRole("region", { name: "Move the note" });
  await expect(task).toContainText("7 on beat 1");
  await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe("7 ~ ~ ~");
  await page.keyboard.insertText("~ ~ 0 ~");
  await expect(task).toContainText("pitch changed");
  await task.getByRole("button", { name: "Select bar 4" }).click();
  await page.keyboard.insertText("~ ~ 7 ~");
  await expect(task).toContainText("beat 1 to beat 3");
  await task.getByRole("button", { name: "Hear before" }).click();
  expect(await rms(page, 1100)).toBeGreaterThan(0.001);
  await task.getByRole("button", { name: "Hear mine" }).click();
  expect(await rms(page, 1700)).toBeGreaterThan(0.001);
  await page.screenshot({ path: info.outputPath("move-note.png") });
  await task.getByRole("button", { name: "Stop mine" }).click();
  await expect(page.getByTestId("save-state")).not.toContainText("Saved v3");
  await task.getByRole("button", { name: "Restore rhythm" }).click();
  await expect(page.locator(".cm-content")).toContainText("[7 ~ ~ ~]");
  await task.getByRole("button", { name: "Select bar 4" }).click();
  await page.keyboard.insertText("~ ~ ~ 7");
  await hear(page);
  await page.getByTestId("play-toggle").click();
  await task.getByRole("button", { name: "Finish" }).click();
  await expect(guide).toBeVisible();
  await expect(page.getByTestId("save-state")).toContainText("Saved v3");
  await page.reload();
  await expect(page.locator(".cm-content")).toContainText("[~ ~ ~ 7]", { timeout: 30000 });
});

test("a bridge can change the harmony without changing the rhythm or instrumentation", async ({ page }) => {
  const id = await createSketch(
    page,
    "An open bridge",
    'const chordsA = chord("<C Am F G>").voicing()\nconst chordsB = chord("<F Em Dm G>").voicing()\nchords: arrange([4, chordsA],[4,chordsA],[4,chordsB],[4,chordsA]).s("piano")',
  );
  await openSketch(page, id);
  await selectTools(page, "All tools");
  await page.getByRole("button", { name: "Form map", exact: true }).click();
  await expect(page.getByTestId("form-contrast")).not.toContainText("sound alike");
  const pair = page.getByTestId("compare-form-bars");
  await expect(pair).toContainText("Compare the chords");
  await pair.getByRole("button", { name: "Loop bar 1 · A" }).click();
  const wb = page.locator(WB);
  await expect(wb).toHaveAttribute("data-loop", "1-1");
  await hear(page);
  await pair.getByRole("button", { name: "Loop bar 9 · B" }).click();
  await expect(wb).toHaveAttribute("data-loop", "9-9");
  await expect(wb).toHaveAttribute("data-looping", "1");
  expect(await rms(page, 1300)).toBeGreaterThan(0.001);
  const sections = page.getByTestId("form-sections");
  await sections.getByRole("button", { name: "Loop B · bars 9–12" }).click();
  await expect(wb).toHaveAttribute("data-loop", "9-12");
  await sections.getByRole("button", { name: "Stop looping B · bars 9–12" }).click();
  await expect(wb).not.toHaveAttribute("data-loop", /.+/);
  await expect(wb).toHaveAttribute("data-playing", "1");
});

test("a blank waltz teaches one note per beat with no future-tool warnings", async ({ page }) => {
  const id = await createSketch(page, "The waltz", "setcpm(105/3)\n", { bpm: 105, meter: "3/4" });
  await openSketch(page, id);
  await page.getByRole("button", { name: "Add three notes" }).click();
  const guide = page.getByTestId("first-notes");
  await expect(page.locator(".cm-content")).toContainText('mel: note("c4 e4 g4")');
  await hear(page);
  await page.getByTestId("play-toggle").click();
  await guide.getByRole("button", { name: "Select g4" }).click();
  await page.keyboard.insertText("c4");
  await hear(page);
  await page.getByTestId("play-toggle").click();
  await guide.getByRole("button", { name: "Add a beat" }).click();
  await hear(page);
  await expect(page.getByTestId("first-beat")).toContainText("leaves beat 3 silent");
  await expect(page.getByTestId("save-state")).toContainText("Saved v4");
  await expect(page.getByTestId("locked-hints")).toBeHidden();
  await expect(page.getByTestId("version-history")).not.toContainText("tools ahead");
  await expect(page.locator('[data-nav="album"]')).toHaveAccessibleName("Album");
});

test("writing a two-bar waltz from scratch previews only the tools already introduced", async ({ page }) => {
  const id = await createSketch(page, "Kite String", "setcpm(84/3)\n", { bpm: 84, meter: "3/4" });
  await openSketch(page, id);
  await page.getByRole("combobox", { name: "Length", exact: true }).selectOption("2");
  await expect(page.getByRole("button", { name: "Add three notes" })).toBeVisible();
  await expect(page.getByText("Play to hear the code.", { exact: false })).toBeHidden();
  const cm = page.locator(".cm-content");
  await cm.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText('setcpm(84/3)\nmel: note("c4 g4 e4 ~ d4 c4").slow(2).s("piano")');
  await hear(page);
  await expect(page.getByTestId("save-state")).toContainText("Saved v2");
  await expect(page.getByTestId("locked-hints")).toBeHidden();
  const v = (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body.versions[1];
  expect(v?.flags.previewTools).toContain("tb.slow");
  expect(v?.flags.lockedTools).toEqual([]);
  await page.reload();
  await expect(cm).toContainText("~ d4 c4");
  await expect(page.getByTestId("version-history")).not.toContainText("From later lessons");
});

test("every kit is reachable immediately and the palette survives closing the dialog", async ({ page }) => {
  await page.goto("/studio?new=true");
  const dialog = page.getByRole("dialog", { name: "New sketch" });
  await expect(dialog).toBeVisible({ timeout: 30000 });
  await dialog.getByLabel("Title").fill("Evening");
  await dialog.getByRole("radio", { name: "All tools", exact: true }).click();
  await expect(dialog.getByTestId("template-locked")).toHaveCount(0);
  await expect(dialog.getByRole("radio", { name: /Four-chord pop/ })).toBeVisible();
  await expect(dialog.getByRole("combobox", { name: "Meter", exact: true }).locator("option")).toHaveCount(
    10,
  );
  await dialog.getByRole("radio", { name: "Follow course", exact: true }).click();
  await expect(dialog.getByLabel("Title")).toHaveValue("Evening");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await palette.locator("input").fill("performance");
  await expect(palette.getByText("Show all Studio tools")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByTestId("new-sketch").click();
  await dialog.getByRole("button", { name: "Try Four-chord pop now" }).click();
  await expect(dialog.getByRole("radio", { name: /Four-chord pop/ })).toBeChecked();
  await dialog.getByRole("button", { name: "Create sketch" }).click();
  await expect(page.getByTestId("sketch-title")).toHaveText("Four-chord pop");
  await hear(page);
  await expect(page.getByTestId("locked-hints")).toBeHidden();
});
test("Length explains repetition and keeps the player's own two-bar answer", async ({ page }) => {
  const start =
    'setcpm(90/4)\nmel: note("c4 d4 e4 g4 ~ e4 d4 c4").s("piano")\ndrums: s("bd hh ~ hh").gain(.5)\n';
  const id = await createSketch(page, "Front Steps", start);
  await openSketch(page, id);
  await page.getByRole("combobox", { name: "Length", exact: true }).selectOption("2");
  const guide = page.getByTestId("two-bars");
  await expect(guide).toContainText("still share one bar");
  await expect(page.locator(".cm-content")).not.toContainText(".slow(2)");
  await guide.getByRole("button", { name: "Spread over two bars" }).click();
  await expect(page.locator(".cm-content")).toContainText('c4 d4 e4 g4 ~ e4 d4 c4").s("piano").slow(2)');
  expect(await page.evaluate(() => document.getSelection()?.toString())).toBe("~ e4 d4 c4");
  await page.keyboard.insertText("~ f4 d4 c4");
  await expect(page.locator(".cm-content")).toContainText("g4 ~ f4 d4 c4");
  await hear(page);
  await expect(page.getByTestId("save-state")).toContainText("Saved v2");
  const versions = (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body.versions;
  expect(versions[1]?.analysis?.bars).toBe(2);
  expect(versions[1]?.flags.previewTools).toContain("tb.slow");
  expect(versions[1]?.flags.lockedTools).not.toContain("tb.slow");
  expect(versions[1]?.code).toContain('drums: s("bd hh ~ hh").gain(.5)');
  await page.reload();
  await expect(page.locator(".cm-content")).toContainText("g4 ~ f4 d4 c4");
  await expect(page.getByRole("combobox", { name: "Length", exact: true })).toHaveValue("2");
});
test("a musician can try advanced analysis with no unrequested overlays or credit", async ({ page }) => {
  const id = await createSketch(page, "Desk", ONBOARDING_LOOP);
  const baseline = (await api<{ items: unknown[] }>(page, "GET", "/unlocks")).body.items;
  await openSketch(page, id);
  await selectTools(page, "All tools");
  const transport = page.getByTestId("transport");
  const numerals = transport.getByRole("button", { name: "Numerals", exact: true });
  await expect(numerals).toHaveAttribute("aria-pressed", "false");
  await expect(transport.getByRole("button", { name: "Blue notes", exact: true })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await numerals.click();
  await expect(numerals).toHaveAttribute("aria-pressed", "true");
  await selectTools(page, "Follow course");
  await expect(numerals).toBeHidden();
  await page.reload();
  await selectTools(page, "All tools");
  await expect(numerals).toHaveAttribute("aria-pressed", "true");
  expect((await api<{ items: unknown[] }>(page, "GET", "/unlocks")).body.items).toEqual(baseline);
});

test("a first handwritten piano answer keeps the scale, the two bars and a manual override", async ({
  page,
}) => {
  await page.goto("/studio?new=true");
  const dialog = page.getByRole("dialog", { name: "New sketch" });
  await dialog.getByRole("button", { name: "Create sketch" }).click();
  const guide = page.getByTestId("first-notes");
  await expect(guide).toBeVisible({ timeout: 30000 });
  const editor = page.locator(".cm-content");
  await expect(editor).not.toContainText("//");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText('mel: n("<[0 2 3 ~] [3 2 ~ 0]>").s("piano")');
  await guide.getByRole("button", { name: "Add C major scale" }).click();
  await expect(editor).toContainText('n("<[0 2 3 ~] [3 2 ~ 0]>").scale("C4:major").s("piano")');
  await hear(page);
  const twoBars = page.getByRole("img", { name: "Piano roll, 6 notes in 2 bars" });
  await expect(twoBars).toBeVisible();
  await page.getByTestId("play-toggle").click();
  await expect(page.getByTestId("save-state")).toContainText("Saved v2");
  await guide.getByRole("button", { name: "Turn two bars into eight" }).click();
  await expect(page.getByRole("button", { name: "Grow to eight bars" })).toBeFocused();
  await page.reload();
  await expect(twoBars).toBeVisible({ timeout: 30000 });
  await page.getByRole("button", { name: "Band and timing" }).click();
  await page.getByRole("combobox", { name: "Length", exact: true }).selectOption("4");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText(".gain(.6)");
  await hear(page);
  await page.getByTestId("play-toggle").click();
  await expect(page.getByTestId("save-state")).toContainText("Saved v3");
  await expect(page.getByRole("img", { name: "Piano roll, 12 notes in 4 bars" })).toBeVisible();
});

test("a new beginner blank fits a laptop and draws one bar for four notes", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/studio");
  await page.getByRole("button", { name: "New sketch", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New sketch" });
  const create = dialog.getByRole("button", { name: "Create sketch" });
  await expect(create).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 900, height: 600 });
  await expect(create).toBeInViewport({ ratio: 1 });
  const template = dialog.getByRole("button", { name: "Try 12-bar shuffle now" });
  await template.scrollIntoViewIfNeeded();
  await expect(create).toBeInViewport({ ratio: 1 });
  await create.click();
  const guide = page.getByTestId("first-notes");
  await expect(guide).toContainText("Choose “Add four notes”", { timeout: 30000 });
  await guide.getByRole("button", { name: "Add four notes" }).click();
  await hear(page);
  await page.getByTestId("play-toggle").click();
  await expect(page.getByTestId("bar-counter")).toHaveText("Beat 1 of 4");
  await expect(page.getByRole("img", { name: "Piano roll, 4 notes in 1 bar" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("img", { name: "Piano roll, 4 notes in 1 bar" })).toBeVisible({
    timeout: 30000,
  });
});

test("growth keeps a four-bar idea intact until the learner chooses an excerpt", async ({ page }) => {
  const original = 'setcpm(96/4)\nmel: note("<c4 d4 e4 f4>").s("piano")';
  const id = await createSketch(page, "Four steps", original);
  await openSketch(page, id);
  const length = page.getByRole("combobox", { name: "Length", exact: true });
  if (!(await length.isVisible())) await page.getByRole("button", { name: "Band and timing" }).click();
  await length.selectOption("2");
  const guide = page.getByTestId("two-bars");
  const grow = guide.getByRole("button", { name: "Grow to eight bars" });
  if (!(await grow.isVisible())) await guide.locator("summary").click();
  await grow.click();
  await expect(guide).toContainText("Your pattern changes in bar 3");
  const cm = page.locator(".cm-content");
  await expect(cm).not.toContainText("arrange(");
  await guide.getByRole("button", { name: /Keep the pattern/ }).click();
  await expect(length).toHaveValue("4");
  await expect(guide.locator("summary")).toHaveText("Answer four bars");
  await expect(guide).not.toContainText("still share one bar");
  await expect(cm).toContainText("<c4 d4 e4 f4>");
  if (!(await length.isVisible())) await page.getByRole("button", { name: "Band and timing" }).click();
  await length.selectOption("2");
  await grow.click();
  await guide.getByRole("button", { name: "Use only bars 1–2" }).click();
  const part = page.getByTestId("eight-bars");
  const selected = () => page.evaluate(() => document.getSelection()?.toString());
  await expect.poll(selected).toBe("d4");
  await page.keyboard.insertText("a4");
  await expect(cm).toContainText('melReply = note("<c4 a4 e4 f4>")');
  await expect(part).toContainText("Later notes stay in the code");
  await expect(part).toContainText("Change melEnding");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(part).toContainText("Try a new last note");
  await part.getByRole("button", { name: "7–8 · Ending" }).click();
  await expect.poll(selected).toBe("d4");
  await part.getByRole("button", { name: "Vary 5–6 separately" }).click();
  await expect.poll(selected).toBe("d4");
  await part.getByLabel("Select the whole pattern").check();
  await part.getByRole("button", { name: "3–4 · Reply" }).click();
  await expect.poll(selected).toBe("<c4 d4 e4 f4>");
  await page.keyboard.insertText("<[a4 g4 ~ e4] [c4 ~ ~ ~]>");
  await expect(cm).toContainText('melReply = note("<[a4 g4 ~ e4] [c4 ~ ~ ~]>").s("piano")');
  await expect(part).toContainText("Change melEnding");
});

test("keep four bars as the call, undo and write a separate four-bar answer", async ({ page }) => {
  const id = await createSketch(page, "Four more", 'setcpm(96/4)\nmel: note("<c4 d4 e4 f4>").s("piano")');
  await openSketch(page, id);
  const length = page.getByRole("combobox", { name: "Length", exact: true });
  if (!(await length.isVisible())) await page.getByRole("button", { name: "Band and timing" }).click();
  const guide = page.getByTestId("two-bars");
  const grow = guide.getByRole("button", { name: "Write a four-bar answer" });
  if (!(await grow.isVisible())) await guide.locator("summary").click();
  await grow.click();
  const part = page.getByTestId("four-bar-answer");
  await expect(part).toBeVisible();
  await expect(length).toHaveValue("8");
  const selected = () => page.evaluate(() => document.getSelection()?.toString());
  await expect.poll(selected).toBe("f4");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(length).toHaveValue("4");
  await expect(grow).toBeVisible();
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(length).toHaveValue("8");
  await part.getByLabel("Select the whole pattern").check();
  await part.getByRole("button", { name: "5–8 · Reply" }).click();
  await expect.poll(selected).toBe("<c4 d4 e4 f4>");
  await page.keyboard.insertText("<f4 e4 d4 c4>");
  await expect(part).toContainText("Does the last note feel settled?");
  for (const name of ["Hear call", "Hear reply"]) {
    await part.getByRole("button", { name }).click();
    await expect.poll(() => rms(page, 320), { timeout: 10000 }).toBeGreaterThan(0.001);
    await part.getByRole("button", { name: "Stop", exact: true }).click();
  }
  await hear(page);
  await expect(page.getByTestId("save-state")).toContainText("Saved v2");
  await page.reload();
  await expect(page.locator(".cm-content")).toContainText('melCall = note("<c4 d4 e4 f4>")', {
    timeout: 30000,
  });
  await expect(page.locator(".cm-content")).toContainText('melReply = note("<f4 e4 d4 c4>")');
});
test("one repeated bar offers a chance to spread the melody before growing", async ({ page }) => {
  const id = await createSketch(
    page,
    "Spread",
    'setcpm(90/4)\nmel: note("a4 c4 e4 a4 d4 g4 c4 g4").s("piano")',
  );
  await openSketch(page, id);
  const length = page.getByRole("combobox", { name: "Length", exact: true });
  if (!(await length.isVisible())) await page.getByRole("button", { name: "Band and timing" }).click();
  await length.selectOption("2");
  const guide = page.getByTestId("two-bars");
  const grow = guide.getByRole("button", { name: "Grow to eight bars" });
  if (!(await grow.isVisible())) await guide.locator("summary").click();
  await grow.click();
  await expect(guide).toContainText("change bars 3 and 4 together");
  await guide.getByRole("button", { name: "Spread over two bars" }).click();
  await expect(guide).not.toContainText("change bars 3 and 4 together");
  await grow.click();
  await expect(length).toHaveValue("8");
  await expect.poll(() => page.evaluate(() => document.getSelection()?.toString())).toBe("g4");
  await page.keyboard.insertText("a4");
  await expect(page.getByTestId("eight-bars")).toContainText("Change melEnding");
});

test("grow to eight bars, undo, hear both halves and open the saved arrangement", async ({ page }) => {
  const id = await createSketch(
    page,
    "Late tea",
    'setcpm(110/4)\nmel: note("a4 g4 a4 c5 ~ d5").s("piano").slow(2)\ndrums: s("bd hh ~ sd").gain(.5)',
  );
  await openSketch(page, id);
  const length = page.getByRole("combobox", { name: "Length", exact: true });
  await length.selectOption("2");
  const guide = page.getByTestId("two-bars");
  await expect(guide.locator("summary")).toHaveText("Turn two bars into eight");
  const grow = guide.getByRole("button", { name: "Grow to eight bars" });
  if (!(await grow.isVisible())) await guide.locator("summary").click();
  await grow.click();
  const part = page.getByTestId("eight-bars");
  await expect(part).toBeVisible();
  await expect(length).toHaveValue("8");
  const selection = () => page.evaluate(() => document.getSelection()?.toString());
  await expect.poll(selection).toBe("d5");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(length).toHaveValue("2");
  await expect(grow).toBeVisible();
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(length).toHaveValue("8");
  await part.getByRole("button", { name: /3–4 · Reply/ }).click();
  await expect.poll(selection).toBe("d5");
  await page.keyboard.insertText("b4");
  await expect(part).toContainText("Change melEnding");
  await part.getByRole("button", { name: /7–8 · Ending/ }).click();
  await page.keyboard.insertText("a4");
  await expect(part).toContainText("What tells you the piece is over?");
  await part.getByRole("button", { name: "Vary 5–6 separately" }).click();
  await expect.poll(selection).toBe("d5");
  await page.keyboard.insertText("g4");
  await part.getByRole("button", { name: "5–6 · Return" }).click();
  await expect.poll(selection).toBe("g4");
  await part.getByRole("button", { name: "1–2 · Call" }).click();
  await expect.poll(selection).toBe("d5");
  for (const name of ["Hear call and reply", "Hear return and ending"]) {
    await part.getByRole("button", { name }).click();
    await expect(part.getByRole("button", { name: "Stop" })).toBeVisible();
    expect(await rms(page, 1300)).toBeGreaterThan(0.001);
    await part.getByRole("button", { name: "Stop" }).click();
  }
  await hear(page);
  await expect(page.getByTestId("save-state")).toContainText("Saved v2");
  await page.getByTestId("transport").getByRole("button", { name: "Stop", exact: true }).click();
  const saved = (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body.versions[1];
  expect(saved?.code).toContain('melReply = note("a4 g4 a4 c5 ~ b4")');
  expect(saved?.code).toContain('melEnding = note("a4 g4 a4 c5 ~ a4")');
  expect(saved?.analysis?.bars).toBe(8);
  expect(saved?.flags.previewTools).toContain("tb.arrange");
  expect(saved?.flags.lockedTools).not.toContain("tb.arrange");
  await page.reload();
  await expect(page.getByRole("button", { name: "Arrange sections" })).toBeVisible({ timeout: 30000 });
  await page.getByRole("button", { name: "Arrange sections" }).click();
  await expect(page.getByRole("dialog", { name: "Arrange sections" })).toBeVisible();
});

test("a layered reply can change the bass without changing the melody or the opening", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 800 });
  const id = await createSketch(
    page,
    "Landing lightly",
    'setcpm(120/4)\nmel: note("<c4 d4 e4 f4>").s("piano")\nbass: note("<c3 c3 f2 g2>").s("piano")',
  );
  await openSketch(page, id);
  const length = page.getByRole("combobox", { name: "Length", exact: true });
  if (!(await length.isVisible())) await page.getByRole("button", { name: "Band and timing" }).click();
  const guide = page.getByTestId("two-bars");
  const grow = guide.getByRole("button", { name: "Write a four-bar answer" });
  if (!(await grow.isVisible())) await guide.locator("summary").click();
  await grow.click();
  const selected = () => page.evaluate(() => document.getSelection()?.toString());
  const part = page.getByTestId("four-bar-answer");
  const choose = guide.getByRole("combobox", { name: "Part to vary" });
  const editor = page.locator(".cm-content");
  await expect(part).toBeVisible();
  await expect.poll(selected).toBe("f4");
  await page.keyboard.insertText("a4");
  await choose.selectOption({ label: "bass" });
  await expect(guide).toContainText("bassReply follows bassCall");
  const separate = guide.getByRole("button", { name: "Vary bass separately" });
  await separate.click();
  await expect.poll(selected).toBe("g2");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(separate).toBeVisible();
  await expect(editor).toContainText("const bassReply = bassCall");
  await separate.click();
  await expect.poll(selected).toBe("g2");
  await page.keyboard.insertText("c3");
  await expect(editor).toContainText('bassReply = note("<c3 c3 f2 c3>")');
  await expect(editor).toContainText('bassCall = note("<c3 c3 f2 g2>")');
  await expect(editor).toContainText('melReply = note("<c4 d4 e4 a4>")');
  await choose.selectOption({ label: "mel" });
  await part.getByRole("button", { name: "5–8 · Reply" }).click();
  await expect.poll(selected).toBe("a4");
  await choose.selectOption({ label: "bass" });
  await part.getByRole("button", { name: "5–8 · Reply" }).click();
  await expect.poll(selected).toBe("c3");
  await hear(page);
  await expect(page.getByTestId("save-state")).toContainText("Saved v2");
});

test("detaching a drum ending keeps the quiet reply untouched and selects the right hit", async ({
  page,
}) => {
  const id = await createSketch(
    page,
    "A quiet middle",
    `setcpm(108/4)
const melCall = note("<g4 e4>")
const melReply = note("<f4 a4>")
const melEnding = note("<e4 c4>")
const drumsCall = s("<bd sd>")
const drumsReply = s("~")
const drumsEnding = drumsCall
mel: arrange([2, melCall], [2, melReply], [2, melCall], [2, melEnding])
drums: arrange([2, drumsCall], [2, drumsReply], [2, drumsCall], [2, drumsEnding])`,
  );
  await openSketch(page, id);
  const guide = page.getByTestId("two-bars");
  if (!(await guide.isVisible())) await page.getByRole("button", { name: "Band and timing" }).click();
  const part = guide.getByRole("combobox", { name: "Part to vary" });
  if (!(await part.isVisible())) await guide.locator("summary").click();
  await part.selectOption({ label: "drums" });
  await expect(guide).toContainText("drumsEnding follows drumsCall");
  await guide.getByRole("button", { name: "Vary drums separately" }).click();
  await expect.poll(() => page.evaluate(() => document.getSelection()?.toString())).toBe("sd");
  await page.keyboard.insertText("hh");
  const cm = page.locator(".cm-content");
  await expect(cm).toContainText('drumsEnding = s("<bd hh>")');
  await expect(cm).toContainText('drumsReply = s("~")');
  await expect(cm).toContainText('drumsCall = s("<bd sd>")');
  await hear(page);
});

test("a learner can hear both phrases while keeping a one-bar reply loop", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 710 });
  const code = `setcpm(96/4)
const melodyCall = note("g4 d5 b4").s("piano")
const melodyReply = note("g4 e4 c4").s("piano")
melody: arrange([1, melodyCall], [1, melodyReply])
bass: note("c3").s("piano")
drums: s("bd ~ sd ~")`;
  const id = await createSketch(page, "Three notes", code, { originId: "write-three" });
  await openSketch(page, id);
  const guide = page.getByRole("region", { name: "Call and answer" });
  await expect(guide).toContainText("Press Play to hear the call and reply");
  const band = page.getByRole("combobox", { name: "Extra band" });
  if (!(await band.isVisible())) await page.getByRole("button", { name: "Band and timing" }).click();
  await expect(band).toHaveValue("");
  await expect(page.getByText("The backing is in your Strudel code.")).toBeVisible();
  await page.getByRole("combobox", { name: "Length", exact: true }).selectOption("2");
  const loop = page.getByTestId("loop-toggle");
  const shorten = page.getByRole("button", { name: "Loop one bar shorter" });
  if (await shorten.isEnabled()) await shorten.click();
  await loop.click();
  await page.getByRole("button", { name: "Move the loop one bar later" }).click();
  await expect(guide).toContainText("Play saves edits and repeats bar 2.");
  await guide.getByRole("button", { name: "Hear both" }).click();
  await expect(guide.getByRole("button", { name: "Stop both" })).toBeVisible();
  expect(await rms(page, 700)).toBeGreaterThan(0.001);
  await expect(guide.getByRole("button", { name: "Hear both" })).toBeVisible();
  await expect(loop).toHaveAttribute("aria-pressed", "true");
  await expect(loop).toHaveText("Loop bar 2 · On");
  await loop.click();
  await expect(guide.getByRole("button", { name: "Hear both" })).toBeHidden();
  await expect(guide).toContainText("Press Play to hear the call and reply");
});

test("match an unheard ending in the editor and return to the saved melody", async ({ page }, info) => {
  test.setTimeout(110000);
  await page.setViewportSize({ width: 980, height: 700 });
  await page.goto("/studio");
  await page.getByRole("button", { name: "Try four notes" }).click();
  const guide = page.getByTestId("first-notes");
  await expect(page.locator(`${WB}[data-analysis=ready]`)).toBeVisible({ timeout: 40000 });
  const stop = async () => page.getByTestId("play-toggle").click();
  await hear(page);
  await stop();
  await guide.getByRole("button", { name: "Select g4" }).click();
  await page.keyboard.insertText("c4");
  await hear(page);
  await stop();
  await guide.getByRole("button", { name: "Match a new ending" }).click();
  const area = page.getByRole("region", { name: "Match a new ending" });
  const click = async (name: string) => area.getByRole("button", { name, exact: true }).click();
  const code = page.locator(".cm-content").first();
  await expect(area).toContainText("Stop example");
  expect(await rms(page, 1000)).toBeGreaterThan(0.001);
  await expect(area).toContainText("Hear new ending");
  await expect(code).toContainText("c4 d4 e4 c4");
  await expect(page.getByTestId("save-state")).toContainText("Saved v2");
  const tryNote = async (n: string) => {
    await click("Select last note");
    await page.keyboard.type(n, { delay: 90 });
    await expect(code).toContainText(`c4 d4 e4 ${n}`);
    await hear(page);
    await stop();
  };
  await tryNote("b3");
  await expect(area).toContainText("sounds different");
  await click("Higher or lower?");
  await expect(area).toContainText("lower");
  await page.screenshot({ path: info.outputPath("match-note.png") });
  for (const n of ["e4", "f4", "d4", "a4"]) {
    await tryNote(n);
    await expect(area).toContainText(/sounds different|The notes match/);
    if (await area.getByText("The notes match").isVisible()) break;
  }
  await expect(area).toContainText("The notes match");
  const found = await code.textContent();
  await click("Hear my earlier ending");
  await expect(area).toContainText("Stop earlier ending");
  expect(await rms(page, 850)).toBeGreaterThan(0.001);
  await click("Hear new ending");
  await expect(area).toContainText("Stop example");
  expect(await rms(page, 850)).toBeGreaterThan(0.001);
  expect(await code.textContent()).toBe(found);
  await click("Restore my ending");
  await expect(code).toContainText("c4 d4 e4 c4");
  await expect(guide).toBeVisible();
  await code.focus();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(code).not.toContainText("c4 d4 e4 c4");
});
