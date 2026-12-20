import { expect, type Page, test } from "@playwright/test";

// Scripted fake backend. No lesson or student activity is needed for these failures.
test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
});

async function open(page: Page) {
  await page.goto("/settings/about");
  const panel = page.getByTestId("tutor-chat");
  if (!(await panel.isVisible())) await page.getByTestId("tutor-toggle").click();
  await expect(panel.getByTestId("tutor-status")).toHaveAttribute("data-state", "ready", { timeout: 20_000 });
  return panel;
}

test("unreadable history has a retry and never claims the conversation is empty", async ({ page }) => {
  await page.route("**/api/tutor/timeline**", (route) => route.abort());
  const panel = await open(page);
  await expect(panel).toContainText("Earlier messages could not be loaded");
  await panel.getByTestId("composer").fill("I am still writing");
  await expect(panel.getByTestId("tutor-empty")).toHaveCount(0);
  await expect(panel).not.toContainText("New ones still work");
  await page.unroute("**/api/tutor/timeline**");
  await panel.getByRole("button", { name: "Reload messages" }).click();
  await expect(panel).not.toContainText("Earlier messages could not be loaded");
  await expect(panel.getByTestId("composer")).toHaveValue("I am still writing");
});

test("a local server outage suspends sending, preserves drafts and makes no save guarantees", async ({
  page,
}) => {
  await page.clock.install();
  const panel = await open(page);
  const composer = panel.getByTestId("composer");
  await composer.fill("Where is the beat?");
  await page.route("**/api/health", (route) => route.abort());
  await page.clock.fastForward(31_000);
  await expect(panel.getByTestId("tutor-status")).toHaveAttribute("data-state", "down");
  await expect(composer).toBeDisabled();
  await expect(panel.getByTestId("tutor-off")).not.toContainText("Your work is saved");
  await expect(panel.getByTestId("tutor-off")).not.toContainText("grading all work");
  await expect(composer).not.toHaveAttribute("placeholder", "The tutor is off");
  await page.unroute("**/api/health");
  await panel.getByRole("button", { name: "Check again" }).click();
  await expect(composer).toBeEnabled();
  await expect(composer).toHaveValue("Where is the beat?");
});

test("rephrasing a declined question keeps the next unsent draft", async ({ page }) => {
  const panel = await open(page);
  const composer = panel.getByTestId("composer");
  const original = "What does this mean? #error:refusal";
  await composer.fill(original);
  await composer.press("Enter");
  const rephrase = panel.getByRole("button", { name: "Rephrase" });
  await expect(rephrase).toBeVisible();
  await composer.fill("My next question");
  await rephrase.click();
  await expect(composer).toHaveValue(`My next question\n${original}`);
  await expect(composer).toBeFocused();
  await rephrase.click();
  await expect(composer).toHaveValue(`My next question\n${original}`);
});

test("an interrupted send can be retried after reconnecting", async ({ page }) => {
  const panel = await open(page);
  await page.route("**/api/tutor/chat", (route) => route.abort());
  await panel.getByTestId("composer").fill("Where do I start?");
  await panel.getByTestId("composer").press("Enter");
  const failed = panel.getByTestId("turn-error");
  await expect(failed).toHaveAttribute("data-kind", "network");
  await page.unroute("**/api/tutor/chat");
  await failed.getByRole("button", { name: "Retry" }).click();
  await expect(failed).toHaveCount(0);
  await expect(panel.getByTestId("tutor-message").last()).toHaveAttribute("data-status", "done");
});

test("keyboard thread switching follows the selected radio and preserves both drafts", async ({ page }) => {
  const panel = await open(page);
  await page.evaluate(() => {
    (window as unknown as { __oakTutor: { setSubject(value: unknown): void } }).__oakTutor.setSubject({
      thread: { subjectKind: "sketch", subjectId: "draft-example" },
      title: "My sketch",
      tutorOpen: true,
    });
  });
  const switcher = panel.getByRole("radiogroup", { name: "Thread" });
  const sketch = switcher.getByRole("radio", { name: "My sketch" });
  const general = switcher.getByRole("radio", { name: "General" });
  const composer = panel.getByTestId("composer");
  await expect(sketch).toBeChecked();
  await composer.fill("Sketch question");
  await sketch.press("ArrowRight");
  await expect(general).toBeFocused();
  await expect(general).toBeChecked();
  await expect(composer).toHaveValue("");
  await composer.fill("General question");
  await general.press("ArrowLeft");
  await expect(sketch).toBeChecked();
  await expect(composer).toHaveValue("Sketch question");
});

test("sign-in help from a failed reply leaves Tutor settings visible on a narrow screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 820, height: 800 });
  const panel = await open(page);
  await panel.getByTestId("composer").fill("Where do I start? #error:auth");
  await panel.getByTestId("composer").press("Enter");
  await panel.getByRole("link", { name: "Open Settings › Tutor" }).click();
  await expect(page.getByLabel("Tutor provider")).toBeVisible();
  await expect(panel).not.toBeVisible();
});
