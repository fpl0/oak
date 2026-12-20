import type { CourseProgress, SessionPlan } from "@oak/api";
import { expect, playEarTarget, stepIs, test } from "./support.ts";
import { api, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("an early Quick sketch and reload retain the listening question at the midpoint", async ({ page }) => {
  await seed(page, "after U02.L02");
  const target = async (targetMinutes: number) => {
    expect((await api(page, "PUT", "/profile", { targetMinutes })).status).toBe(200);
  };
  const id = "U02.L03";
  const progress = async (splitPart: "A" | null) => {
    const course = (await api<CourseProgress>(page, "GET", "/lessons/progress")).body;
    const row = course?.lessons.find((l) => l.lessonId === id);
    expect(row).toMatchObject({ splitPart: null, currentStep: "S4", status: "in_progress" });
    const today = (await api<SessionPlan>(page, "GET", "/session/today")).body;
    expect(today).toMatchObject({ mapItemId: id, main: { splitPart, resumeStep: "S4" } });
  };
  try {
    await target(15);
    await page.goto(`/learn/${id}?step=S3`);
    await stepIs(page, "S3");
    const positioned = page.waitForResponse(
      (r) => r.url().endsWith(`${id}/position`) && r.request().method() === "PUT",
    );
    await page.getByTestId("continue").click();
    await stepIs(page, "S4");
    expect((await positioned).ok()).toBe(true);
    await progress("A");
    await page.goto(`/learn/${id}`);
    await stepIs(page, "S4");
    const counter = page.getByTestId("ear-progress");
    await expect(counter).toHaveAttribute("data-number", "1");
    await playEarTarget(page);
    await page.getByTestId("lesson-step").locator("[data-option]").first().click();
    await page.getByTestId("check").click();
    await page.getByTestId("ear-next").press("Enter");
    await expect(counter).toHaveAttribute("data-number", "2");
    await page.getByTestId("wrap-up").click();
    await page.getByTestId("save-quick").click();
    await expect(page.getByTestId("lesson-complete")).toBeVisible();
    await progress("A");
    for (const minutes of [15, 20, 25, 15]) {
      await target(minutes);
      await progress(minutes === 15 ? "A" : null);
      await page.goto(`/learn/${id}`);
      await stepIs(page, "S4");
      await expect(counter).toHaveAttribute("data-number", "2");
    }
  } finally {
    await target(20);
  }
});
