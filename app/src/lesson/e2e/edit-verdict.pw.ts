import type { StepAttemptResult, StepState } from "@oak/api";
import type { OakStrudel } from "@oak/strudel";
import type { Page } from "@playwright/test";
import { expect, stepIs, test } from "./support.ts";
import { api, reseedFresh, seed } from "./w3support.ts";

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
});
test.afterAll(async ({ request }) => reseedFresh(request));
const path = "/lessons/U03.L01/steps/S5";
const editor = (page: Page) => page.getByTestId("editor-root").locator(".cm-content");
const back = (page: Page) => page.getByRole("button", { name: "Previous step", exact: true });
const next = (page: Page) => page.getByRole("button", { name: "Next step", exact: true });
const state = async (page: Page) => (await api<StepState>(page, "GET", path)).body;
const sent = (page: Page) => {
  const codes: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith(`${path}/attempts`))
      codes.push(r.postDataJSON().response.code);
  });
  return codes;
};
async function write(page: Page, phrase: string) {
  await page.getByRole("button", { name: "Edit outlined code" }).click();
  await page.keyboard.insertText(phrase);
  await expect(editor(page)).toContainText(phrase);
}
async function checked(page: Page, trigger: () => Promise<void>) {
  const done = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith(`${path}/attempts`),
    { timeout: 10000 },
  );
  await trigger();
  const outcome = (await (await done).json()) as StepAttemptResult;
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "fail");
  await expect(page.getByTestId("result-retry")).toBeEnabled();
  return outcome;
}
async function editing(page: Page) {
  await expect(page.getByTestId("step-feedback")).toHaveCount(0, { timeout: 2500 });
  await expect(page.getByTestId("result-retry")).toHaveCount(0);
  await expect(page.getByTestId("check")).toBeEnabled();
  await expect(page.getByTestId("issue-row")).toHaveCount(0);
  await expect(editor(page).locator(".oak-mark-error,.oak-mark-ok,.oak-mark-hint")).toHaveCount(0);
}
const first = "d4 d4 d4";
const edit = "g4 b4 ~ g4";
test("Looking back lets a learner edit and check the new version without changing recorded work", async ({
  page,
}) => {
  await seed(page, "after U03.L01");
  await page.goto("/learn/U03.L01?step=S8");
  await stepIs(page, "S8");
  for (const id of ["S7", "S6", "S5"]) {
    await back(page).click();
    await stepIs(page, id);
  }
  const before = await state(page);
  const codes = sent(page);
  await write(page, first);
  const miss = await checked(page, () => page.getByTestId("check").click());
  expect(miss.attempt.practice).toBe(true);
  await expect(page.getByTestId("ab-a")).toBeVisible({ timeout: 3000 });
  await expect(page.getByTestId("issue-row").first()).toBeVisible();
  await write(page, edit);
  await editing(page);
  await expect(page.getByTestId("ab-controls")).toHaveCount(0);
  await expect(editor(page)).toBeFocused();
  const play = page.getByTestId("play-toggle");
  await play.click();
  await expect(play).toHaveAccessibleName("Stop");
  await play.click();
  await editing(page);
  await next(page).click();
  await stepIs(page, "S6");
  await page.keyboard.press("Alt+ArrowLeft");
  await stepIs(page, "S5");
  await expect(editor(page)).toContainText(edit);
  await editing(page);
  expect(codes).toHaveLength(1);
  await editor(page).click();
  const again = await checked(page, () => page.keyboard.press("ControlOrMeta+Shift+Enter"));
  expect(codes).toHaveLength(2);
  expect(codes[1]).toContain(edit);
  expect(again.attempt.practice).toBe(true);
  expect(again.evidence).toEqual([]);
  expect(again.reviews).toEqual([]);
  expect(again.state.result).toEqual(before?.result);
  expect(again.state.rung).toBe(before?.rung);
  const yours = page.getByTestId("ab-a");
  await yours.click();
  await expect(yours).toHaveAttribute("aria-pressed", "true");
  const notes = await page.evaluate(() => {
    const { transport } = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
    return transport
      .haps(0, 1)
      .filter((h) => h.track === "mel")
      .map((h) => String(h.value.note).toLowerCase());
  });
  expect(notes).toEqual(edit.split(" ").filter((n) => n !== "~"));
  expect(codes).toHaveLength(2);
  await expect(page.getByTestId("continue")).toBeEnabled();
});
test("editing a counted miss keeps its hint rung and rechecks just the changed draft on Play", async ({
  page,
}) => {
  await seed(page, "after U02.L08");
  await page.goto("/learn/U03.L01?step=S5");
  await stepIs(page, "S5");
  const codes = sent(page);
  await write(page, first);
  const miss = await checked(page, () => page.getByTestId("check").click());
  expect(miss.attempt.practice).toBeFalsy();
  await page.getByTestId("hint").click();
  await expect(page.getByTestId("hint-texts")).toBeVisible();
  await write(page, edit);
  await editing(page);
  await expect(page.getByTestId("continue")).toBeDisabled();
  await expect(page.getByTestId("ab-controls")).toHaveCount(0);
  await expect(page.getByTestId("reveal")).toHaveCount(0);
  expect(codes).toHaveLength(1);
  const play = page.getByTestId("play-toggle");
  const retry = await checked(page, () => play.click());
  expect(retry.attempt.hintRung).toBe(1);
  expect(retry.state.attempts).toBe(2);
  expect(codes[1]).toContain(edit);
  await play.click();
  await page.reload();
  await stepIs(page, "S5");
  await expect(editor(page)).toContainText(edit);
  await editing(page);
  expect((await state(page))?.rung).toBe(1);
  expect(codes).toHaveLength(2);
});
