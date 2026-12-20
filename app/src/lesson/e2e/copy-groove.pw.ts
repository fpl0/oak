import { expect, stepIs, test } from "./support.ts";

test("the first drum transcription has a playable recording beside the empty editor", async ({ page }) => {
  await page.goto("/learn/U01.L09?preview=true&step=S3");
  await stepIs(page, "S3");
  const player = page.getByTestId("transcription-source");
  const play = player.getByRole("button", { name: "Play the recording" });
  await expect(play).toBeVisible({ timeout: 5000 });
  await expect(page.getByTestId("check")).toBeDisabled();
  await expect(page.locator(".cm-content")).toHaveText("");
  await expect(page.getByTestId("target-roll")).toHaveCount(0);
  await play.click();
  const stop = player.getByRole("button", { name: "Stop the recording" });
  await expect(stop).toBeVisible();
  await player.getByRole("button", { name: "50%" }).click();
  await player.getByRole("radio", { name: "Bar 2" }).click();
  await expect(player.getByTestId("loop-bar-2")).toHaveAttribute("aria-checked", "true");
  await expect(player.getByTestId("rate-0.5")).toHaveAttribute("aria-pressed", "true");
  await stop.click();
  await expect(play).toBeVisible();
  await expect(page.locator(".cm-content")).toHaveText("");
  await expect(page.getByTestId("target-roll")).toHaveCount(0);
});
