import type { SketchDetail } from "@oak/api";
import { expect, test } from "@playwright/test";
import { allStudioTools, api, createSketch, openSketch, rms, unlockFirstLessons } from "./helpers.ts";

test("hear one melody over two chords before adding one bar to the draft", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const original =
    'setcpm(104/3)\nmelody: note("<[d4 e4 f4] [g4 a4 g4] [d4 e4 c4] e4>").s("vibes")\nhats: s("hh*3").gain(.08)';
  const id = await createSketch(page, "Under the same note", original, {
    meter: "3/4",
    key: { tonic: "C", mode: "major" },
    bpm: 104,
  });
  await openSketch(page, id);
  const source = async () =>
    (await page.locator(".cm-content").first().locator(".cm-line").allTextContents()).join("\n");
  const count = async () => (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body.versions.length;
  const versions = await count();
  await page.getByRole("button", { name: "Try chords" }).click();
  const panel = page.getByTestId("try-chords");
  await panel.getByLabel("Bar to harmonise").selectOption("4");
  await expect(panel).toContainText("Listen for E4");
  await expect(panel.getByLabel("Chord A")).toHaveValue("C");
  await expect(panel.getByLabel("Chord B")).toHaveValue("Am");
  await panel.getByLabel("Include the previous bar").check();
  await panel.getByRole("button", { name: "Hear A then B" }).click();
  await expect(panel).toContainText("Playing A");
  await expect.poll(() => rms(page, 280)).toBeGreaterThan(0.001);
  await expect(panel).toContainText("Playing B");
  await expect.poll(() => rms(page, 280)).toBeGreaterThan(0.001);
  await expect(panel.getByRole("button", { name: "Use B" })).toBeEnabled({ timeout: 15000 });
  expect(await source()).toBe(original);
  expect(await count()).toBe(versions);
  await panel.getByRole("button", { name: "Use B" }).click();
  const after = `${original}\nchords: note("<~ ~ ~ [a2,c3,e3]>").s("rhodes").gain(.42)`;
  await expect.poll(source).toBe(after);
  await panel.getByRole("button", { name: "See chord tones" }).click();
  await expect(page.getByTestId("chord-tone-pct")).toContainText("Chord tones on strong beats");
  await expect(page.getByTestId("chord-tone-pct")).toBeInViewport();
  await expect.poll(source).toBe(after);
  await panel.getByLabel("Bar to harmonise").selectOption("1");
  await panel.getByLabel("Chord A").selectOption("Dm");
  await panel.getByRole("button", { name: "Use A" }).click();
  await expect.poll(source).toBe(after.replace("<~ ~ ~", "<[d3,f3,a3] ~ ~"));
  await page.locator(".cm-content").first().click();
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(source).toBe(after);
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(source).toBe(original);
});

test("locate a strong-beat tension, hear it in place and decide whether to keep it", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const original =
    'setcpm(112/4)\nmelody: note("<[c4 e4 g4 e4] [f4 e4 g4 c4] [e4 c4 g4 c4] [c4 g4 c4@2]>").s("piano")\nbass: note("<c2 c2 c2 e2>").s("triangle")\nchords: chord("<C C C C>").voicing().s("rhodes").gain(.4)';
  const id = await createSketch(page, "The leaning note", original, {
    meter: "4/4",
    key: { tonic: "C", mode: "major" },
    bpm: 112,
  });
  await openSketch(page, id);
  await allStudioTools(page);
  await page.getByRole("button", { name: "Try chords" }).click();
  const panel = page.getByTestId("try-chords");
  await panel.getByLabel("Bar to harmonise").selectOption("4");
  await panel.getByLabel("Chord A").selectOption("C");
  await expect(panel).toContainText("With E2 underneath, A starts on C/E");
  await panel.getByLabel("Chord B").selectOption("Am");
  await panel.getByRole("button", { name: "Use B" }).click();
  await panel.getByRole("button", { name: "See chord tones" }).click();
  const guide = page.getByTestId("outside-notes");
  await expect(guide).toContainText("Bar 2, beat 1 · F4 over C");
  await expect(guide.locator("summary")).toBeFocused();
  await expect(guide.locator("summary")).toBeInViewport();
  await expect(guide).toContainText("moves to E4, a chord tone");
  await guide.getByRole("button", { name: "Hear this bar" }).click();
  await expect.poll(() => rms(page, 280)).toBeGreaterThan(0.001);
  await expect(guide.getByRole("button", { name: "Hear this bar" })).toBeVisible();
  await guide.getByRole("button", { name: "Select F4 in Strudel" }).click();
  await page.keyboard.insertText("g4");
  await expect(page.getByTestId("chord-tone-pct")).toContainText("100%");
  await expect(guide).toHaveCount(0);
  const replay = page.getByTestId("bar-replay");
  await expect(replay).toContainText("Bar 2, beat 1 · F4 over C");
  await replay.getByRole("button", { name: "Hear this bar" }).click();
  await expect.poll(() => rms(page, 280)).toBeGreaterThan(0.001);
  await replay.getByRole("button", { name: "Before then after" }).click();
  await expect(replay).toContainText("Playing Before");
  await expect.poll(() => rms(page, 280)).toBeGreaterThan(0.001);
  await expect(replay).toContainText("Playing After");
  await expect.poll(() => rms(page, 280)).toBeGreaterThan(0.001);
  await replay.getByRole("button", { name: "Done comparing" }).click();
  await expect(replay).toHaveCount(0);
  await page.locator(".cm-content").first().focus();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(guide).toContainText("F4 over C");
});

