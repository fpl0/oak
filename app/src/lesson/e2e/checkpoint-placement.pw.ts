import { expect, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("a fresh placement needs the sound after the cadence, with saved responses and skips kept separate", async ({
  page,
}) => {
  await seed(page, "U04.CP due");
  const cpId = "U04.CP";
  const familyId = "fam.deg.fet-major";
  let version = 1;
  await page.route("**/api/checkpoints/U04.CP/start", (route) =>
    route.fulfill({
      json: {
        cpId,
        attemptNo: 1,
        startedAt: `2026-03-0${version}T10:00:00.000Z`,
        items: [0, 1].map((idx) => ({
          idx,
          skillId: "E05",
          role: "level-setting",
          debt: true,
          source: { kind: "family", familyId, level: 2, category: "deg.2", seed: 326 + idx + version },
        })),
      },
    }),
  );
  await page.route("**/api/checkpoints/U04.CP/attempts", (route) =>
    route.fulfill({
      json: {
        cpId,
        attemptNo: 1,
        score: 1,
        passed: true,
        softPass: false,
        softPassOffered: false,
        perSkill: [{ skillId: "E05", role: "level-setting", mean: 1, items: 1, ok: true }],
        placements: [{ familyId, from: 1, to: 2, items: 1, retest: true, provisional: ["E05"] }],
        repairQueue: [],
        debts: [],
        opened: [],
        unlocks: [],
      },
    }),
  );
  const enter = async () => {
    await page.goto("/checkpoint/U04");
    await page.getByTestId("start-checkpoint").click({ timeout: 30000 });
  };
  await enter();
  const play = page.getByTestId("play-stimulus");
  const check = page.getByTestId("check");
  await expect(play).toBeVisible({ timeout: 30000 });
  await page.keyboard.press("2");
  await expect(check).toBeDisabled();
  await expect(page.getByTestId("check-reason")).toContainText("Press Play");
  await page.keyboard.press("ControlOrMeta+Shift+Enter");
  await expect(page.getByTestId("next-item")).toBeDisabled();
  await play.click();
  await expect(play).toHaveText("Stop", { timeout: 15000 });
  // Give the opening chords time to sound. The question follows them.
  const until = await page.evaluate(() => {
    const { ctx } = (globalThis as unknown as { __oakStrudel: { ctx: AudioContext } }).__oakStrudel;
    return ctx.currentTime + 0.4;
  });
  await page.waitForFunction(
    (time) =>
      (globalThis as unknown as { __oakStrudel: { ctx: AudioContext } }).__oakStrudel.ctx.currentTime >= time,
    until,
    { timeout: 3000 },
  );
  await expect(check).toBeDisabled();
  await play.click();
  await expect(play).toHaveText("Play");
  await expect(check).toBeDisabled();
  await expect(page.getByTestId("checkpoint-plays")).toContainText("0 plays");
  await play.press("Enter");
  await expect(check).toBeEnabled({ timeout: 15000 });
  await expect(page.getByTestId("checkpoint-plays")).toContainText("1 play");
  await page.keyboard.press("ControlOrMeta+Shift+Enter");
  await expect(page.getByTestId("next-item")).toBeEnabled();
  await enter();
  await expect(page.getByTestId("previous-item")).toBeVisible();
  await page.getByTestId("previous-item").click();
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "saved");
  await page.getByTestId("result-retry").click();
  await expect(check).toBeEnabled();
  await check.click();
  await page.getByTestId("next-item").click();
  await page.keyboard.press("2");
  await expect(check).toBeDisabled();
  await page.getByTestId("skip-item").click();
  await page.getByTestId("hand-in").click();
  const summary = page.getByTestId("practice-placements");
  await expect(summary).toContainText("Scale degrees (major)");
  await expect(summary).toContainText("level 1 to 2");
  await expect(summary).toContainText("retest");
  await expect(summary).toContainText("85%");
  version++;
  await enter();
  await expect(page.getByTestId("previous-item")).toHaveCount(0);
  await expect(play).toBeVisible();
  await page.keyboard.press("2");
  await expect(check).toBeDisabled();
  await play.click();
  await expect(check).toBeEnabled();
  await check.click();
  await expect(page.getByTestId("next-item")).toBeEnabled();
  // A stale attempt can be replaced under the same number. Its first
  // question still needs to sound despite the previous saved answer.
  version++;
  await enter();
  await expect(play).toBeVisible();
  await expect(page.getByTestId("previous-item")).toHaveCount(0);
  await page.keyboard.press("2");
  await expect(check).toBeDisabled();
});
