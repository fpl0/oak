import type { SessionPlan, StepState } from "@oak/api";
import type { Page } from "@playwright/test";
import { expect, playEarTarget, stepIs, test } from "./support.ts";
import { api, noOverflow, reseedFresh, seed } from "./w3support.ts";
import { lessonDef, walkLesson } from "./walk.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

async function respond(page: Page, n: number) {
  const progress = page.getByTestId("ear-progress");
  await expect(progress).toHaveAttribute("data-number", String(n));
  await playEarTarget(page);
  await page.getByTestId("lesson-step").locator("[data-option]").first().click();
  await page.getByTestId("check").click();
  await expect(page.getByTestId("ear-next")).toBeEnabled();
}

test("a long standalone set keeps the estimate across redraws and only suggests a break halfway", async ({
  page,
}) => {
  await seed(page, "after U09.L02");
  await api(page, "PUT", "/profile", { targetMinutes: 20 });
  await page.setViewportSize({ width: 1152, height: 720 });
  // Wrap up resumes at the first unfinished graded step. Walk both earlier
  // checks in this throwaway lesson before testing a return to the set.
  await page.goto("/learn/U09.L03?step=S4");
  await walkLesson(page, await lessonDef("U09.L03"), {
    lessonId: "U09.L03",
    from: "S4",
    until: "S6",
    quiet: true,
    mic: false,
    mistakes: false,
  });
  const time = page.getByTestId("ear-time");
  const pause = page.getByTestId("ear-break");
  const next = page.getByTestId("ear-next");
  await expect(time).toContainText("About 2½ min of audio total");
  const opening = await time.textContent();
  const redrawn = page.waitForResponse((r) => r.url().endsWith("/steps/S6/series") && r.ok());
  await page.getByTestId("new-series").click();
  await redrawn;
  await expect(time).toHaveText(opening ?? "");
  await respond(page, 1);
  await expect(pause).toHaveCount(0);
  await next.click();
  await respond(page, 2);
  await expect(next).toBeFocused();
  await expect(pause).toContainText("quick sketch");
  await expect(time).toContainText("of audio left");
  const halfway = await time.textContent();
  await noOverflow(page);
  await expect(next).toBeInViewport();
  await expect(pause).toBeInViewport();
  await page.goto("/learn/U09.L03");
  await stepIs(page, "S6");
  await expect(time).toHaveText(halfway ?? "");
  await expect(pause).toContainText("Halfway");
  await page.getByTestId("wrap-up").click();
  await page.getByTestId("save-quick").click();
  await expect(page.getByTestId("lesson-complete")).toBeVisible();
  await page.goto("/learn/U09.L03");
  await stepIs(page, "S6");
  await expect(time).toHaveText(halfway ?? "");
  await expect(page.getByTestId("ear-progress")).toHaveAttribute("data-number", "2");
  await page.getByRole("button", { name: "Dismiss break reminder" }).click();
  await expect(pause).toHaveCount(0);
  await expect(next).toBeFocused();
  await next.press("Enter");
  await respond(page, 3);
  await expect(pause).toHaveCount(0);
  await expect(time).toHaveCount(0);
  await next.click();
  await expect(page.getByTestId("ear-progress")).toHaveAttribute("data-number", "4");
  await expect(time).toHaveCount(0);
  await expect(page.getByTestId("continue")).toBeDisabled();
});

test("the halfway cue in a session uses Pause and Resume without changing the saved draw", async ({
  page,
}) => {
  await seed(page, "after U11.L04");
  await api(page, "PUT", "/profile", { targetMinutes: 20 });
  await page.route(/\/api\/session\/today(\?.*)?$/, async (route) => {
    const response = await route.fetch();
    const plan = (await response.json()) as SessionPlan;
    await route.fulfill({
      response,
      json: {
        ...plan,
        kind: "lesson",
        mapItemId: "U11.L05",
        main: { ...plan.main, resumeStep: "S5", splitPart: null },
        warmup: { ...plan.warmup, plannedSec: 0, items: [] },
      },
    });
  });
  await page.goto("/");
  await page.getByTestId("start-session").click({ timeout: 30000 });
  await stepIs(page, "S5");
  const next = page.getByTestId("ear-next");
  const pause = page.getByTestId("ear-break");
  for (let n = 1; n <= 3; n++) {
    await expect(pause).toHaveCount(0);
    await respond(page, n);
    if (n < 3) await next.click();
  }
  await expect(pause).toContainText("Pause above");
  await expect(pause).toContainText("Resume");
  const saved = async () => {
    const { body, status } = await api<StepState>(page, "GET", "/lessons/U11.L05/steps/S5");
    if (!body) throw new Error(`Missing saved question state (HTTP ${status})`);
    return body;
  };
  const before = await saved();
  expect(before.earSet?.answered).toBe(3);
  await page.getByTestId("pause").click();
  await expect(page.getByTestId("paused")).toBeVisible();
  await page.getByTestId("resume").click();
  await expect(next).toBeEnabled();
  const after = await saved();
  expect(after.earSet).toEqual(before.earSet);
  expect(after.seriesNo).toBe(before.seriesNo);
  await next.click();
  await expect(page.getByTestId("ear-progress")).toHaveAttribute("data-number", "4");
  await expect(pause).toHaveCount(0);
});

test("ordinary short sets keep the plain counter", async ({ page }) => {
  await seed(page, "fresh");
  await page.goto("/learn/U02.L03?preview=true&step=S4");
  await stepIs(page, "S4");
  await expect(page.getByTestId("ear-progress")).toBeVisible();
  await expect(page.getByTestId("ear-time")).toHaveCount(0);
  await expect(page.getByTestId("ear-break")).toHaveCount(0);
});
