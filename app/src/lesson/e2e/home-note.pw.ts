import { expect, next, stepIs, test } from "./support.ts";
import { reseedFresh, seed, setQuiet } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("the first lesson after Quiet setup goes from a heard note to a chosen piano ending", async ({
  page,
}) => {
  page.setDefaultTimeout(15000);
  await seed(page, "onboarded");
  await setQuiet(page, true);
  await page.goto("/learn/U00.L02");
  const play = page.getByTestId("play-toggle");
  const study = async (id: string) => {
    await stepIs(page, id);
    await expect(page.locator("[data-setup-part]")).toHaveCount(0);
    await play.click();
    await expect(page.getByTestId("continue")).toHaveText(/Continue/, { timeout: 15000 });
    await play.click();
    await next(page);
  };
  const identify = async (id: string, answer: string) => {
    await stepIs(page, id);
    await page.getByTestId("play-stimulus").click();
    await page.getByText(answer, { exact: true }).click();
    await page.getByTestId("check").click();
    await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "pass");
    await next(page);
  };
  await stepIs(page, "S1");
  await page.getByText("Sound and microphone settings").click();
  await expect(page.getByRole("link", { name: "headphones and timing" })).toHaveAttribute(
    "href",
    /settings\/audio/,
  );
  await study("S1");
  await identify("S2", "The second group");
  await stepIs(page, "S3");
  const guide = page.getByRole("button", { name: "Read the code" });
  await guide.click();
  await page.locator('[data-tool="tb.mini.alt"]').click();
  await expect(page.getByTestId("pattern-meaning")).toContainText("take turns");
  await page.locator('[data-tool="tb.n"]').click();
  await expect(page.getByTestId("pattern-meaning")).toContainText("Start counting at 0");
  await guide.click();
  await study("S3");
  await identify("S4", "Higher");
  await stepIs(page, "S5");
  await expect(page.getByTestId("sing-quiet")).toBeVisible();
  await expect(page.getByText(/Then sing or hum/)).toBeHidden();
  await page.getByTestId("hear-it").click();
  const same = page.getByRole("group", { name: "The second note" }).getByRole("button", { name: "Same" });
  await expect(same).toBeEnabled({ timeout: 15000 });
  await same.click();
  await expect(page.getByTestId("quiet-verdict")).toBeVisible();
  const recall = page.getByRole("button", { name: "Hear the first note alone" });
  await recall.click();
  await expect(page.getByTestId("hear-it")).toHaveAttribute("data-playing", "1");
  await expect(recall).toBeVisible();
  await next(page);
  await stepIs(page, "S6");
  await page.getByRole("button", { name: "Select last note" }).click();
  await page.keyboard.insertText("1");
  await expect(page.getByTestId("lesson-step")).toContainText("The tune ends on D.", { timeout: 30000 });
  await expect(page.getByTestId("lesson-step")).not.toContainText("over I");
  await page.getByRole("button", { name: "Select last note" }).click();
  await page.keyboard.insertText("7");
  await expect(page.locator(".cm-content")).toContainText("[7 ~ ~ ~]");
  await play.click();
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-playing", "1");
  await play.click();
  await expect(page.getByTestId("lesson-step")).toContainText("home");
  const ending = page.getByRole("region", { name: "Hear your ending" });
  await expect(ending).toContainText("Your high C leads down to G.");
  await ending.getByRole("button", { name: "Piano alone" }).click();
  await expect(ending.getByRole("button", { name: "Stop piano" })).toBeVisible();
  await ending.getByRole("button", { name: "With the band" }).click();
  await ending.getByRole("button", { name: "Stop band" }).click();
  await expect(page.getByText("Listening goal", { exact: true })).toBeVisible();
});
