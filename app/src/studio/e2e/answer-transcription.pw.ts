import type { SketchDetail } from "@oak/api";
import { expect, test } from "@playwright/test";
import { api, createSketch, openSketch, rms, unlockFirstLessons } from "./helpers.ts";

test("answer from blank or with my original bass, hear both endings and keep the reason", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const call =
    'setcpm(112/3)\nmelody: note("<[a4@2 c5] [d5 c5 a4] [g4 e4 g4] [f4@2 ~]>").s("vibes")\nbass: note("<f2 bb2 c2 f2>").s("triangle")';
  const id = await createSketch(page, "A small change", call, {
    originKind: "transcription",
    originId: "test-transcription",
    bpm: 112,
    meter: "3/4",
    key: { tonic: "F", mode: "major" },
    note: "My tune · transcription v1",
  });
  await openSketch(page, id);
  const card = page.getByTestId("answer-transcription");
  const source = async () =>
    (await page.locator(".cm-content").first().locator(".cm-line").allTextContents()).join("\n");
  await card.locator("summary").click();
  await card.getByRole("button", { name: "Start an answer from blank" }).click();
  await expect(page.locator(".cm-content").first()).toHaveText("");
  await expect(page.locator(".cm-content").first()).toBeFocused();
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(source).toBe(call);
  await card.getByLabel("Where to start my answer").selectOption("melody");
  await card.getByRole("button", { name: "Make room for my part" }).click();
  await expect(page.locator(".cm-content").first()).toBeFocused();
  const answer = "<[a4 bb4 c5] [d5@2 f5] [e5 g4 c5] [a4 g4 f4]>";
  await page.keyboard.insertText(answer);
  const result = call.replace(/<[^>]+>/, answer);
  await expect.poll(source).toBe(result);
  await card.getByLabel("Hear the ending · up to two bars").check();
  await card.getByRole("button", { name: "Transcription then answer" }).click();
  await expect(card).toContainText("Playing Transcription");
  await expect.poll(() => rms(page, 350)).toBeGreaterThan(0.001);
  await expect(card).toContainText("Playing Answer");
  await expect.poll(() => rms(page, 350)).toBeGreaterThan(0.001);
  await card.getByRole("button", { name: "Stop", exact: true }).click();
  await card.getByRole("button", { name: "Save and explain my choice" }).click();
  const why = "I walked down to F to give the reply a softer landing";
  await page.getByTestId("version-name").fill(why);
  await page.getByRole("button", { name: /^Save v[0-9]+$/ }).click();
  await expect(page.getByTestId("version-name")).toHaveCount(0);
  await expect(card).toContainText(why);
  await expect(card).not.toContainText("Try a second ending");
  await page.reload();
  await expect(card.locator("summary")).toContainText("Your answer · v");
  await card.locator("summary").click();
  await expect(card).toContainText(why);
  await expect.poll(source).toBe(result);
  const sk = (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body;
  expect(sk.versions.find((v) => v.version === 1)?.code).toBe(call);
  expect(sk.versions.at(-1)).toMatchObject({ code: result, note: why, meter: "3/4" });
});

test("a partial transcription compares its last notes with the answer’s own ending", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const call = 'setcpm(102/3)\nbass: arrange([6, note("<[eb2 ~ bb2] ~ ~ ~ ~ ~>")]).s("triangle")';
  const id = await createSketch(page, "An opening", call, {
    originKind: "transcription",
    originId: "partial-transcription",
    bpm: 102,
    meter: "3/4",
    note: "My opening · transcription v1",
  });
  await openSketch(page, id);
  const card = page.getByTestId("answer-transcription");
  await card.locator("summary").click();
  await card.getByLabel("Hear the ending · up to two bars").check();
  await expect(card).toContainText("Transcription · bar 1");
  await card.getByRole("button", { name: "Start an answer from blank" }).click();
  const answer = 'setcpm(102/3)\nmelody: arrange([6, note("<g4 f4 d4 g4 [f4 d4] eb4>")]).s("triangle")';
  await page.keyboard.insertText(answer);
  await expect(card).toContainText("Transcription · bar 1 → Answer · bars 5–6", { timeout: 20000 });
  await card.getByRole("button", { name: "Transcription then answer" }).click();
  await expect(card).toContainText("Playing Transcription");
  await expect.poll(() => rms(page, 300)).toBeGreaterThan(0.001);
  await expect(card).toContainText("Playing Answer", { timeout: 12000 });
  await expect.poll(() => rms(page, 300)).toBeGreaterThan(0.001);
  await card.getByRole("button", { name: "Stop", exact: true }).click();
  await card.getByLabel("Hear the ending · up to two bars").uncheck();
  await expect(card).not.toContainText("Transcription · bar");
  await expect(page.locator(".cm-content").first()).toContainText("g4 f4 d4 g4");
  const sk = (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body;
  expect(sk.versions.find((v) => v.version === 1)?.code).toBe(call);
});
