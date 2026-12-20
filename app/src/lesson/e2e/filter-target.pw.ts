import { expect, stepIs, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("filter matches offer two named sounds, while the free resonance experiment offers just Play", async ({
  page,
}) => {
  await seed(page, "after U03.L02");
  for (const id of ["S4", "S5", "S6", "S7"]) {
    await page.goto(`/learn/A1.L02?preview=true&step=${id}`);
    await stepIs(page, id);
    const step = page.getByTestId("lesson-step");
    if (id === "S7") {
      await expect(step.getByRole("radio", { name: /Brighter/i })).toBeVisible();
      await expect(step.getByRole("radio", { name: /Darker/i })).toBeVisible();
      await expect(step.locator("[data-compare]")).toHaveCount(0);
      continue;
    }
    const play = step.getByTestId("play-toggle");
    await expect(play).toHaveAccessibleName("Play");
    if (id === "S5") {
      await expect(step.getByTestId("ab-controls")).toHaveCount(0);
      continue;
    }
    const a = step.getByRole("button", { name: "A · Your sound", exact: true });
    const b = step.getByRole("button", { name: "B · The sound to match", exact: true });
    await expect(a).toBeVisible();
    await expect(b).toBeVisible();
    await a.press("Enter");
    await expect(step.getByRole("button", { name: "Stop A · Your sound" })).toBeVisible();
    await expect(step.getByRole("button", { name: "Stop", exact: true })).toHaveCount(1);
    await play.press("Enter");
    await expect(play).toHaveAccessibleName("Play");
    await expect(step.getByTestId("ab-now")).toHaveCount(0);
  }
});
