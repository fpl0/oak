import type { CourseProgress, StepAttemptResult, UnitSongDetail } from "@oak/api";
import { expect, stepIs, test } from "./support.ts";
import { api, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("a completed Make distinguishes saved work, the practice starter and recovered edits", async ({
  page,
}) => {
  await seed(page, "after U02.L08");
  const lesson = "U03.L01";
  const href = `/learn/${lesson}?step=S8`;
  const save = page.getByTestId("save-sketch");
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  const replay = page.getByTestId("make-replay");
  const open = async () => {
    await page.goto(href);
    const start = page.getByTestId("new-song-start");
    await start.or(save).first().waitFor();
    if (await start.isVisible()) await start.click();
    await stepIs(page, "S8");
    await expect(editor).toBeVisible();
  };
  const write = async (code: string) => {
    await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(code);
  };
  const takes = async () =>
    (await api<UnitSongDetail>(page, "GET", "/songs/U03")).body?.takes.filter((t) => t.lessonId === lesson);
  const original = 'setcpm(101/4)\nmel: note("e4 ~ d4 a4").s("piano")';
  const edit = 'setcpm(96/4)\nmel: note("e5 g4 d4 a4").s("piano")';
  await open();
  await expect(replay).toHaveCount(0);
  await write(original);
  await save.click();
  await expect(page.getByTestId("coda-song-grew")).toBeVisible();
  const saved = (await takes())?.[0];
  if (!saved) throw Error("Missing first take");
  expect(saved.code).toBe(original);
  let posts = 0;
  page.on("request", (req) => {
    if (req.method() === "POST" && /\/(sketches|attempts|complete|takes)$/.test(req.url())) posts++;
  });
  // An older completion remains valid after an update to the lesson.
  await page.route("**/api/lessons/progress", async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as CourseProgress;
    const row = body.lessons.find((l) => l.lessonId === lesson);
    if (row) row.completedVersion = 1;
    await route.fulfill({ response, json: body });
  });
  await open();
  await expect(replay).toContainText("Lesson complete", { timeout: 4000 });
  await expect(replay).toContainText("updated");
  await expect(replay).toContainText("starter");
  await expect(replay.getByRole("link", { name: /Studio/ })).toHaveAttribute(
    "href",
    `/studio/${saved.sketchId}`,
  );
  await expect(replay.getByRole("link", { name: /history/i })).toHaveAttribute(
    "href",
    "/song/U03#song-history-h",
  );
  await expect(page.getByTestId("step-how")).toContainText("optional");
  await expect(save).toContainText("Save new take");
  await save.focus();
  await page.keyboard.press("Enter");
  const warning = page.getByRole("dialog", { name: /new take/i });
  await expect(warning).toBeVisible();
  await expect(warning).toContainText("tempo");
  await page.keyboard.press("Escape");
  await expect(save).toBeFocused();
  expect(await takes()).toHaveLength(1);
  expect(posts).toBe(0);
  await write('setcpm(101/4)\nmel: note("e4 d4").gain(0)');
  await expect(page.getByTestId("make-save-line")).toContainText("could silence");
  await write(edit);
  await page.getByTestId("sketch-title").fill("A rehearsal");
  await expect(replay).toContainText("practice copy");
  await page.reload();
  await expect(replay).toContainText("draft");
  await expect(editor).toContainText("e5 g4 d4 a4");
  await expect(page.getByTestId("sketch-title")).toHaveValue("A rehearsal");
  expect(posts).toBe(0);
  const attempt = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/steps/S8/attempts"),
  );
  await save.click();
  await expect(warning).toHaveCount(0);
  const result = (await (await attempt).json()) as StepAttemptResult;
  expect(result.attempt.practice).toBe(true);
  expect(result.evidence).toHaveLength(0);
  await expect(page.getByTestId("coda-song-grew")).toBeVisible();
  const history = await takes();
  expect(history?.map((t) => t.code)).toEqual([original, edit]);
  expect(history?.[0]?.sketchId).not.toEqual(history?.[1]?.sketchId);
  await open();
  await expect(replay).toContainText("starter");
  await expect(replay.getByRole("link", { name: /Studio/ })).toHaveAttribute(
    "href",
    `/studio/${history?.[1]?.sketchId}`,
  );
  await replay.getByRole("link", { name: /history/i }).click();
  await expect(page.getByTestId("song-history")).toBeVisible();
  await expect(page.getByTestId("song-take")).toHaveCount(2);
});

