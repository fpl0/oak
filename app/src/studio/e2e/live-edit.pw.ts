import { expect, test } from "@playwright/test";
import { useUiPrefs } from "../../../../e2e/support/ui.ts";
import { api, createSketch, openSketch, rms, unlockFirstLessons, WB } from "./helpers.ts";

const skippingStones =
  'setcpm(104/4)\n\ndrums: s("bd [~ hh] sd hh")\nbass: note("d2 ~ a2 c3").s("sine").gain(.55)\n\nmel: note("d4 [f4 a4] ~ c5")\n  .s("piano")\n  .gain(.65)';

test("Studio: sketch by ear, run, change on a bar, then restore the earlier phrase", async ({
  page,
}, testInfo) => {
  await unlockFirstLessons(page);
  await useUiPrefs(page, { theme: "paper" });
  const code =
    'setcpm(120/4)\n\ndrums: s("bd [~ hh] sd hh")\nmel: note("c4 e4 g4 a4").s("triangle").gain(0.6)';
  const id = await createSketch(page, "Under the arch", code, { key: { tonic: "C", mode: "major" } });
  const versions = async () =>
    (await api<{ versions: { code: string }[] }>(page, "GET", `/sketches/${id}`)).body.versions.map(
      (v) => v.code,
    );
  await openSketch(page, id);
  const tools = page.getByTestId("live-tools");
  const content = page.locator(`${WB} .cm-content`);
  const lines = () =>
    content
      .locator(".cm-line")
      .allTextContents()
      .then((x) => x.join("\n"));
  const before = await versions();
  await expect(tools).toBeVisible();
  await content.click();
  await page.keyboard.press("ControlOrMeta+End");
  await tools.locator(".oak-live-grid button").nth(1).click();
  await expect(content).toBeFocused();
  expect(await rms(page, 550)).toBeGreaterThan(0.001);
  await expect(page.locator(WB)).toHaveAttribute("data-playing", "0");
  await page.screenshot({ path: testInfo.outputPath("studio-paper.png") });
  await tools.getByRole("button", { name: "Try F4" }).click();
  const draft = code.replace("e4", "f4");
  await expect.poll(lines).toBe(draft);
  expect(await rms(page, 550)).toBeGreaterThan(0.001);
  expect(await versions()).toEqual(before);
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.locator(WB)).toHaveAttribute("data-playing", "1");
  await expect.poll(versions).toContain(draft);
  await tools.locator(".oak-live-grid button").nth(1).click();
  await tools.getByRole("button", { name: "Try G4" }).click();
  await expect.poll(lines).toBe(draft.replace("f4", "g4"));
  await tools.getByRole("button", { name: "Next bar" }).click();
  await expect(tools).toContainText("Queued");
  await expect(page.locator(WB)).toHaveAttribute("data-playing", "1");
  await expect(tools).not.toContainText("Queued", { timeout: 4500 });
  await tools.getByRole("button", { name: "Restore" }).click();
  await expect.poll(lines).toBe(draft);
  await expect(page.locator(WB)).toHaveAttribute("data-playing", "1");
  await page.keyboard.press("ControlOrMeta+.");
  await expect(page.locator(WB)).toHaveAttribute("data-playing", "0");
  await useUiPrefs(page, { theme: "bark", motion: "off" });
  await page.setViewportSize({ width: 980, height: 780 });
  await openSketch(page, id);
  await expect(tools).toBeVisible();
  await tools.locator(".oak-live-grid button").first().click();
  await page.screenshot({ path: testInfo.outputPath("studio-bark.png") });
  expect(await tools.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});

