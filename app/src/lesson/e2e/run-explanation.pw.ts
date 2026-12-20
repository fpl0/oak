import { completeLessons, expect, stepIs, test } from "./support.ts";
import { api, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("playing a plain run opens its explanation, playing an investigation still waits for an answer", async ({
  page,
}) => {
  await seed(page, "A1.L05 next");
  completeLessons(["A1.L05"]);
  // The longer session includes this lesson's optional run.
  expect((await api(page, "PUT", "/profile", { targetMinutes: 25 })).status).toBe(200);
  for (const id of ["S3", "S9"]) {
    await page.goto(`/learn/A1.L06?step=${id}`);
    await stepIs(page, id);
    const step = page.getByTestId("lesson-step");
    const explanation = step.getByTestId("on-pass");
    const play = step.getByTestId("play-toggle").first();
    await expect(explanation).not.toBeVisible();
    await play.click();
    await expect(play).toHaveAttribute("aria-pressed", "true");
    if (id === "S3") {
      await expect(explanation).not.toBeVisible();
    } else {
      await expect(explanation).toBeVisible();
      await expect(explanation).not.toBeEmpty();
      await play.click();
      await expect(play).toHaveAttribute("aria-pressed", "false");
      await expect(explanation).toBeVisible();
    }
  }
});
