import type { UnitSongDetail } from "@oak/api";
import { rms } from "../../studio/e2e/helpers.ts";
import { expect, stepIs, test } from "./support.ts";
import { api, noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("an octave riff can take over the opening without optional rests or an answer bar", async ({
  page,
}, testInfo) => {
  await seed(page, "after U01.L09");
  await page.goto("/learn/U02.L01?step=S7");
  await stepIs(page, "S7");
  const list = page.getByTestId("make-checklist");
  const save = page.getByTestId("save-sketch");
  const play = page.getByTestId("play-toggle");
  const code = page.getByTestId("editor-root").locator(".cm-content");
  const write = async (riff: string) => {
    await code.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(`setcpm(96/4)\nmel: note("${riff}").s("piano")`);
  };
  await expect(list.getByRole("list", { name: "Required for the brief" }).getByRole("listitem")).toHaveCount(
    1,
  );
  await expect(list.getByRole("list", { name: "Optional ideas" }).getByRole("listitem")).toHaveCount(3);
  await write("c4 c5 c4");
  await expect(list.getByRole("status")).toContainText("C sounds at 2 heights");
  await expect(save).toHaveText("Save into your song anyway");
  await expect(save).toBeEnabled();

  await write("c3 c4 c5 c4");
  await play.click();
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-playing", "1");
  await expect(list.getByRole("status")).toContainText("Brief met.");
  await expect(list).not.toContainText(/not yet|still open/i);
  await expect(list.locator('[data-rule="space"]')).toHaveAttribute("data-ok", "0");
  await expect(list.locator('[data-rule="two-bars"]')).toHaveAttribute("data-ok", "0");
  await expect(save).toHaveText("Save into your song");
  const solo = page.getByRole("button", { name: /^Solo .*\(today's code\)$/ });
  await solo.click();
  await expect(solo).toHaveAttribute("aria-pressed", "true");
  expect(await rms(page, 1200)).toBeGreaterThan(0.001);
  await play.click();
  await noOverflow(page);
  await list.screenshot({ path: testInfo.outputPath("octaves.png") });
  const sent = page.waitForRequest((req) => req.url().endsWith("/U02.L01/steps/S7/attempts"));
  await save.click();
  expect((await sent).postDataJSON().result).toMatchObject({ status: "pass", score: 1 });
  const done = page.getByTestId("lesson-complete");
  await expect(done).toBeVisible();
  const tools = done.locator("dd").filter({ hasText: "Choose an instrument" });
  await expect(tools.getByText('.s("piano")', { exact: true })).toHaveCount(1);
  await expect(tools.getByText('.s("…")', { exact: true })).toBeVisible();
  await expect(tools.getByText('.s("plainkeys")', { exact: true })).toBeVisible();
  await tools.screenshot({ path: testInfo.outputPath("instruments.png") });
  const { body } = await api<UnitSongDetail>(page, "GET", "/songs/U02");
  const take = body?.takes.find((t) => t.lessonId === "U02.L01");
  expect(take?.code).toContain('note("c3 c4 c5 c4")');
  expect(take?.cells).toEqual(["lead@intro"]);
});

test("a last-second edit gets its own grade even if the previous riff passed", async ({ page }) => {
  await seed(page, "after U01.L09");
  await page.goto("/learn/U02.L01?step=S7");
  await stepIs(page, "S7");
  const next = 'setcpm(96/4)\nmel: note("c3 c4 c4 c3").s("piano")';
  const code = page.getByTestId("editor-root").locator(".cm-content");
  await code.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText('setcpm(96/4)\nmel: note("c3 c4 c5 c4").s("piano")');
  await expect(page.getByTestId("make-status")).toContainText("Brief met.");
  const sent = page.waitForRequest((req) => req.url().endsWith("/U02.L01/steps/S7/attempts"));
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(next);
  await page.getByTestId("save-sketch").click();
  expect((await sent).postDataJSON()).toMatchObject({
    response: { code: next },
    result: { status: "fail" },
  });
  await expect(page.getByTestId("lesson-complete")).toBeVisible();
});
