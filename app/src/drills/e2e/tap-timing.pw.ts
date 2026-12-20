import type { DrillTrialRecord, Trial } from "@oak/api";
import { expect, type Page, test } from "@playwright/test";

// Script Space against the actual 4-bar pulse. Use the same context/performance timestamp pair as
// the tap input, so main-thread scheduling jitter cannot turn the steady gaps into an uneven rhythm.
async function tapPulse(page: Page, rush: boolean) {
  const stage = page.getByTestId("stage-text");
  await expect(stage).toHaveText(/Listening|Your turn/, { timeout: 30000 });
  expect(await stage.textContent()).toContain("Count four beats");
  await expect(page.getByTestId("tap-timeline")).toHaveAccessibleName(/Start tapping in bar 2/);
  await expect(page.getByTestId("stage-text")).toHaveText("Your turn: tap with Space.", { timeout: 30000 });
  const playhead = page.getByTestId("tap-timeline").locator("span").last();
  await expect(playhead).toHaveClass(/w-0\.5/);
  await expect
    .poll(() => playhead.evaluate((el) => Number.parseFloat((el as HTMLElement).style.left)))
    .toBeGreaterThan(0);
  const step = await playhead.evaluate(async (el, rush) => {
    const { __oakDrillTrial: trial, __oakStrudel: oak } = globalThis as {
      __oakDrillTrial?: Trial;
      __oakStrudel?: { ctx: AudioContext };
    };
    if (!trial || !oak) throw Error("No running pulse");
    const targets = trial.params.tapTargets as number[];
    const beat = 1 / (trial.cps * 4);
    await new Promise(requestAnimationFrame);
    const progress = Number.parseFloat((el as HTMLElement).style.left) / 100;
    const origin = oak.ctx.currentTime - progress * 16 * beat;
    const pair = oak.ctx.getOutputTimestamp();
    if (!Number.isFinite(progress) || !pair.performanceTime || !pair.contextTime)
      throw Error("No audio clock");
    for (const [i, target] of targets.entries()) {
      // The first-hour take started 30% of a beat early and gained a further 6% per beat.
      const at = origin + target - (rush ? (0.3 + i * 0.06) * beat : 0);
      const event = new KeyboardEvent("keydown", {
        code: "Space",
        key: " ",
        bubbles: true,
        cancelable: true,
      });
      Object.defineProperty(event, "timeStamp", {
        value: pair.performanceTime + (at - pair.contextTime) * 1000,
      });
      window.dispatchEvent(event);
    }
    return beat * 1000;
  }, rush);
  await expect(page.getByTestId("trial-feedback")).toBeVisible({ timeout: 20000 });
  return step;
}

test("a drifting pulse describes the shorter gaps, then a steady retry leaves the first result intact", async ({
  page,
}, info) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 1366, height: 768 });
  const posts: DrillTrialRecord[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/api\/drills\/sessions\/[^/]+\/trials$/.test(r.url()))
      posts.push(...(r.postDataJSON() as { trials: DrillTrialRecord[] }).trials);
  });
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        budgetSec: 300,
        plannedSec: 60,
        label: "Today's review",
        moreAvailable: false,
        items: [
          {
            id: `${new Date().toISOString().slice(0, 10)}:w:0`,
            kind: "family-set",
            familyId: "fam.rhy.pulse",
            members: [],
            cardIds: ["fam.rhy.pulse"],
            level: 1,
            trials: 4,
            estSec: 60,
            mic: false,
            rated: true,
          },
        ],
      },
    }),
  );
  await page.goto("/practice/review");
  const start = page.getByTestId("drill-start");
  await expect(start).toBeFocused({ timeout: 30_000 });
  await expect(page.getByTestId("stage-text")).toContainText("Use Space or the Tap button");
  const pad = page.getByRole("button", { name: "Tap", exact: true });
  await expect(pad).toBeDisabled();
  // Reload before the first hit. Neither opening the warm-up nor resuming it starts the clock.
  await page.reload();
  await expect(start).toBeFocused({ timeout: 30_000 });
  await expect(pad).toBeDisabled();
  expect(posts).toHaveLength(0);
  await page.keyboard.press("Enter");
  const beat = await tapPulse(page, true);
  const feedback = page.getByTestId("trial-feedback");
  const marks = page.getByTestId("tap-timeline");
  await expect(feedback).toHaveAttribute("data-correct", "false");
  await expect(feedback).toContainText("earlier as you went");
  await expect(marks).toHaveAttribute("aria-label", /Your 12 taps averaged/);
  await expect(
    page.getByText(`Your 12 taps averaged ${Math.round(beat * 0.94)} ms apart.`, { exact: false }),
  ).toBeVisible();
  await expect(marks).not.toHaveAttribute("aria-label", /late|extra/);
  await expect.poll(() => posts.length).toBeGreaterThan(0);
  const first = posts[0];
  expect(first?.correct).toBe(false);
  expect(first?.response.taps).toHaveLength(12);
  await page.screenshot({ path: info.outputPath("pulse-feedback.png") });
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await tapPulse(page, false);
  await expect(feedback).toHaveAttribute("data-practice", "true");
  await expect(feedback).toHaveAttribute("data-correct", "true");
  await expect(marks).toHaveAttribute("aria-label", /12 of 12 hits matched/);
  await expect(marks).not.toHaveAttribute("aria-label", /averaged/);
  await expect.poll(() => posts.at(-1)?.retries).toBe(1);
  expect(posts.at(-1)?.response.taps).toEqual(first?.response.taps);
  expect(posts.at(-1)?.credit).toBe(first?.credit);
});
