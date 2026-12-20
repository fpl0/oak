import type { Locator } from "@playwright/test";
import { expect, stepIs, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

async function checkBanks(container: Locator) {
  for (const name of ["…", "RolandTR808", "RolandTR909"]) {
    const label = container.getByText(`.bank("${name}")`, { exact: true });
    await expect(label).toHaveCount(1);
    await expect(label).toBeVisible();
  }
  await expect(container).not.toContainText(/credits/i);
}

test("backbeat checks separate sounding lines and names each drum bank once", async ({ page }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
  await seed(page, "after U01.L02");
  await page.goto("/learn/U01.L03?step=S8");
  await stepIs(page, "S8");
  const list = page.getByTestId("make-checklist");
  const status = page.getByTestId("make-status");
  const save = page.getByTestId("save-sketch");
  const code = page.getByTestId("editor-root").locator(".cm-content");
  const write = async (parts: string) => {
    await code.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(`setcpm(106/4)\n${parts}`);
  };
  await expect(list.locator('[data-required="true"]')).toHaveCount(1);
  await expect(list.locator('[data-rule="backbeat"]')).toContainText("each on its own named line");
  await checkBanks(page.getByTestId("recap-new-code"));
  const attempts: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST" && req.url().endsWith("/U01.L03/steps/S8/attempts"))
      attempts.push(req.postDataJSON().result.status);
  });
  await write('drums: s("bd sd ~ sd").bank("RolandTR909")');
  await expect(list.locator('[data-rule="machine"]')).toHaveAttribute("data-ok", "1");
  await expect(list.locator('[data-rule="backbeat"]')).toHaveAttribute("data-ok", "0");
  await expect(status).toContainText("separate named lines");
  await expect(status).not.toContainText("Brief met.");
  await expect(save).toContainText("anyway");
  await write('thump: s("bd ~ ~ bd")\ncrackle: s("~ ~ sd sd ~ ~ sd ~")');
  await expect(status).toContainText("Brief met.");
  await expect(list.locator('[data-rule="backbeat"]')).toHaveAttribute("data-ok", "1");
  for (const id of ["three-lines", "machine"])
    await expect(list.locator(`[data-rule="${id}"]`)).toHaveAttribute("data-ok", "0");
  await expect(save).not.toContainText("anyway");
  expect(attempts).toEqual([]);
  await save.click();
  const done = page.getByTestId("lesson-complete");
  await expect(done).toBeVisible();
  expect(attempts).toEqual(["pass"]);
  await checkBanks(done.locator("dd").filter({ hasText: "Choose a drum bank" }));
});
