import { expect, test } from "@playwright/test";
import { blockHmr } from "./support.ts";
import { codaOfLastDay } from "./w6-helpers.ts";

test("Coda reports the checkpoint's starting level change and explains how to confirm the skill", async ({
  page,
  request,
}) => {
  await blockHmr(page);
  await page.route(/\/api\/session\/[^/]+\/summary$/, async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({
      response,
      json: {
        ...data,
        placements: [
          { familyId: "fam.deg.fet-major", from: 1, to: 2, items: 1, retest: true, provisional: ["E05"] },
          { familyId: "fam.int.in-key", from: 4, to: 2, items: 2, retest: false, provisional: [] },
        ],
      },
    });
  });
  await codaOfLastDay(page, request, "after U03.CP");
  const changes = page.getByTestId("practice-placements");
  await expect(changes).toContainText("level 1 to 2 after 1 checkpoint retest question");
  await expect(changes).toContainText("level 4 to 2 after 2 checkpoint questions");
  await expect(changes).toContainText("Provisional");
  await expect(changes).toContainText("85% on first tries");
  await expect(changes).not.toContainText(/E05|fam\./);
  await expect(page.getByTestId("done-for-today")).toBeEnabled();
});
