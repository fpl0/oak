import type { FamilyId, Session } from "@oak/api";
import { expect, test } from "@playwright/test";
import { DAY, fixtureBootstrap, fixturePlan, fixtureSession, warmItem } from "../../session/fixtures.ts";
import { stack } from "./playwright.config.ts";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
});

test("Today and Resume both wait for Start before counting a pulse", async ({ page }) => {
  // A synthetic Today session. The drill runs on the throwaway server as an independent warm-up.
  const plan = fixturePlan();
  const familyId = "fam.rhy.pulse" as FamilyId;
  plan.warmup.items = [warmItem(`${DAY}:w:0`, { kind: "anchor", familyId, rated: false })];
  let open: Session | null = null;
  await page.clock.setFixedTime(Date.parse(`${DAY}T12:00:00Z`));
  await page.route("**/api/bootstrap", (route) =>
    route.fulfill({ json: fixtureBootstrap({ openSession: open }) }),
  );
  await page.route(/\/api\/session\/today(\?.*)?$/, (route) => route.fulfill({ json: plan }));
  await page.route("**/api/session/start", (route) => {
    open = fixtureSession({ id: "ses_ready", tabId: route.request().postDataJSON().tabId });
    return route.fulfill({ json: open });
  });
  await page.route(/\/api\/session\/day(\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        day: DAY,
        open,
        openSessions: open ? [open] : [],
        ended: [],
        doneForToday: false,
        summarySessionId: null,
      },
    }),
  );
  await page.route("**/api/session/ses_ready/heartbeat", (route) => route.fulfill({ json: { ok: true } }));
  await page.route("**/api/drills/sessions", (route) =>
    route.continue({ postData: JSON.stringify({ ...route.request().postDataJSON(), sessionId: null }) }),
  );
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/api\/drills\/sessions\/[^/]+\/trials$/.test(r.url())) posts.push(r.url());
  });
  await page.goto("/");
  await page.getByTestId("start-session").click({ timeout: 60_000 });
  const start = page.getByTestId("drill-start");
  const pad = page.getByRole("button", { name: "Tap", exact: true });
  await expect(start).toBeFocused({ timeout: 60_000 });
  await expect(pad).toBeDisabled();
  await page.keyboard.press("Enter");
  await expect(pad).toBeEnabled({ timeout: 30_000 });
  await page.keyboard.press("Space");
  await page.keyboard.press("Alt+KeyP");
  await expect(page.getByTestId("paused")).toBeVisible();
  await page.getByTestId("resume").click();
  await expect(start).toBeFocused();
  await expect(pad).toBeDisabled();
  await expect(page.getByTestId("tap-timeline")).toHaveAccessibleName(/0 taps so far/);
  expect(posts).toEqual([]);
  await start.click();
  await expect(pad).toBeEnabled();
});

test("Start the set arms this tapping task only, then each new task waits for its own start", async ({
  page,
}) => {
  const headers = { "X-Oak": "1", Origin: stack.baseURL };
  const seeded = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers,
    data: { point: "fresh" },
  });
  expect(seeded.ok()).toBe(true);
  const requests: string[] = [];
  await page.exposeFunction("onMicRequest", () => requests.push("mic"));
  await page.addInitScript(() => {
    const devices = navigator.mediaDevices;
    const open = devices.getUserMedia.bind(devices);
    devices.getUserMedia = (...args) => {
      (window as Window & { onMicRequest?: () => void }).onMicRequest?.();
      return open(...args);
    };
  });
  // Chromium grants microphone permission in this stack. The learner also has Quiet mode off.
  await page.route("**/api/voice", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), quiet: false } });
  });
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/api\/drills\/sessions\/[^/]+\/trials$/.test(r.url())) posts.push(r.url());
  });
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        budgetSec: 300,
        plannedSec: 90,
        label: "Today's review",
        moreAvailable: false,
        items: ["fam.rhy.echo", "fam.rhy.pulse", "fam.pit.match"].map((familyId, i) => ({
          id: `${new Date().toISOString().slice(0, 10)}:w:${i}`,
          kind: i === 0 ? "blocked-intro" : "family-set",
          familyId,
          members: [],
          cardIds: [familyId],
          level: 1,
          trials: 4,
          estSec: 30,
          mic: i === 2,
          rated: true,
        })),
      },
    }),
  );
  await page.goto("/practice/review");
  await page.getByRole("button", { name: /Start the set/ }).click({ timeout: 30_000 });
  const pad = page.getByRole("button", { name: "Tap", exact: true });
  const start = page.getByTestId("drill-start");
  await expect(pad).toBeEnabled({ timeout: 30_000 });
  const skip = page.getByRole("button", { name: "Skip this one" });
  await skip.click();
  await expect(page.getByTestId("warmup-position")).toContainText("2 of 3");
  await expect(start).toBeFocused({ timeout: 30_000 });
  await expect(pad).toBeDisabled();
  await skip.click();
  await expect(page.getByTestId("warmup-position")).toContainText("3 of 3");
  await expect(page.getByTestId("stage-text")).toContainText("Sing with the note", { timeout: 30_000 });
  await expect(start).toBeFocused();
  expect(posts).toEqual([]);
  expect(requests).toEqual([]);
  await page.keyboard.press("Enter");
  await expect.poll(() => requests.length, { timeout: 15_000 }).toBe(1);
});