test("one token sounds over two chords in 7/8, hear the other bar before keeping an edit", async ({
  page,
}, info) => {
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const piece = `setcpm(196/7)
const call = note("<[d5 ~ f5 e5 a4 ~ c5] [d5 ~ f5 g5 a5@2 ~]>")
const lift = note("<[~ e5 g5 ~ c6 a5 ~] [bb5@2 a5 g5 e5 ~ c#5]>")
const landing = note("<[d5 ~ f5 e5 a4 ~ c5] [d5 ~ f5 e5 c#5@2 ~]>")

melody: arrange([4, call], [2, lift], [2, landing]).s("marimba").gain(.65)
bass: note("<[d2 ~ a2 ~ d3@2 ~] [bb2 ~ f2 ~ bb2@2 ~] [d2 ~ a2 ~ d3@2 ~] [f2 ~ c3 ~ f2@2 ~] [c3@2 g2 ~ c3 ~ ~] [a2 e3 ~ ~ a2@2 ~] [d2 ~ a2 ~ d3@2 ~] [a2 ~ e3 ~ a2@2 ~]>").s("fingerbass").gain(.55)
keys: note("<[f4,a4] [f4,d4] [f4,a4] [a3,c4] [e4,g4] [e4,c#4] [f4,a4] [c#4,e4]>").s("rhodes").gain(.23)
drums: s("bd hh rim hh bd ~ hh").gain(".34 .09 .21 .09 .26 .09 .09")`;
  const id = await createSketch(page, "Late Ferry", piece, {
    bpm: 196,
    meter: "7/8",
    key: { tonic: "D", mode: "minor" },
  });
  await openSketch(page, id);
  await allStudioTools(page);
  await page.getByRole("combobox", { name: "Length", exact: true }).selectOption("8");
  await page.getByTestId("lens-chord-tones").click();
  const guide = page.getByTestId("outside-notes");
  await expect(guide.locator("summary")).toContainText("Bar 2, beat 1 in group 3 (eighth 5) · A5 over B♭");
  await guide.locator("summary").click();
  await expect(guide).toContainText("Editing it affects 2 bars");
  await expect(guide).toContainText("Bar 2 · B♭ / Bar 4 · F");
  await expect(guide).toContainText("Bar 8, beat 1 in group 2 (eighth 3) · F5 over A");
  await guide.screenshot({ path: info.outputPath("two-chords.png") });
  await guide.getByRole("button", { name: "Select A5 in Strudel" }).click();
  await page.keyboard.insertText("bb5");
  await expect(page.locator(".cm-content").first()).toContainText("bb5@2");
  const replay = page.getByTestId("bar-replay");
  const where = replay.getByLabel("Compare this edit in");
  await expect(where).toHaveValue("1");
  await where.selectOption({ label: "Bar 4 · F" });
  await replay.getByRole("button", { name: "Before then after" }).click();
  await expect(replay).toContainText("Playing Before");
  await expect(where).toBeDisabled();
  await expect.poll(() => rms(page, 280)).toBeGreaterThan(0.001);
  await expect(replay).toContainText("Playing After");
  await expect.poll(() => rms(page, 280)).toBeGreaterThan(0.001);
  await replay.getByRole("button", { name: "Done comparing" }).click();
  await page.locator(".cm-content").first().focus();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(guide.locator("summary")).toContainText("A5 over B♭");
  const count = page.getByTestId("chord-tone-pct");
  const grouping = page.getByRole("combobox", { name: "Group the count" });
  await expect(count).toContainText("18 of 23");
  await grouping.selectOption("3+2+2");
  await expect(count).toContainText("5 of 15");
  await expect(guide).toContainText("Bar 1, beat 1 in group 2 (eighth 4) · E5 over Dm");
  await grouping.selectOption("2+2+3");
  await expect(count).toContainText("18 of 23");
  await expect(guide).toContainText("Bar 2, beat 1 in group 3 (eighth 5) · A5 over B♭");
  await guide.locator("summary").click();
  await guide.getByLabel("Note outside the chord").selectOption({
    label: "Bar 8, beat 1 in group 2 (eighth 3) · F5 over A",
  });
  await guide.getByRole("button", { name: "Select F5 in Strudel" }).click();
  await page.keyboard.insertText("e5");
  await expect(replay).toContainText("F5 over A");
  const editor = page.locator(".cm-content").first();
  await editor.press("ControlOrMeta+z");
  await expect(guide.locator("summary")).toContainText("A5 over B♭");
  await expect(replay).toHaveCount(0);
  await editor.press("ControlOrMeta+End");
  await page.keyboard.insertText('\nmore: s("hh ~ hh ~")');
  await expect(guide.locator("summary")).toContainText("A5 over B♭");
  await expect(replay).toHaveCount(0);
});
