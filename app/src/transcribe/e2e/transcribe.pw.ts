// The first transcription is playable before a learner starts or imports a project.
import { expect, test } from "@playwright/test";
import { seed } from "./support.ts";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
});

test("Transcribe offers recordings and a warm-up with a live count, slow drums and an audible guess", async ({
  page,
}) => {
  await seed(page, "after U04.CP");
  await page.goto("/transcribe");
  await expect(page.getByRole("heading", { level: 1, name: "Transcribe" })).toBeVisible();
  await expect(page.getByRole("button", { name: /own audio/i }).first()).toBeVisible();
  const warmup = page.getByTestId("first-bar");
  const button = (name: string) => warmup.getByRole("button", { name, exact: true });
  const waitForStep = (name: string) =>
    expect.poll(() => button(name).getAttribute("aria-current"), { intervals: [50] }).toBe("step");
  const status = warmup.getByRole("status");
  await expect(button("Check")).toBeDisabled();
  await button("Play loop").click();
  await waitForStep("Beat 2");
  await button("Slow drums").click();
  await waitForStep("And of 2");
  await button("Beat 3").click();
  await button("Check").click();
  await expect(status).toContainText("early");
  await expect(warmup).toContainText('s("bd ~ ~ ~ bd ~ ~ ~")');
  await button("Hear mine").click();
  await waitForStep("Beat 3");
  await button("And of 3").press("Enter");
  await expect(button("Stop")).toHaveCount(0);
  await button("Check").click();
  await expect(status).toContainText("and” of 3");
  await button("Next loop").click();
  await expect(button("Play loop")).toBeFocused();
  await expect(button("Check")).toBeDisabled();
  for (const step of ["Beat 3", "And of 2"]) {
    await button("Play loop").click();
    await expect(button("Stop")).toHaveAttribute("aria-busy", "false");
    await button(step).click();
    await button("Check").click();
    await button(step === "Beat 3" ? "Next loop" : "Play again").click();
  }
  await expect(warmup.getByRole("alert")).toHaveCount(0);
});