test("compare a piano phrase by ear without saving either preview or changing the tempo", async ({
  page,
}, testInfo) => {
  await unlockFirstLessons(page);
  await useUiPrefs(page, { theme: "paper" });
  const code =
    'setcpm(104/4)\n\ndrums: s("bd [~ hh] sd hh")\nmel: note("d4 [f4 a4] ~ c5").s("piano").gain(.65)';
  const id = await createSketch(page, "Skipping stones", code, { key: { tonic: "F", mode: "major" } });
  const history = async () =>
    (await api<{ versions: { code: string }[] }>(page, "GET", `/sketches/${id}`)).body.versions.map(
      (v) => v.code,
    );
  await openSketch(page, id);
  const t = page.getByTestId("live-tools");
  const codeBox = page.locator(`${WB} .cm-content`);
  const button = (name: string) => t.getByRole("button", { name, exact: true });
  const before = await history();
  await codeBox.click();
  await page.keyboard.press("ControlOrMeta+End");
  await button("Select phrase").click();
  await button("Rotate").click();
  await expect(t.locator(".oak-phrase-line code")).toHaveText(["d4 [f4 a4] ~ c5", "f4 [a4 c5] ~ d4"]);
  await expect(t.locator(".oak-phrase-line").last().locator("[data-sounding]")).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath("studio-phrase.png") });
  expect(await rms(page, 440)).toBeGreaterThan(0.001);
  await button("Original").click();
  expect(await rms(page, 450)).toBeGreaterThan(0.001);
  await expect(page.locator(WB)).toHaveAttribute("data-playing", "0");
  await expect(codeBox).toContainText('note("d4 [f4 a4] ~ c5")');
  expect(await history()).toEqual(before);
  await button("Apply variation").click();
  await expect(codeBox).toContainText('note("f4 [a4 c5] ~ d4")');
  expect(await history()).toEqual(before);
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect.poll(history).toContain(code.replace("d4 [f4 a4] ~ c5", "f4 [a4 c5] ~ d4"));
  await page.keyboard.press("ControlOrMeta+.");
});

test("Compose keeps focus, the draft and Undo while comparing the same bar twice in the mix", async ({
  page,
}, testInfo) => {
  await unlockFirstLessons(page);
  await useUiPrefs(page, { theme: "bark" });
  await page.setViewportSize({ width: 1280, height: 720 });
  const code = skippingStones;
  const id = await createSketch(page, "Skipping stones", code, { key: { tonic: "F", mode: "major" } });
  await openSketch(page, id);
  const versions = async () =>
    (await api<{ versions: { code: string }[] }>(page, "GET", `/sketches/${id}`)).body.versions.map(
      (v) => v.code,
    );
  const before = await versions();
  const box = page.locator(`${WB} .cm-content`);
  const control = page.getByTestId("compose-view");
  const tools = page.getByTestId("live-tools");
  const button = (name: string) => tools.getByRole("button", { name, exact: true });
  await page.getByTestId("studio-tools").getByRole("radio", { name: "All tools" }).click();
  await expect(tools).toBeVisible();
  await expect(page.getByTestId("bar-ruler")).toBeVisible();
  await expect(page.locator(`${WB} .cm-line`).first()).toBeInViewport();
  expect((await page.locator(`${WB} .cm-line`).first().boundingBox())?.y).toBeLessThan(255);
  await page.screenshot({ path: testInfo.outputPath("00-studio.png") });
  await control.click();
  await expect(box).toBeFocused();
  await page.keyboard.press("ControlOrMeta+End");
  await button("Select phrase").click();
  await button("Rotate").click();
  await button("Compare in mix").click();
  await expect(tools).toContainText("Original with written parts");
  expect(await rms(page, 400)).toBeGreaterThan(0.005);
  await expect(tools).toContainText("Variation with written parts");
  await expect(tools.locator(".oak-phrase-line").last().locator("[data-sounding]")).toHaveCount(1);
  await expect(box.locator(".cm-line").filter({ hasText: "mel:" })).toBeInViewport({ ratio: 0.9 });
  await page.screenshot({ path: testInfo.outputPath("02-compare.png") });
  expect(await rms(page, 400)).toBeGreaterThan(0.005);
  await page.keyboard.press("Escape");
  await expect(box).toBeFocused();
  await expect(box).toContainText("d4 [f4 a4] ~ c5");
  expect(await versions()).toEqual(before);
  await page.keyboard.press("ControlOrMeta+Shift+Enter");
  await expect(tools).toContainText("Original with written parts");
  await button("Apply variation").click();
  await expect(box).toContainText("c5 [a4 f4] ~ d4");
  await page.keyboard.press("ControlOrMeta+Shift+e");
  await expect(control).toHaveAttribute("aria-pressed", "false");
  await expect(box).toBeFocused();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(box).toContainText("d4 [f4 a4] ~ c5");
  expect(await versions()).toEqual(before);
});