test("free practice starts tapping once, a reload asks before restarting", async ({ page }) => {
  await page.addInitScript(() => {
    (window as Window & { __oakDrillOpenAll?: boolean }).__oakDrillOpenAll = true;
  });
  await page.goto("/practice/fam.rhy.pulse");
  await page.getByTestId("start-set").click({ timeout: 30_000 });
  const pad = page.getByRole("button", { name: "Tap", exact: true });
  await expect(pad).toBeEnabled({ timeout: 30_000 });
  await page.reload();
  await expect(page.getByTestId("drill-start")).toBeFocused({ timeout: 30_000 });
  await expect(pad).toBeDisabled();
  await page.keyboard.press("Enter");
  await expect(pad).toBeEnabled({ timeout: 30_000 });
});

test("the reading intro plays the written rhythm, and every new score waits for Start", async ({
  page,
}, info) => {
  const familyId = "fam.rhy.read" as FamilyId;
  const { warmup } = fixturePlan();
  warmup.items = [warmItem(`${DAY}:w:0`, { kind: "blocked-intro", familyId, cardIds: [familyId] })];
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => route.fulfill({ json: warmup }));
  await page.goto("/practice/review");
  const score = page.getByTestId("listen-score");
  await expect(score.locator("svg")).toBeVisible({ timeout: 30_000 });
  // Measure real output after the limiter, separately for the count-in and the played notes.
  for (const phase of ["Count-in", "Follow the notes"]) {
    await expect
      .poll(
        () =>
          score.evaluate((el, phase) => {
            if (!el.textContent?.includes(phase)) return 0;
            const { __oakStrudel } = globalThis as {
              __oakStrudel?: { master: { level(): { rms: number } } };
            };
            return __oakStrudel?.master.level().rms ?? 0;
          }, phase),
        { timeout: 20_000, intervals: [40] },
      )
      .toBeGreaterThan(0.001);
  }
  await page.screenshot({ path: info.outputPath("reading-intro.png") });
  await page.getByRole("button", { name: /Start the set/ }).click();
  const start = page.getByTestId("drill-start");
  const pad = page.getByRole("button", { name: "Tap", exact: true });
  for (const i of [1, 2]) {
    await expect(page.getByTestId("trial-counter")).toContainText(`Trial ${i} of`, { timeout: 30_000 });
    const notes = page.getByTestId("trial-staff").locator("g.abcjs-note");
    await expect(notes.first()).toBeInViewport();
    await expect(notes.last()).toBeInViewport();
    await expect(page.getByTestId("stage-text")).toContainText("Take your time reading");
    await expect(start).toBeFocused();
    await expect(pad).toBeDisabled();
    if (i === 1) {
      await page.screenshot({ path: info.outputPath("reading-ready.png"), animations: "disabled" });
      await page.keyboard.press("Enter");
      await expect(page.getByTestId("stage-text")).toHaveText(/Count-in/, { timeout: 15_000 });
      await expect(page.getByTestId("trial-feedback")).toBeVisible({ timeout: 20_000 });
      await page.keyboard.press("Enter");
    }
  }
});
