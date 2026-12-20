import { expect, test } from "@playwright/test";
import { expectNoOverflow } from "./support.ts";

test("search for a jump, hear it, move it without hearing the answer, then return to a blank melody", async ({
  page,
}, info) => {
  test.setTimeout(90000);
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 820, height: 720 });
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && /api\/(srs|listening|tutor|drills)\//.test(r.url())) requests.push(r.url());
  });
  await page.goto("/practice");
  await page.getByRole("searchbox", { name: "Find a drill or cards" }).fill("jump");
  await page
    .getByTestId("practice-listening")
    .getByRole("button", { name: "Warm up with two notes" })
    .click();
  const panel = page.getByTestId("follow-line");
  const box = panel.locator("details").filter({ hasText: "Warm up with two notes" });
  const btn = (name: string) => box.getByRole("button", { name, exact: true });
  const hear = async (label: string) => {
    await btn(label).click();
    await expect(btn("Stop")).toBeVisible();
    await expect(btn(label)).toBeVisible({ timeout: 15000 });
  };
  await expect(btn("Hear two notes")).toBeVisible();
  const entry = box.getByRole("textbox", { name: "Second pitch" });
  await expect(entry).toHaveCount(0);
  await hear("Hear two notes");
  await expect(entry).toHaveValue("");
  await entry.fill("C");
  await expect(box).toContainText("Add the octave number");
  await expect(btn("Play my pair")).toBeDisabled();
  await box.getByText("Count on the piano").click();
  const piano = box.getByRole("group", { name: "Piano for this jump" });
  const root = piano.getByRole("button", { name: "Play c4", exact: true });
  await expect(root).toHaveAttribute("tabindex", "0");
  await root.focus();
  await page.keyboard.press("ArrowRight");
  await expect(piano.locator('[data-key="61"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(box).toContainText("Up 1 half step");
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (
              globalThis as { __oakStrudel?: { master: { level(): { rms: number } } } }
            ).__oakStrudel?.master.level().rms ?? 0,
        ),
      { intervals: [30, 80, 120] },
    )
    .toBeGreaterThan(0.001);
  await expect(btn("Check note")).toBeDisabled();
  await box.screenshot({ path: info.outputPath("count-keys.png") });
  await expectNoOverflow(page);
  await root.click();
  await expect(entry).toHaveValue("c4");
  await expect(btn("Check note")).toBeDisabled();
  await hear("Play my pair");
  await btn("Check note").click();
  await expect(box).toContainText("Your pair stays level");
  await btn("Try an octave higher").click();
  await expect(entry).toHaveValue("c5");
  await expect(btn("Check note")).toBeEnabled({ timeout: 8000 });
  await btn("Check note").click();
  await expect(box).toContainText("Matched after 2 checks");
  await expect(box).toContainText("You used the keyboard.");
  await btn("Move to a new starting note").click();
  await expect(box).not.toContainText("d5");
  await hear("Hear d4");
  await expect(piano).toBeHidden();
  await entry.fill("d5");
  await hear("Play my pair");
  await btn("Check note").click();
  await expect(box).toContainText("You carried the jump to a new pitch before hearing the answer");
  await expect(box).not.toContainText("You used the keyboard.");
  await hear("Hear it on the new instrument");
  await expect(box).toContainText("before hearing the answer");
  await box.screenshot({ path: info.outputPath("carry-the-jump.png") });
  await expectNoOverflow(page);
  await btn("Back to three notes").click();
  await expect(entry).toBeHidden();
  await expect(panel.locator(".cm-content")).toHaveText("");
  await expect(panel.getByRole("button", { name: "Keep my take" })).toBeDisabled();
  expect(requests).toEqual([]);
});