test("the keyboard can finish a new part without losing focus, even while the sketch plays", async ({
  page,
}, testInfo) => {
  await unlockFirstLessons(page);
  await useUiPrefs(page, { theme: "paper" });
  const code = skippingStones;
  const id = await createSketch(page, "Skipping stones", code, { key: { tonic: "F", mode: "major" } });
  await openSketch(page, id);
  await page.getByTestId("studio-tools").getByRole("radio", { name: "All tools" }).click();
  await expect(page.getByTestId("live-tools")).toBeVisible();
  await page.locator(`${WB} .cm-content`).click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.screenshot({ path: testInfo.outputPath("00-paper.png") });
  await page.getByTestId("compose-view").click();
  const box = page.locator(`${WB} .cm-content`);
  await expect(box).toBeFocused();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.locator(WB)).toHaveAttribute("data-playing", "1");
  const samples = page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const times: number[] = [];
        const key = (e: KeyboardEvent) => {
          const start = performance.now();
          if (e.key === "Escape") {
            window.clearTimeout(cleanup);
            window.removeEventListener("keydown", key, true);
            requestAnimationFrame(() => resolve(times));
          } else requestAnimationFrame(() => times.push(performance.now() - start));
        };
        const cleanup = window.setTimeout(() => {
          window.removeEventListener("keydown", key, true);
          resolve(times);
        }, 15000);
        window.addEventListener("keydown", key, true);
      }),
  );
  await page.keyboard.press("Enter");
  const line = 'hats: s("hh [~ hh] ~ hh*2").gain(.28)';
  await page.keyboard.type(line);
  await expect(box).toContainText(line);
  await page.keyboard.press("Enter");
  await page.keyboard.type('clap: s("cp ~ [cp cp] ~").');
  await expect(page.getByRole("listbox", { name: "Completions" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("01-typing.png") });
  await page.keyboard.press("Escape");
  const times = (await samples).sort((a, b) => a - b);
  console.log(
    "Studio keydown to frame (ms)",
    times.length,
    times[Math.floor(times.length * 0.5)],
    times[Math.floor(times.length * 0.95)],
    times.at(-1),
  );
  await page.keyboard.type("gain(.5)");
  await expect(box).toContainText('clap: s("cp ~ [cp cp] ~").gain(.5)');
  await expect(box).toBeFocused();
  await expect(page.locator(WB)).toHaveAttribute("data-playing", "1");
  await page.keyboard.press("ControlOrMeta+.");
});

