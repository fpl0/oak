import { expect, test } from "./support.ts";
import { fakeMicSingingC, noOverflow, reseedFresh, seed, setQuiet } from "./w3support.ts";

test.use({ launchOptions: { args: fakeMicSingingC() } });
test.afterAll(async ({ request }) => {
  await reseedFresh(request);
});
test("the loop sets home and Quiet mode lets the learner find it on the keyboard", async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await seed(page, "after U02.CP");
  await setQuiet(page, false);
  await page.goto("/learn/U14.L03?preview=true&step=S6");
  await expect(page.getByRole("button", { name: "Home chord", exact: true })).toBeVisible();
  await page.goto("/learn/U14.L06?preview=true&step=S4");
  const part = page.locator("[data-part='1']").first();
  const home = part.getByRole("button", { name: "Home", exact: true });
  await expect(part.getByRole("button", { name: "Play the loop", exact: true })).toBeVisible();
  await expect(home).toHaveCount(0);
  // Leaving the sung take during its initial cue must not reopen a microphone.
  await part.getByRole("button", { name: "Sing", exact: true }).click();
  await expect(part.getByTestId("sing-phase")).toContainText("Listen first");
  const other = page.locator("[data-part='2']").first();
  await other.getByRole("button", { name: "Play the loop", exact: true }).click();
  await expect(part.getByTestId("sing-phase")).toContainText("One note");
  await other.getByRole("button", { name: "Stop", exact: true }).click();
  await part.getByRole("button", { name: "Sing", exact: true }).click();
  await part.getByRole("button", { name: "Can't sing now", exact: true }).click();
  await expect(part.getByTestId("find-home")).toBeVisible();
  await expect(home).toHaveCount(0);
  await setQuiet(page, true);
  try {
    await page.reload();
    await expect(page.getByTestId("find-home")).toHaveCount(2);
    await expect(page.getByRole("button", { name: "Check all", exact: true })).toHaveCount(0);
    await expect(page.getByTestId("continue")).toBeEnabled();
    await noOverflow(page);
    const first = page.getByTestId("find-home").first();
    const check = first.getByRole("button", { name: "Check the note", exact: true });
    await expect(check).toBeDisabled();
    await expect(first.getByRole("button", { name: "Hear home" })).toHaveCount(0);
    await expect(first.locator("[data-midi='60']")).toBeDisabled();
    await first.getByRole("button", { name: "Play the loop" }).click();
    await expect(first.locator("[data-midi='60']")).toBeEnabled({ timeout: 30_000 });
    await first.locator("[data-midi='60']").click();
    await check.click();
    await expect(first).toContainText("Try another note");
    await first.getByRole("button", { name: "Hear home" }).click();
    await first.locator("[data-midi='57']").click();
    await check.click();
    await expect(first).toContainText("A3 is home");
    const second = page.getByTestId("find-home").nth(1);
    await expect(second.getByRole("button", { name: "Hear home" })).toHaveCount(0);
    await expect(second.locator("[data-midi='64']")).toBeDisabled();
    await second.getByRole("button", { name: "Play the loop" }).click();
    await expect(second.locator("[data-midi='64']")).toBeEnabled({ timeout: 30_000 });
    await second.locator("[data-midi='64']").click();
    await second.getByRole("button", { name: "Check the note", exact: true }).click();
    await expect(second).toContainText("E4 is home");
    await second.screenshot({ path: info.outputPath("find-home.png") });
    await page.goto("/learn/U03.L09?preview=true&step=S5");
    await expect(page.getByTestId("heard-it")).toBeVisible();
    await expect(page.getByTestId("sing-targets")).toHaveCount(0);
    await expect(page.getByTestId("hear-it")).toHaveCount(0);
    await page.getByTestId("heard-it").click();
    await expect(page.getByTestId("sing-targets")).toBeVisible();
    await expect(page.getByTestId("hear-it")).toBeVisible();
    await page.goto("/learn/U10.L09?preview=true&step=S3");
    await expect(page.getByTestId("sing-quiet-identify")).toBeVisible();
    await expect(page.getByTestId("sing-targets")).toHaveCount(0);
    await expect(page.getByTestId("hear-it")).toHaveCount(0);
  } finally {
    await setQuiet(page, false);
  }
});
