import type { SketchDetail } from "@oak/api";
import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";
import { allStudioTools, api, createSketch, openSketch, rms, unlockFirstLessons } from "./helpers.ts";

test("mark an independent waltz, revise, decide blind and keep the reason private across release", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const code = 'setcpm(120/3)\nmel: arrange([1, note("~ ~ g4")], [4, note("c4 d4 e4")]).s("sine").gain(.35)';
  const pickup = { units: [1, 1] };
  const id = await createSketch(page, "Turning round", code, {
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
  const errors: string[] = [];
  const privateText = [
    "Leave space before the last note",
    "Turned the middle note into a rest",
    "The gap makes the return clear",
  ] as const;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (
      privateText.some((text) => r.postData()?.includes(text) || r.url().includes(encodeURIComponent(text)))
    )
      errors.push("A note left this browser");
  });
  await openSketch(page, id);
  const notes = page.getByTestId("final-listen");
  const expand = notes.getByRole("button", { name: /Final listen/ });
  await expect(expand).toContainText("Blind comparison by bar");
  await expand.click();
  await expect(notes).toContainText("Enter a bar number");
  const bar = notes.getByRole("textbox", { name: "Bar", exact: true });
  await notes.getByLabel("What do you want a listener to notice?").fill(privateText[0]);
  await notes.getByRole("button", { name: "Listen without guides" }).click();
  const hidden = page.getByRole("dialog", { name: "Final listen", exact: true });
  await expect(hidden.getByRole("button", { name: "Mark this moment" })).toBeEnabled({ timeout: 20000 });
  await page.waitForFunction(() => {
    const oak = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
    return oak.transport.audibleCycle() > 0.5;
  });
  await hidden.getByRole("button", { name: "Mark this moment" }).click();
  await hidden.getByRole("button", { name: "Stop" }).click();
  await expect(bar).toHaveValue("1");
  await bar.fill("3");
  await expect(notes).toContainText("play your sketch to save it");
  const revised = code.replace("d4", "~").replace(".35", ".6");
  await page.locator(".cm-content").first().click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(revised);
  await notes.getByRole("button", { name: "Keep this bar" }).click();
  await notes.getByLabel("What did you change there?").fill(privateText[1]);
  const compare = notes.getByTestId("passage-compare");
  await expect(compare).toHaveAttribute("data-blind", "on");
  await expect(compare).toContainText("Bars 2–4");
  const one = compare.getByTestId("compare-a");
  const two = compare.getByTestId("compare-b");
  await expect(one).toHaveText("1");
  await expect(two).toHaveText("2");
  const choice = notes.getByRole("button", { name: "I prefer 1" });
  await expect(choice).toBeDisabled();
  await one.click();
  await expect(one).toHaveAttribute("aria-pressed", "true", { timeout: 30000 });
  expect(await rms(page, 600)).toBeGreaterThan(0.001);
  await expect(choice).toBeDisabled();
  await two.click();
  await expect(two).toHaveAttribute("aria-pressed", "true");
  expect(await rms(page, 850)).toBeGreaterThan(0.001);
  const progress = compare.getByRole("progressbar", { name: "Passage playback" });
  await expect(progress).toBeVisible();
  expect(Number(await progress.getAttribute("value"))).toBeGreaterThan(0.2);
  await compare.getByRole("button", { name: "Hear from start" }).click();
  await expect.poll(async () => Number(await progress.getAttribute("value"))).toBeLessThan(0.45);
  await compare.getByRole("button", { name: "Stop" }).click();
  await expect(choice).toBeDisabled();
  await one.click();
  await expect(notes).toContainText("Hear 2 all the way", { timeout: 12000 });
  await two.click();
  await expect(choice).toBeEnabled({ timeout: 12000 });
  await choice.click();
  await expect(compare).toHaveAttribute("data-blind", "revealed");
  await expect(one).toHaveText(/^1: (current draft|version 1)$/);
  const reason = notes.getByLabel("What did you hear that helped you decide?");
  await reason.fill(privateText[2]);
  // A second judgement has its own marker and leaves the first explanation intact.
  await bar.fill("1");
  await expect(compare).toHaveAttribute("data-blind", "on");
  await expect(compare).toContainText("Bars 1–2");
  await expect(choice).toBeDisabled();
  await one.click();
  await expect(one).toHaveAttribute("aria-pressed", "true", { timeout: 30000 });
  await expect(notes).toContainText("Hear 2 all the way", { timeout: 12000 });
  await two.click();
  await expect(two).toHaveAttribute("aria-pressed", "true");
  await notes.getByRole("button", { name: "About the same" }).click();
  await expect(reason).toHaveValue("");
  await notes.getByRole("button", { name: "Bar 3", exact: true }).click();
  await expect(reason).toHaveValue(privateText[2]);
  await page.getByRole("button", { name: "Make a B-side" }).click();
  await expand.click();
  await expect(reason).toHaveValue(privateText[2]);
  await page.getByRole("button", { name: "Save as B-side" }).click();
  await page.getByRole("link", { name: "Open the track", exact: true }).click();
  await expect(page.getByTestId("track-eyebrow")).toContainText("B-side");
  await expand.click();
  await expect(notes).toContainText("Strudel score for this version");
  await expect(reason).toHaveValue(privateText[2]);
  await expect(bar).toHaveValue("3");
  await expect(compare).toHaveAttribute("data-blind", "revealed");
  await notes.getByRole("button", { name: "Bar 1", exact: true }).click();
  await expect(notes).toContainText("You heard no clear winner.");
  await notes.getByRole("button", { name: "Clear choice and reason" }).click();
  await expect(compare).toHaveAttribute("data-blind", "on");
  await notes.getByRole("button", { name: "Bar 3", exact: true }).click();
  await expect(reason).toHaveValue(privateText[2]);
  // The released score can play independently of Studio or a recorded take.
  await notes.getByRole("button", { name: "Listen without guides" }).click();
  await expect(hidden.getByRole("button", { name: "Move marker here" })).toBeEnabled({ timeout: 20000 });
  expect(await rms(page, 600)).toBeGreaterThan(0.001);
  await hidden.getByRole("button", { name: "Stop" }).click();
  const saved = (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body.versions.at(-1);
  expect(saved).toMatchObject({ code: revised, analysis: { pickup, bars: 5 } });
  for (const text of privateText) expect(JSON.stringify(saved)).not.toContain(text);
  expect(errors).toEqual([]);
});

test("the beginner sketch stays uncluttered until all tools are requested", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const id = await createSketch(page, "Simply", 'setcpm(90/4)\nmel: note("c4 e4 c4 e4").s("piano")');
  await openSketch(page, id);
  await expect(page.getByTestId("final-listen")).toHaveCount(0);
  await allStudioTools(page);
  await expect(page.getByTestId("final-listen")).toBeVisible();
  await expect(page.getByRole("button", { name: "Listen without guides" })).not.toBeVisible();
});
