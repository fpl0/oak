import { expect, stepIs, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("hearing an unchanged draft again does not use a retry, but a new edit is checked on Play", async ({
  page,
}) => {
  await seed(page, "after U00.L02");
  await page.goto("/learn/U01.L01?step=S6");
  await stepIs(page, "S6");
  const edit = page.getByRole("button", { name: "Edit outlined code" });
  const play = page.getByTestId("play-toggle");
  const feedback = page.getByTestId("step-feedback");
  await edit.click();
  await page.keyboard.type("60");
  await page.getByTestId("check").click();
  await expect(feedback).toHaveAttribute("data-status", "fail");
  await page.getByTestId("result-retry").click();
  await expect(feedback).toHaveCount(0);
  await play.click();
  await expect(play).toHaveAccessibleName("Stop");
  await play.click();
  await expect(play).toHaveAccessibleName("Play");
  await expect(page.getByTestId("check")).toBeEnabled({ timeout: 2500 });
  await expect(feedback).toHaveCount(0);
  await expect(page.getByText(/checks your changes/)).toBeVisible();
  await edit.click();
  await page.keyboard.type("120");
  await play.click();
  await expect(feedback).toHaveAttribute("data-status", "pass");
});