test("returning to core and side Makes keeps the earlier take reachable even when its brief was open", async ({
  page,
}) => {
  await seed(page, "after U03.L02");
  for (const [lesson, step, unit] of [
    ["U03.L03", "S8", "U03"],
    ["A1.L01", "S7", "A1"],
  ] as const) {
    const url = `/learn/${lesson}?step=${step}`;
    const save = page.getByTestId("save-sketch");
    const editor = page.getByTestId("editor-root").locator(".cm-content");
    const revisit = page.getByTestId("make-replay");
    const start = page.getByTestId("new-song-start");
    await page.goto(url);
    await start.or(save).first().waitFor();
    if (await start.isVisible()) await start.click();
    await expect(editor).toBeVisible();
    await expect(revisit).toHaveCount(0);
    await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText('setcpm(101/4)\nmel: note("g4 g4").s("sine")');
    await expect(save).toContainText("anyway");
    await save.click();
    await expect(page.getByTestId("lesson-complete")).toBeVisible();
    await page.goto(url);
    await expect(revisit).toContainText("Lesson complete");
    await expect(revisit).toContainText(lesson === "U03.L03" ? "from an earlier lesson" : "Oak’s starter");
    await expect(revisit).not.toContainText("Brief met");
    const takes = async () =>
      (await api<UnitSongDetail>(page, "GET", `/songs/${unit}`)).body?.takes.filter(
        (t) => t.lessonId === lesson,
      );
    const earlier = (await takes())?.[0];
    if (!earlier) throw Error("Missing earlier song sketch");
    const link = revisit.getByRole("link", { name: /Studio/ });
    await expect(link).toHaveAttribute("href", `/studio/${earlier.sketchId}`);
    if (lesson === "U03.L03") {
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/studio/${earlier.sketchId}`));
      await expect(page.locator(".cm-content").first()).toContainText("g4 g4");
    } else {
      await save.click();
      const warning = page.getByRole("dialog", { name: /new take/i });
      await warning.getByRole("button", { name: "Keep editing" }).click();
      expect(await takes()).toHaveLength(1);
      await save.click();
      await warning.getByRole("button", { name: "Save starter as new take" }).click();
      await expect(page.getByTestId("lesson-complete")).toBeVisible();
      const saved = await takes();
      expect(saved).toHaveLength(2);
      expect(saved?.[0]).toEqual(earlier);
    }
  }
});

test("failed completion after a confirmed Studio save can retry without duplicating a sketch", async ({
  page,
}) => {
  await seed(page, "after U02.L08");
  const save = page.getByTestId("save-sketch");
  const start = page.getByTestId("new-song-start");
  await page.goto("/learn/U03.L01?step=S8");
  await start.or(save).first().waitFor();
  if (await start.isVisible()) await start.click();
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText('setcpm(101/4)\nmel: note("e4 d4 a4").s("piano")');
  let created = 0;
  let block = true;
  page.on("response", (response) => {
    if (response.ok() && response.url().endsWith("/api/sketches") && response.request().method() === "POST")
      created++;
  });
  await page.route("**/api/lessons/U03.L01/complete", (route) =>
    block ? route.abort("connectionfailed") : route.continue(),
  );
  await save.click();
  await expect.poll(() => created).toBe(1);
  await expect.soft(page.getByText(/sketch is in Studio/i)).toBeVisible({ timeout: 4000 });
  await expect(page.getByTestId("make-replay")).toHaveCount(0);
  await expect(editor).toContainText("e4 d4 a4");
  block = false;
  await save.click();
  await expect(page.getByTestId("coda-song-grew")).toBeVisible();
  expect(created).toBe(1);
});

test("a standalone completed Make links to its saved sketch without suggesting song replacement", async ({
  page,
}) => {
  await seed(page, "after U02.L08");
  const url = "/learn/U00.L01?step=S5";
  await page.goto(url);
  const save = page.getByTestId("save-sketch");
  await expect(save).toContainText("Save new sketch");
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText('setcpm(91/4)\ns("cp ~ cp ~")');
  await save.click();
  await expect(page.getByTestId("lesson-complete")).toBeVisible();
  await page.goto(url);
  const review = page.getByTestId("make-replay");
  await expect(review).toContainText("Lesson complete");
  await expect(review.getByRole("link", { name: /Studio/ })).toHaveAttribute("href", /^\/studio\/sk_/);
  await expect(review.getByRole("link", { name: /Song history/ })).toHaveCount(0);
  await expect(save).toContainText("Save new sketch");
});
