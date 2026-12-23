import { expect, type Page, test } from "@playwright/test";
import { stack } from "./playwright.config.ts";

async function backend(page: Page, backend: "off" | "auto") {
  const res = await page.request.put(`${stack.apiURL}/api/settings/tutor`, {
    headers: { "X-Oak": "1", Origin: stack.baseURL, "Content-Type": "application/json" },
    data: { value: { backend, softMonthlyUsd: 25, softWarnedMonth: null } },
  });
  expect(res.ok(), await res.text()).toBe(true);
}

// Isolate the catalogue from any earlier drill set on the shared, disposable area stack.
async function openPractice(page: Page, completed: string[] = []) {
  await page.routeWebSocket(/.*/, () => {});
  await page.route("**/api/drills/families", (route) => route.fulfill({ json: { families: [], cards: [] } }));
  await page.route("**/api/lessons/progress", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.lessons = body.lessons
      .filter((l: { lessonId: string }) => completed.includes(l.lessonId))
      .map((l: object) => ({ ...l, status: "completed" }));
    await route.fulfill({ response, json: body });
  });
  await page.goto("/practice");
  const box = page.getByRole("searchbox", { name: "Find a drill or cards" });
  await expect(box).toBeVisible({ timeout: 30000 });
  return box;
}

test("a first-hour melody search with the tutor off reaches a playable writing task and preserves the course gate", async ({
  page,
}, info) => {
  await backend(page, "off");
  try {
    await page.setViewportSize({ width: 1120, height: 800 });
    const posts: string[] = [];
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("request", (r) => {
      if (r.method() === "POST" && /\/api\/(?:tutor|drills|lessons|srs)\//.test(r.url())) posts.push(r.url());
    });
    const search = await openPractice(page);
    const launch = page.getByTestId("practice-listening");
    const start = launch.getByRole("button", { name: "Try a two-bar melody" });
    await expect(start).toBeVisible();
    await search.fill("melody");
    await expect(launch).toContainText("No course credit");
    const dictation = page.locator('[data-family="fam.mel.dictation"]');
    await expect(dictation).toHaveAttribute("data-status", "locked");
    await expect(dictation).toContainText("Unlocks in unit 3");
    await expect(dictation.getByRole("link")).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("first-hour-search.png") });
    const now = page.getByRole("button", { name: /Ready now/ });
    await expect(now).toContainText("Ready now · 1");
    await now.click();
    await expect(dictation).toHaveCount(0);
    await expect(start).toBeVisible();
    await expect(page.getByText("No matching drills or cards")).toHaveCount(0);
    await start.focus();
    await page.keyboard.press("Enter");
    const room = page.getByRole("dialog", { name: "Listening room" });
    await expect(room.getByRole("radio", { name: "Write by ear" })).toBeChecked();
    await expect(room).toContainText("Three silver keys");
    const editor = room.locator(".cm-content");
    await expect(editor).toContainText('note("~")', { timeout: 20000 });
    const play = room.getByRole("button", { name: "Hear the part", exact: true });
    await play.click();
    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              (
                globalThis as { __oakStrudel?: { master: { level(): { rms: number } } } }
              ).__oakStrudel?.master.level().rms ?? 0,
          ),
        { timeout: 15000 },
      )
      .toBeGreaterThan(0.001);
    await expect(play).toBeVisible({ timeout: 18000 });
    await room.getByRole("button", { name: "Select the rest" }).click();
    await page.keyboard.insertText("d4 ~ ~ ~");
    await expect(editor).toContainText("d4 ~ ~ ~");
    await editor.press("ControlOrMeta+Enter");
    const check = room.getByRole("button", { name: "Check my part" });
    await expect(check).toBeEnabled({ timeout: 15000 });
    await check.click();
    await expect(room).toContainText(/Bar [12] · beat/);
    await page.keyboard.press("Escape");
    await expect(start).toBeFocused();
    await expect(search).toHaveValue("melody");
    await now.click();
    await expect(dictation).toHaveAttribute("data-status", "locked");
    expect(posts).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await backend(page, "auto");
  }
});

test("musical search opens the correct listening example and keeps playable drills available", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 860, height: 760 });
  const search = await openPractice(page, ["U01.L01", "U03.L10"]);
  await search.fill("write a melody by ear");
  const now = page.getByRole("button", { name: /Ready now/ });
  await now.click();
  const link = page.getByRole("link", { name: "Practise Melodic dictation" });
  await expect(link).toHaveAttribute("href", /practice\/fam.mel.dictation/);
  await search.fill("beat");
  await expect(page.getByRole("link", { name: "Practise Tap the pulse" })).toBeVisible();
  await search.fill("chord changes");
  const listen = page.getByTestId("practice-listening");
  await expect(listen).toContainText("last chord");
  await listen.getByRole("button", { name: "Listen by ear" }).click();
  const room = page.getByRole("dialog", { name: "Listening room" });
  await expect(room).toContainText("The unexpected landing");
  await expect(room.getByRole("radio", { name: "Compare takes" })).toBeChecked();
  await page.keyboard.press("Escape");
  await search.fill("melod");
  await expect(link).toBeVisible();
  await page.screenshot({ path: info.outputPath("open-melody.png") });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
  await search.fill("zzquartz");
  await expect(listen).toHaveCount(0);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(search).toHaveValue("");
  await expect(now).toHaveAttribute("aria-pressed", "false");
});

test("Quiet mode keeps a microphone-only drill out of the first open count", async ({ page }) => {
  const response = await page.request.put(`${stack.apiURL}/api/voice/quiet`, {
    headers: { "X-Oak": "1", Origin: stack.baseURL, "Content-Type": "application/json" },
    data: { quiet: true, scope: "today" },
  });
  expect(response.ok()).toBe(true);
  await openPractice(page, ["U00.L01", "U00.L02"]);
  const match = page.locator('[data-family="fam.pit.match"]');
  await expect(match).toContainText("Needs mic");
  await expect(page.getByTestId("stage-A-count")).toContainText("0 of");
  await page.getByRole("button", { name: /Ready now/ }).click();
  await expect(match).toHaveCount(0);
  await expect(page.getByTestId("practice-listening")).toBeVisible();
});
