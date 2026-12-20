import type { CoreCompletion, Session } from "@oak/api";
import { expect, test } from "@playwright/test";
import { advanceDays, api, blockHmr, expectNoOverflow, seed } from "./support.ts";
import { openToday } from "./w5-helpers.ts";
import { codaOfLastDay } from "./w6-helpers.ts";

test.beforeEach(async ({ page }) => {
  await blockHmr(page);
});

for (const [point, id, href] of [
  ["J.CP1 due", "J.CP1", "/checkpoint/J.CP1"],
  ["JC4.S2 done", "JC4.S3", "/capstone/JC4"],
] as const) {
  test(`after a review day the Jazz link returns to ${id} from Today and Course`, async ({
    page,
    request,
  }) => {
    await seed(request, point, { practice: false });
    const session = await api<Session>(request, "POST", "/api/session/start", {
      kind: "review",
      mapItemId: null,
      targetMinutes: 20,
    });
    await api(request, "POST", `/api/session/${session.id}/end`, {
      wrappedEarly: false,
      phaseMs: { warmup: 10000, main: 60000, make: 0, coda: 0 },
    });
    const c = await api<CoreCompletion>(request, "GET", "/api/course/completion");
    expect(c.open.some((o) => o.id === id && o.available)).toBe(true);
    await openToday(page);
    await expect(page.getByTestId("today-done")).toBeVisible();
    const link = page.getByTestId("open-to-you").getByRole("link", { name: /Jazz Harmony/ });
    await expect(link).toHaveAttribute("href", href);
    await link.press("Enter");
    await expect.poll(() => new URL(page.url()).pathname).toBe(href);
    await page.goto("/oak?view=course");
    const branch = page.locator('[data-testid="course-branch"][data-track="J"]');
    await expect(branch.getByRole("link")).toHaveAttribute("href", href);
    await expect(page.locator("#unit-J2")).toContainText("second jazz checkpoint");
    await expectNoOverflow(page);
  });
}

test("Progress locates the cross-track lessons without opening a locked lesson or project", async ({
  page,
  request,
}) => {
  await seed(request, "two tracks in progress", { practice: false });
  await page.goto("/progress");
  const sound = page.getByTestId("progress-tracks").locator('[data-track="A"]');
  const project = sound.locator('[data-capstone="AC2"]');
  await expect(project).toHaveAttribute("data-status", "locked");
  await expect(project.locator('a[href^="/capstone/"]')).toHaveCount(0);
  await expect(project.getByRole("link", { name: /R1/ })).toHaveAttribute("href", /#unit-R1$/);
  await project.getByRole("link", { name: /J3/ }).click();
  await expect(page.locator("#unit-J3")).toBeFocused();
  await expect(page.locator("#unit-J3").locator('a[href^="/learn/J3.L04"]')).toHaveCount(0);
  await expect(page.locator("#unit-A1")).toContainText("sound checkpoint");
  await page.setViewportSize({ width: 440, height: 820 });
  await expectNoOverflow(page);
});

test("Folk Transcription explains the melodic requirement and links its own practice", async ({
  page,
  request,
}) => {
  await codaOfLastDay(page, request, "C2 released");
  const release = page.getByTestId("coda-release-next");
  await expect(release).toContainText("90%");
  await expect(release).toContainText("different days");
  await advanceDays(request, 1);
  await openToday(page);
  const gate = page.getByTestId("x1-gate");
  await expect(gate).toContainText("level 3 now, 4 opens it");
  await expect(gate).toContainText("90%");
  await expect(gate).toContainText("different days");
  await gate.getByRole("link", { name: /Practise melodic dictation/i }).click();
  await expect(page).toHaveURL(/practice\/fam.mel.dictation/);
  await expect(page.getByTestId("start-set")).toBeEnabled({ timeout: 20000 });
});