test("the ruler selects a loop in score time and the desk returns to the same draft", async ({
  page,
}, info) => {
  await unlockFirstLessons(page);
  await useUiPrefs(page, { theme: "bark", motion: "off" });
  await page.setViewportSize({ width: 1280, height: 720 });
  const code = skippingStones;
  const id = await createSketch(page, "Skipping stones", code, { key: { tonic: "F", mode: "major" } });
  await openSketch(page, id);
  await page.getByTestId("studio-tools").getByRole("radio", { name: "All tools" }).click();
  const bars = page.getByTestId("bar-ruler").getByRole("button");
  const bench = page.locator(WB);
  const edit = bench.locator(".cm-content");
  const drum = bench.getByTestId("mute-drums").locator(".studio-dot");
  await expect(drum).toBeVisible();
  await expect(bench.locator(".oak-live-info strong")).toHaveCSS(
    "color",
    await drum.evaluate((e) => getComputedStyle(e).backgroundColor),
  );
  const rect = await bars.nth(3).boundingBox();
  if (!rect) throw new Error("Missing bar");
  await page.mouse.move(rect.x + rect.width / 2, rect.y + 12);
  await page.mouse.down();
  await page.mouse.move(rect.x - 1.5 * rect.width, rect.y + 12, { steps: 5 });
  await expect(bench).not.toHaveAttribute("data-loop", /.+/);
  await page.mouse.up();
  await expect(bench).toHaveAttribute("data-loop", "2-4");
  await bars.nth(1).click();
  await expect(bench).toHaveAttribute("data-loop", "2-2");
  await bars.nth(3).click({ modifiers: ["Shift"] });
  await expect(bench).toHaveAttribute("data-loop", "2-4");
  await bars.nth(3).press("Shift+ArrowLeft");
  await expect(bench).toHaveAttribute("data-loop", "2-3");
  await expect(page.getByTestId("bar-counter")).toHaveText("2.1 / 4");
  await expect(bench).toHaveAttribute("data-playing", "0");
  await page.getByTestId("play-toggle").click();
  await expect(bench).toHaveAttribute("data-looping", "1");
  await expect(page.getByTestId("bar-counter")).toHaveText("2.2 / 4");
  await expect(page.locator(".oak-live-pager")).toContainText("Bar 2");
  const codeBottom = await bench.locator(".oak-wb-editor").evaluate((e) => e.getBoundingClientRect().bottom);
  const actionsTop = await page.getByTestId("live-tools").evaluate((e) => e.getBoundingClientRect().top);
  expect(Math.abs(codeBottom - actionsTop)).toBeLessThan(2);
  await page.screenshot({ path: info.outputPath("studio-loop.png") });
  await bars.nth(3).click();
  await expect(page.getByTestId("bar-counter")).toHaveText(/^4\./);
  await page.getByTestId("play-toggle").click();
  await page.getByTestId("loop-toggle").click();
  const divider = bench.getByRole("separator", { name: "Resize code and score" });
  await expect(divider).toHaveAttribute("aria-valuenow", "54");
  const width = async () => (await edit.boundingBox())?.width ?? 0;
  const before = await width();
  await divider.press("Shift+ArrowLeft");
  expect(await width()).toBeLessThan(before - 40);
  await divider.press("Enter");
  await expect(divider).toHaveAttribute("aria-valuenow", "54");
  const handle = await divider.boundingBox();
  if (!handle) throw new Error("Missing divider");
  await page.mouse.move(handle.x + 8, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + 110, handle.y + handle.height / 2, { steps: 5 });
  await page.mouse.up();
  expect(await width()).toBeGreaterThan(before + 65);
  await divider.dblclick();
  await expect(divider).toHaveAttribute("aria-valuenow", "54");
  await edit.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(" // draft");
  await page.getByRole("button", { name: "Sketch settings and tools" }).click();
  await expect(page.getByRole("button", { name: "Back to code" })).toBeInViewport();
  await page.getByRole("button", { name: "Back to code" }).click();
  await expect(edit).toBeFocused();
  await page.keyboard.type(" 2");
  await expect(edit).toContainText("// draft 2");
  await page.getByRole("button", { name: "Version history", exact: true }).click();
  await expect(page.getByTestId("version-history")).toBeInViewport();
  await expect(page.getByTestId("version-row")).toHaveCount(1);
  await page.screenshot({ path: info.outputPath("studio-tools.png") });
});

test("the first transport keeps Band and timing beside the count and returns to code", async ({ page }) => {
  await unlockFirstLessons(page);
  await page.setViewportSize({ width: 960, height: 640 });
  const id = await createSketch(page, "Bicycle bells", "setcpm(112/4)", { bpm: 112 });
  await openSketch(page, id);
  const timing = page.getByTestId("transport").getByRole("button", { name: "Band and timing" });
  await expect(timing).toBeInViewport();
  const play = await page.getByTestId("play-toggle").boundingBox();
  const settings = await timing.boundingBox();
  if (!play || !settings) throw new Error("Missing first transport");
  expect(Math.abs(play.y - settings.y)).toBeLessThan(8);
  await timing.click();
  await expect(page.getByLabel("Key: tonic")).toBeInViewport();
  await page.getByRole("button", { name: "Hide settings" }).click();
  await expect(page.locator(`${WB} .cm-content`)).toBeFocused();
});

test("a compound bar has two pulses and three subdivisions per pulse in the ruler and strip", async ({
  page,
}, info) => {
  await unlockFirstLessons(page);
  await useUiPrefs(page, { theme: "paper" });
  await page.setViewportSize({ width: 1280, height: 720 });
  const id = await createSketch(page, "Rolling tide", 'setcpm(78/2)\nkeys: note("d4 f4 a4 c5 a4 f4")', {
    meter: "6/8",
    bpm: 78,
  });
  await openSketch(page, id);
  await page.getByTestId("studio-tools").getByRole("radio", { name: "All tools" }).click();
  const ruler = page.getByTestId("bar-ruler");
  await expect(ruler).toHaveAttribute("data-compound", "true");
  await expect(ruler.getByRole("button").first().locator("i")).toHaveCount(2);
  const strip = page.getByTestId("live-rhythm");
  await expect(strip).toHaveAttribute("data-compound", "true");
  await expect(strip.locator(".oak-live-beat")).toHaveCount(2);
  await expect(strip.getByRole("button")).toHaveCount(6);
  await page.screenshot({ path: info.outputPath("compound.png") });
});
