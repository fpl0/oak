import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";
import { fakeMicArgs, MIC_FILES } from "./fixtures.ts";

test.use({ launchOptions: { args: fakeMicArgs(MIC_FILES.a4) } });

for (const sight of [true, false]) {
  test(
    sight
      ? "sight singing gets one staff, home and no model before the take"
      : "echo singing still plays the call",
    async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`/src/answers/e2e/reading.html${sight ? "" : "?echo"}`);
      const sing = page.getByRole("button", { name: "Sing", exact: true });
      await expect(sing).toBeVisible({ timeout: 15_000 });
      if (sight) {
        await expect(page.getByTestId("trial-staff").locator("svg").first()).toBeVisible();
        await expect.soft(page.locator("figure")).toHaveCount(1, { timeout: 1000 });
        await expect(page.getByRole("button", { name: "Hear it" })).toHaveCount(0);
      }
      type WindowState = { __oakStrudel: OakStrudel; heard: number[] };
      await page.evaluate(() => {
        const state = globalThis as unknown as WindowState;
        const oak = state.__oakStrudel;
        const play = oak.playEvents.bind(oak);
        state.heard = [];
        oak.playEvents = (plan, opts) => {
          state.heard.push(
            ...plan.events.flatMap((e) => (typeof e.value.note === "number" ? [e.value.note] : [])),
          );
          return play(plan, opts);
        };
      });
      await sing.press("Enter");
      await expect(page.getByTestId("sing-phase")).toContainText(sight ? "Count-in" : "Sing now", {
        timeout: 16_000,
      });
      const notes = await page.evaluate(() => (globalThis as unknown as WindowState).heard);
      if (sight) {
        expect.soft(notes).not.toContain(71);
        expect.soft(notes).not.toContain(65);
        expect([...new Set(notes.map((note) => note % 12))]).toEqual([0, 4, 7]);
      } else {
        expect(notes).toEqual([71, 65]);
      }
      expect(errors).toEqual([]);
    },
  );
}

test("each part gets its own generated question, including a silent one and a marked bar", async ({
  page,
}) => {
  await page.goto("/src/answers/e2e/reading.html?questions");
  const inside = page.locator("#questions");
  await expect(inside.getByTestId("play-stimulus")).toHaveCount(1, { timeout: 15_000 });
  await expect(inside.getByTestId("trial-prompt")).toHaveText([
    "Spell a D minor triad.",
    "Which sound is in bar 2?",
  ]);
  await expect(inside.getByRole("group", { name: "Your answer: Spell a D minor triad." })).toBeVisible();
  await expect(page.locator("#progression").getByTestId("trial-prompt")).toHaveText(
    "Write the numerals in G major.",
  );
  await expect(page.locator("#checkpoint").getByTestId("trial-prompt")).toHaveCount(0);
  const counter = inside.getByTestId("count-in-label");
  await inside.getByTestId("play-stimulus").press("Space");
  await expect(counter).toHaveText("Bar 1");
  await expect(counter).toHaveText("Bar 2");
});
