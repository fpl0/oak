import { expect, type Page } from "@playwright/test";

/** Degree pads take focus during the cadence. The first target note opens the answer. */
export async function waitForDegreeTarget(page: Page): Promise<void> {
  await expect(page.getByTestId("stage-text")).toHaveText(/Answer now|Your turn/, { timeout: 30_000 });
}
