import type { StepState } from "@oak/api";
import { expect, stepIs, test } from "./support.ts";
import { api, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("a lesson update offers the previous Make without changing the grade or newer edits", async ({
  page,
}) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
  await seed(page, "after U03.L08");
  await page.goto("/learn/U03.L09?step=S6");
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  const title = page.getByTestId("sketch-title");
  const earlier = page.getByTestId("previous-make-draft");
  const useDraft = earlier.getByRole("button", { name: "Use earlier draft" });
  const save = page.getByTestId("save-sketch");
  const start = page.getByTestId("new-song-start");
  await start.or(save).first().waitFor();
  if (await start.isVisible()) await start.click();
  await stepIs(page, "S6");
  const state = async () => (await api<StepState>(page, "GET", "/lessons/U03.L09/steps/S6")).body;
  const before = await state();
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/(attempts|complete|sketches|takes)$/.test(r.url())) sent.push(r.url());
  });
  const code =
    '// earlier work\nsetcpm(101/4)\nmel: note("<[d4 c4 e4 d4] [f4 g4 a4 g4] [g4 d4 f4 g4] a4>").s("piano")';
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(code);
  await title.fill("Before updating");
  const play = page.getByTestId("play-toggle");
  await play.click();
  await expect(play).toHaveAccessibleName("Stop");
  await play.click();
  await expect(page.getByTestId("make-checklist")).not.toHaveAttribute("data-state", "pending");
  await page.reload();
  await expect(editor).toContainText("earlier work");
  await expect(title).toHaveValue("Before updating");
  await expect(earlier).toHaveCount(0);

  // Simulate the last release's keys, using the actual draft written
  // above. Works against either a bundle or the source lesson.
  const currentKey = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("oak.lesson.draft.U03.L09.S6.code."));
    if (!key) throw Error("No saved Make draft");
    const old = key.replace(/\.(\d+)\.(\d+)$/, (_, version, series) => `.${Number(version) - 1}.${series}`);
    const { code, title } = JSON.parse(localStorage.getItem(key) ?? "{}").v;
    localStorage.setItem(old, JSON.stringify({ v: { code, title, assisted: true } }));
    localStorage.removeItem(key);
    return key;
  });
  await page.reload();
  await expect(earlier).toBeVisible({ timeout: 5000 });
  const originalTitle = await title.inputValue();
  await expect(editor).not.toContainText("earlier work");
  await earlier.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(earlier.getByRole("textbox")).toHaveValue(code);
  await expect(useDraft).toBeEnabled();
  // An edit to the current copy must not be overwritten. Its predecessor
  // stays readable if the learner wants to copy an individual line.
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText("// a newer edit");
  await expect(useDraft).toBeDisabled();
  await expect(editor).toContainText("a newer edit");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(useDraft).toBeEnabled();
  await title.fill("Newer title");
  await expect(useDraft).toBeDisabled();
  await expect(earlier.getByRole("textbox")).toHaveValue(code);
  await page.reload();
  await expect(title).toHaveValue("Newer title");
  await earlier.locator("summary").click();
  await expect(useDraft).toBeDisabled();
  await title.fill(originalTitle);
  await expect(useDraft).toBeEnabled();
  await useDraft.focus();
  await page.keyboard.press("Enter");
  await expect(editor).toContainText("earlier work");
  await expect(title).toHaveValue("Before updating");
  await expect(earlier).toHaveCount(0);
  await expect
    .poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}").v?.assisted, currentKey))
    .toBe(true);
  await page.reload();
  await expect(editor).toContainText("earlier work");
  await expect(title).toHaveValue("Before updating");
  await expect(earlier).toHaveCount(0);
  expect(sent).toHaveLength(0);
  expect(await state()).toEqual(before);
  const lesson = (await import("../../../../content/core/U03/L09/lesson.ts")).default;
  const make = lesson.steps.find((s) => s.id === "S6")?.exercise;
  const attempt = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/steps/S6/attempts"));
  await save.click();
  expect((await attempt).postDataJSON()).toMatchObject({
    exerciseVersion: make?.version,
    tutorAssisted: true,
    response: { code },
  });
  await expect(page.getByTestId("lesson-complete")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.keys(localStorage).filter((k) => k.startsWith("oak.lesson.draft.U03.L09.S6.code.")),
      ),
    )
    .toEqual([]);
});
