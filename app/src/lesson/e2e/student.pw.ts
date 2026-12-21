import { completeLessons, expect, stepIs, test, tryAgainIfShown } from "./support.ts";
import { noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("an empty edit at the end of a bass line accepts a first keystroke from Edit outlined code", async ({
  page,
}) => {
  await seed(page, "after U08.L04");
  completeLessons(["A1.L01", "A1.L02"]);
  await page.goto("/learn/A1.L03?step=S4");
  await stepIs(page, "S4");

  const editor = page.getByTestId("editor-root").locator(".cm-content");
  await expect(editor).toContainText(".lpf(500)");
  const starter = await editor.textContent();
  await page.getByRole("button", { name: "Edit outlined code" }).click();
  await expect(editor).toBeFocused();
  // This insertion point has no text to select. Starting at the top of the file silently loses the edit.
  await page.keyboard.insertText(".decay(.2).sustain(0)");
  await expect.poll(() => editor.textContent()).toBe(`${starter}.decay(.2).sustain(0)`);

  await page.getByTestId("play-toggle").click();
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-playing", "1");
  await page.getByTestId("check").click();
  await expect(page.getByTestId("continue")).toBeEnabled();
  await noOverflow(page);
});

test("minor dictation keeps the pickup out of bar 1 and offers the same replay for partial credit", async ({
  page,
}) => {
  await seed(page, "after U10.L08");
  await page.goto("/learn/U10.L09?step=S2");
  await stepIs(page, "S2");

  const pickup = page.getByTestId("loop-bar-0");
  const firstBar = page.getByTestId("loop-bar-1");
  await expect(pickup).toHaveText(/pickup/i);
  await expect(firstBar).toHaveText("1");
  const source = page.getByTestId("play-source");
  const again = page.getByTestId("listen-again");

  // Two real learner edits. The first misses three pitches, the second just one.
  for (const [notes, status] of [
    ["0 0 0 1", "fail"],
    ["2 2 2 1", "pass"],
  ] as const) {
    await tryAgainIfShown(page);
    await pickup.click();
    await expect(pickup).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: "Edit outlined code" }).click();
    await page.keyboard.insertText(`<[~ ~ ~ -3] [${notes}] [2 2 0@2]>`);
    await page.getByTestId("check").click();
    await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", status);
    if (status === "pass") {
      await expect(page.getByTestId("step-feedback-summary")).toContainText(/polish/i);
      await expect(page.getByTestId("continue")).toBeEnabled();
    } else {
      await expect(page.getByTestId("first-wrong-bar")).toContainText(/bar 1\b/i);
    }
    await expect(again).toHaveText(/listen to bar 1\b/i);
    await again.click();
    await expect(source).toHaveAttribute("data-playing", "1");
    await expect(firstBar).toHaveAttribute("aria-checked", "true");
    await expect(pickup).toHaveAttribute("aria-checked", "false");
    await source.click();
  }
});

test("a learner can hear both calls above the fold and edit each outlined gap by keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 820, height: 760 });
  await seed(page, "after U02.L06");
  await page.goto("/learn/U02.L07?step=S5");
  await stepIs(page, "S5");
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  await expect(editor).toContainText("e4 ~ ~ ~");
  const target = page.getByTestId("ab-b");
  await expect(target).toBeInViewport({ ratio: 1 });
  await expect(target).toHaveCount(1);
  await target.click();
  await expect(page.getByTestId("ab-now")).toContainText("target");
  await page.getByTestId("ab-now").getByRole("button", { name: "Stop" }).click();
  for (const [gap, line] of [
    [1, "d4 c4"],
    [2, "d4 b3"],
  ] as const) {
    const button = page.getByRole("button", { name: `Edit gap ${gap}` });
    await button.focus();
    await button.press("Enter");
    await expect(editor).toBeFocused();
    await expect.poll(() => page.evaluate(() => document.getSelection()?.toString())).toBe("~ ~");
    await page.keyboard.insertText(line);
  }
  await expect(editor).toContainText("e4 d4 c4 ~");
  await expect(editor).toContainText("e4 d4 b3 ~");
  await page.getByTestId("check").click();
  await expect(page.getByTestId("continue")).toBeEnabled();
  const panel = page.getByTestId("feedback-panel");
  for (const label of [
    "A rest after each phrase",
    "Play the call on a pitched instrument",
    "Play the answer on a pitched instrument",
  ])
    await expect(panel.getByText(`${label}: done`)).toHaveCount(1);
  await expect(target).toHaveCount(1);
  await expect(panel).not.toContainText(/heard-1|heard-2|rest-at-the-end/);
  await expect(
    panel.locator("button.oak-issue-row").filter({ hasText: "A rest after each phrase" }),
  ).toHaveCount(0);
  await noOverflow(page);
});
