import type { CourseProgress, OnboardingState, Profile } from "@oak/api";
import { type APIRequestContext, expect, test } from "@playwright/test";
import {
  expectStep,
  fromTheReaction,
  noHmr,
  partContinue,
  partRetry,
  reactContinue,
  resetData,
} from "./helpers.ts";
import { stack } from "./playwright.config.ts";

type Snapshots = { onboarding: OnboardingState; profile: Profile; "lessons/progress": CourseProgress };
async function snapshot<Name extends keyof Snapshots>(
  request: APIRequestContext,
  name: Name,
): Promise<Snapshots[Name]> {
  const res = await request.get(`${stack.apiURL}/api/${name}`, { headers: { "x-oak": "1" } });
  expect(res.ok()).toBe(true);
  return res.json();
}

test.beforeEach(async ({ request, page }) => {
  await resetData(request, stack.apiURL);
  await noHmr(page);
  await fromTheReaction(page, request, stack.apiURL, 6);
});

test("deferring a second ear test keeps the saved one and advances", async ({ page, request }) => {
  await reactContinue(page).click();
  await page.getByTestId("prefs-continue").click();
  await page.getByTestId("tutor-continue").click();
  await page.getByTestId("lr-play").click();
  await page.getByTestId("lr-left").click();
  await partContinue(page).click();
  await expectStep(page, "mic");
  await page.getByTestId("onb-back").click();
  await expect(page.getByTestId("lr-saved")).toBeVisible();
  await partRetry(page).click();
  await page.getByTestId("part-skip").click();
  await expectStep(page, "mic");
  await expect.poll(async () => (await snapshot(request, "onboarding")).step).toBe("mic");
  const saved = await snapshot(request, "onboarding");
  expect(saved.completed).toContain("headphones");
  expect(saved.skipped).not.toContain("headphones");
});

test("a slow earlier save cannot overwrite Quiet mode on return", async ({ page, request }) => {
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  let held = false;
  const steps: string[] = [];
  await page.route("**/api/onboarding", async (route) => {
    const req = route.request();
    if (req.method() === "PUT") {
      const step = req.postDataJSON().step;
      steps.push(step);
      if (step === "prefs") {
        held = true;
        await gate;
      }
    }
    await route.continue();
  });
  const put = (step: string) =>
    page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/onboarding") &&
        r.request().method() === "PUT" &&
        r.request().postDataJSON().step === step,
    );
  const prefs = put("prefs");
  const sing = put("first-sing");
  try {
    await reactContinue(page).click();
    await expect.poll(() => held).toBe(true);
    await page.getByTestId("prefs-listen").click();
    await expectStep(page, "first-sing");
    // The local mirror is immediately up to date even while the server is waiting.
    await expect
      .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("oak.onboarding.v1") ?? "{}").step))
      .toBe("first-sing");
    expect(steps).toEqual(["prefs"]);
  } finally {
    release();
  }
  await Promise.all([prefs, sing]);
  const saved = await snapshot(request, "onboarding");
  expect(saved.step).toBe("first-sing");
  await page.goto("/");
  await expect(page.getByText("Step 6 of 8: Your first note.")).toBeVisible({ timeout: 15000 });
});

test("an interrupted Finish stays at the coda and can be retried without losing Sketch 001", async ({
  page,
  request,
}) => {
  await reactContinue(page).click();
  await page.getByTestId("prefs-listen").click();
  await page.getByTestId("first-sing-start").click();
  await partContinue(page).click();
  await page.getByTestId("sketch-save").click();
  await expectStep(page, "coda");
  let failed = false;
  await page.route("**/api/onboarding", (route) => {
    const req = route.request();
    if (req.method() === "PUT" && req.postDataJSON().finished && !failed) {
      failed = true;
      return route.fulfill({ status: 503, body: "Unavailable" });
    }
    return route.continue();
  });
  await expect.poll(async () => (await snapshot(request, "onboarding")).step).toBe("coda");
  const sketchId = (await snapshot(request, "onboarding")).sketchId;
  const firstLesson = async () =>
    (await snapshot(request, "lessons/progress")).lessons.find((l) => l.lessonId === "U00.L01");
  expect(sketchId).toBeTruthy();
  await page.getByTestId("coda-done").click();
  await expect(page.getByText("That didn't save")).toBeVisible();
  await expectStep(page, "coda");
  expect((await snapshot(request, "profile")).onboardedAt).toBeNull();
  expect((await snapshot(request, "onboarding")).finishedAt).toBeNull();
  expect((await firstLesson())?.status).not.toBe("completed");
  await page.getByTestId("coda-done").click();
  await expect(page).toHaveURL("/");
  const saved = await snapshot(request, "onboarding");
  expect(saved.sketchId).toBe(sketchId);
  expect(saved.finishedAt).toBeTruthy();
  expect((await snapshot(request, "profile")).onboardedAt).toBeTruthy();
  expect((await firstLesson())?.status).toBe("completed");
});

test("a direct link to earlier preferences stays on the learner's chosen screen", async ({
  page,
  request,
}) => {
  await reactContinue(page).click();
  await page.getByTestId("prefs-listen").click();
  await expectStep(page, "first-sing");
  await expect.poll(async () => (await snapshot(request, "onboarding")).step).toBe("first-sing");
  await page.goto("/onboarding/prefs");
  await expectStep(page, "prefs");
  await page.getByTestId("flavour-indie").click();
  await page.getByTestId("prefs-listen").click();
  await expectStep(page, "first-sing");
});
