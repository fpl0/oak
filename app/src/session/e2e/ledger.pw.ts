import { expect, test } from "@playwright/test";
import { expectNoOverflow } from "./support.ts";

test("the ledger distinguishes the first showing from later progress and practice scores", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 995, height: 710 });
  const firstAt = "2026-03-11T12:00:00Z";
  await page.route("**/api/progress", async (route) => {
    const response = await route.fetch();
    const report = await response.json();
    report.canDo = [
      {
        candoId: "cd.hear.home",
        firstAt,
        at: "2026-04-21T12:00:00Z",
        status: "solid",
        evidenceKind: "set",
        evidenceId: "synthetic",
      },
    ];
    await route.fulfill({ response, json: report });
  });
  await page.goto("/progress");
  const row = page.locator('[data-cando="cd.hear.home"]');
  await expect(row).toBeVisible();
  const shown = await page.evaluate(
    (at) => new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" }).format(new Date(at)),
    firstAt,
  );
  await expect(row).toContainText(`first shown ${shown}`);
  await expect(row).toContainText("solid");
  await expect(row).toContainText("a review set");
  await expect(page.getByText(/lower practice score/)).toBeVisible();
  await expectNoOverflow(page);
});
