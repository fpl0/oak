import { expect, stepIs, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));
test("a note name prompt explains the format without offering the target pitch", async ({ page }) => {
  await seed(page, "after U03.L04");
  await page.goto("/learn/U03.L05?step=S5");
  await stepIs(page, "S5");
  const box = page.getByRole("textbox").first();
  const answer = page.getByTestId("lesson-step");
  await expect(answer).not.toContainText(/F[#♯]/, { timeout: 1200 });
  await expect(box).toHaveAttribute("placeholder", "Note name");
  await box.fill("H");
  await expect(answer).toContainText("Oak reads");
  await expect(answer).not.toContainText(/F[#♯]/);
  await box.fill("F#");
  await expect(answer).toContainText("F♯");
  await page.getByTestId("check").click();
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "pass");
});
