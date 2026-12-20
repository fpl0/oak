import type { DrillSession, FamilyId, FamilyState } from "@oak/api";
import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";
import { waitForDegreeTarget } from "../../../../e2e/support/degree.ts";
import { DAY, warmItem } from "../../session/fixtures.ts";
import { stack } from "./playwright.config.ts";

type Probe = { __oakStrudel: OakStrudel; heard: number[][]; peaks: number[][]; mic: number };

test("a completed degree warm-up offers short repeatable comparisons without recording or answering", async ({
  page,
}) => {
  const id = "fam.deg.fet-major" as FamilyId;
  await page.routeWebSocket(/.*/, () => {});
  const headers = { "X-Oak": "1", Origin: stack.baseURL };
  expect(
    (
      await page.request.post(`${stack.apiURL}/api/dev/seed`, {
        headers,
        data: { point: "after U03.L07", mic: true, practice: false },
      })
    ).ok(),
  ).toBe(true);
  expect(
    (
      await page.request.put(`${stack.apiURL}/api/voice/quiet`, {
        headers,
        data: { quiet: true, scope: "today" },
      })
    ).ok(),
  ).toBe(true);
  await page.addInitScript(() => {
    const state = globalThis as unknown as Probe;
    state.mic = 0;
    navigator.mediaDevices.getUserMedia = async () => {
      state.mic++;
      throw Error("Unexpected microphone request");
    };
  });
  const item = warmItem(`${DAY}:w:0`, { kind: "anchor", familyId: id, rated: false, trials: 4 });
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) =>
    route.fulfill({
      json: { items: [item], label: "Review", budgetSec: 200, plannedSec: 90, moreAvailable: false },
    }),
  );
  // A fixed synthetic set with two matching confusions, isolated from other test sessions.
  const open = ["deg.1", "deg.3", "deg.5"];
  await page.route("**/api/drills/families", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    data.families = data.families.map((f: FamilyState) =>
      f.familyId !== id
        ? f
        : { ...f, level: 1, categoryStats: {}, blockedRemaining: 0, openCategories: open },
    );
    await route.fulfill({ response, json: data });
  });
  await page.route("**/api/drills/sessions", async (route) => {
    const response = await route.fetch();
    const data = (await response.json()) as DrillSession;
    await route.fulfill({
      response,
      json: { ...data, levels: { [id]: 1 }, setId: "qa-deg-pair-0", openCategories: { [id]: open } },
    });
  });
  await page.goto("/practice/review");
  const next = page.getByTestId("next-trial");
  await expect(page.getByTestId("trial-counter")).toBeVisible({ timeout: 40000 });
  const guide = page.getByTestId("degree-home-guide");
  await expect.soft(guide).toContainText(/lowest note of the (first|last) chord/, { timeout: 1000 });
  await expect(page.getByTestId("degree-comparison")).toHaveCount(0);
  for (let i = 0; i < 4; i++) {
    await waitForDegreeTarget(page);
    await page.keyboard.press("3");
    await expect(next).toBeFocused();
    if ((await next.textContent())?.includes("Hear it home")) {
      await next.press("Enter");
      const quiet = page.getByTestId("quiet-resolution");
      await quiet.getByRole("button").press("Space", { timeout: 19000 });
      await expect(quiet).toHaveCount(0);
      await expect(next).toBeFocused();
    }
    await next.press("Enter");
  }
  const summary = page.getByTestId("set-summary");
  await expect(summary).toBeVisible();
  const panel = summary.getByTestId("degree-comparison");
  await expect(summary).toContainText("You chose 3 for degree 1 twice.");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Unscored");
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/api\/(drills|srs)\//.test(r.url())) writes.push(r.url());
  });
  await page.evaluate(() => {
    const state = globalThis as unknown as Probe,
      oak = state.__oakStrudel,
      play = oak.playEvents.bind(oak);
    state.heard = [];
    state.peaks = [];
    oak.playEvents = (plan, opts) => {
      const h = play(plan, opts);
      state.heard.push(plan.events.map((e) => Number(e.value.note)));
      const peak = plan.events.map(() => 0);
      state.peaks.push(peak);
      const measured = setInterval(
        () =>
          plan.events.forEach((e, i) => {
            const t = oak.ctx.currentTime - h.startTime - e.at;
            if (t > 0 && t < 0.22) peak[i] = Math.max(peak[i] ?? 0, oak.master.level().peak);
          }),
        10,
      );
      void h.done.then(() => clearInterval(measured));
      return h;
    };
  });
  const controls = panel.getByRole("button");
  await expect(controls).toHaveCount(3);
  for (const i of [0, 1, 2, 2]) {
    const button = controls.nth(i);
    await button.press("Enter");
    await expect(button).toHaveAccessibleName(/^Stop/);
    await expect(button).not.toHaveAccessibleName(/^Stop/, { timeout: 8000 });
  }
  const result = await page.evaluate(() => {
    const s = globalThis as unknown as Probe;
    return { heard: s.heard, peaks: s.peaks, mic: s.mic };
  });
  const [chords, chosen, actual, repeat] = result.heard;
  expect(chords?.at(-1)).toBe(chosen?.[0]);
  expect(chosen?.[0]).toBe(actual?.[0]);
  expect(chosen?.[1]).not.toBe(actual?.[1]);
  expect(repeat).toEqual(actual);
  expect(Math.min(...result.peaks.flat())).toBeGreaterThan(0.005);
  expect(result.mic).toBe(0);
  expect(writes).toEqual([]);
  await controls.first().press("Space");
  await expect(controls.first()).toHaveAccessibleName(/^Stop/);
  await controls.first().press("Space");
  await expect(controls.first()).not.toHaveAccessibleName(/^Stop/);
  await page.getByRole("button", { name: /^Finish the review/ }).click();
  await expect(page.getByTestId("review-done")).toBeVisible();
});
