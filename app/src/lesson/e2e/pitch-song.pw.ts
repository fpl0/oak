import type { StepAttemptResult, UnitSongDetail } from "@oak/api";
import { expect, stepIs, test } from "./support.ts";
import { api, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("an opening melody earns credit once and keeps its saved take on a practice rewrite", async ({
  page,
}) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
  await seed(page, "after U02.L08");
  const save = page.getByTestId("save-sketch");
  const check = page.getByTestId("make-checklist");
  const open = async () => {
    await page.goto("/learn/U03.L01?step=S8");
    const start = page.getByTestId("new-song-start");
    await start.or(save).first().waitFor();
    if (await start.isVisible()) await start.click();
    await stepIs(page, "S8");
  };
  const write = async (code: string) => {
    await page.getByTestId("editor-root").locator(".cm-content").click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(code);
  };
  const record = async () => {
    const attempt = page.waitForResponse(
      (r) => r.request().method() === "POST" && r.url().endsWith("/U03.L01/steps/S8/attempts"),
    );
    await save.click();
    await expect(page.getByTestId("coda-song-grew")).toBeVisible();
    return (await (await attempt).json()) as StepAttemptResult;
  };
  const takes = async () =>
    (await api<UnitSongDetail>(page, "GET", "/songs/U03")).body?.takes.filter(
      (t) => t.lessonId === "U03.L01",
    );
  const opening = 'setcpm(88/4)\nmelody: note("<[d5 b4 g4] [d5 ~ b4 g4]>").s("piano")';
  await open();
  await write(opening);
  await expect(check).toContainText("Brief met.", { timeout: 5000 });
  const first = await record();
  expect(first.attempt.passed).toBe(true);
  expect(first.evidence).toContainEqual(
    expect.objectContaining({ skillId: "S01", score: 1, sourceKind: "rubric-rule" }),
  );
  const saved = (await takes())?.[0];
  expect(saved).toMatchObject({ code: opening, cells: ["lead@intro"], labels: { melody: "lead" } });
  await open();
  const draft = 'setcpm(88/4)\nmel: note("a4 g4").s("piano")';
  await write(draft);
  await expect(check).toContainText("Answer bar 1");
  const later = await record();
  expect(later.attempt).toMatchObject({ practice: true, passed: false });
  expect(later.evidence).toHaveLength(0);
  expect(later.reviews).toHaveLength(0);
  expect(later.state.result).toEqual(first.state.result);
  expect((await takes())?.map((t) => t.code)).toEqual([opening, draft]);
});
