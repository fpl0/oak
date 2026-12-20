import { expect, stepIs, test } from "./support.ts";
import { noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("the opening listening task has the score in sight at both workbench heights", async ({ page }) => {
  await seed(page, "after U02.L07");
  await page.setViewportSize({ width: 1376, height: 900 });
  await page.goto("/learn/U02.L08");
  await stepIs(page, "S1");
  const bench = page.getByTestId("workbench");
  const sheet = bench.getByRole("group", { name: "Sheet Music" });
  await expect(sheet).toBeInViewport({ ratio: 0.95 });
  await expect(bench.getByTestId("roll-canvas")).toBeAttached();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(bench.getByRole("tab", { name: "Both" })).toHaveAttribute("aria-selected", "true");
  await expect(sheet).toBeInViewport({ ratio: 0.8 });
  await noOverflow(page);
});

test("the paper-to-code tasks offer positions without giving away pitches or playing the page", async ({
  page,
}) => {
  await seed(page, "after U02.L08");
  for (const step of ["S3", "S4"]) {
    await page.goto(`/learn/U02.L08?step=${step}`);
    await stepIs(page, step);
    const example = page.getByRole("figure", { name: /^Example / });
    const notes = example.locator("[data-oak-events]");
    await expect(notes.first()).toBeVisible();
    await expect(notes.first()).toHaveAttribute("aria-label", /line|space|ledger/i);
    await expect(example.getByRole("button", { name: /^[A-G][#♯b♭]?\d,/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Hear it", exact: true })).toHaveCount(0);
    await expect(page.getByTestId("play-toggle")).toBeVisible();
  }
});
