import type { CheckpointAttemptStart, CheckpointSubmit } from "@oak/api";
import { expect, test } from "./support.ts";
import { reseedFresh, seed, setQuiet } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("the pitch checkpoint submits one plain-keys melody with one required mark", async ({ page }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
  await seed(page, "after U02.L08");
  await setQuiet(page, true);
  await page.goto("/checkpoint/U02");
  const started = page.waitForResponse((r) => r.url().endsWith("/checkpoints/U02.CP/start"));
  await page.getByTestId("start-checkpoint").click();
  const attempt = (await (await started).json()) as CheckpointAttemptStart;
  for (const item of attempt.items) {
    await expect(page.getByTestId("lesson-step")).toHaveAttribute("data-step", `I${item.idx + 1}`);
    if (item.source.kind === "make") break;
    await page.getByTestId("skip-item").click();
  }
  await expect(page.getByText(/Aim for 2–4 bars/).first()).toBeVisible();
  const code = 'setcpm(96/4)\nmel: note("<[d5 g4 f4] [a4 ~ b4 d5]>").s("plainkeys")';
  await page.getByTestId("editor-root").locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(code);
  await page.getByTestId("save-sketch").click();
  await expect(page.getByTestId("checkpoint-answers")).toHaveCount(0);
  const handedIn = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().endsWith("/checkpoints/U02.CP/attempts"),
  );
  await page.getByTestId("hand-in").click();
  const body = (await handedIn).postDataJSON() as CheckpointSubmit;
  expect(body.makeSketchId).toBeTruthy();
  const graded = body.items.filter((i) => !i.skipped);
  expect(graded).toHaveLength(1);
  expect(graded[0]).toMatchObject({ score: 1, response: { code }, result: { status: "pass" } });
  expect(graded[0]?.result?.rubric?.filter((r) => r.required).map((r) => r.ruleId)).toEqual(["five-notes"]);
  await expect(page.getByTestId("checkpoint-make-line")).toContainText("saved as a sketch");
});

test("the scale checkpoint accepts a new eight-bar phrase and shows a distinct optional pause", async ({
  page,
}) => {
  await seed(page, "after U04.L01");
  await setQuiet(page, true);
  await page.goto("/checkpoint/U03");
  const started = page.waitForResponse((r) => r.url().endsWith("/checkpoints/U03.CP/start"));
  await page.getByTestId("start-checkpoint").click();
  const attempt = (await (await started).json()) as CheckpointAttemptStart;
  for (const item of attempt.items) {
    await expect(page.getByTestId("lesson-step")).toHaveAttribute("data-step", `I${item.idx + 1}`);
    if (item.source.kind === "make") break;
    await page.getByTestId("skip-item").click();
  }
  await expect(
    page.getByText(
      "An eight-bar melody moves between two or more note names in each half and ends on C in bar 8",
    ),
  ).toBeVisible();
  await expect(page.getByText(/The first half pauses on G/)).toBeVisible();
  const code = 'setcpm(96/4)\nmel: note("<g4 e4 d4 a4 b4 f4 g4 c5>").s("piano")';
  await page.getByTestId("editor-root").locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(code);
  await page.getByTestId("save-sketch").click();
  const handedIn = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().endsWith("/checkpoints/U03.CP/attempts"),
  );
  await page.getByTestId("hand-in").click();
  const body = (await handedIn).postDataJSON() as CheckpointSubmit;
  expect(body.makeSketchId).toBeTruthy();
  const graded = body.items.find((i) => !i.skipped);
  expect(graded).toMatchObject({ score: 1, response: { code }, result: { status: "pass" } });
  expect(graded?.result?.rubric?.filter((r) => r.required).map((r) => r.ruleId)).toEqual(["home-on-1"]);
  await expect(page.getByTestId("checkpoint-make-line")).toContainText("saved as a sketch");
});
