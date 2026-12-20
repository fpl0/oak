import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/settings/about");
  await expect(page.locator("#main")).toBeAttached();
  await page.evaluate(async () => {
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;inset:0;z-index:60";
    document.body.append(host);
    const src = "/src/ui/kit/e2e/dialog-focus.fixture.tsx";
    const m = (await import(/* @vite-ignore */ src)) as typeof import("./dialog-focus.fixture.tsx");
    m.mountFocusExamples(host);
  });
});

for (const mode of ["nested", "stacked"]) {
  test(`${mode} dialogs return focus one layer at a time`, async ({ page }) => {
    const launch = page.getByRole("button", { name: "Launch drawer" });
    await launch.click();
    const child = page.getByRole("button", { name: `Open ${mode}` });
    await child.click();
    await expect(page.getByRole("textbox", { name: "Detail" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(child).toBeFocused();
    await page.getByRole("dialog", { name: "Panel" }).getByRole("button", { name: "Close" }).click();
    await expect(launch).toBeFocused();
  });
}

test("a persistent dialog keeps its native focus return across openings", async ({ page }) => {
  const launch = page.getByRole("button", { name: "Launch persistent" });
  await launch.click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(launch).toBeFocused();
  await launch.press("Enter");
  await expect(page.getByRole("dialog", { name: "Reusable" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(launch).toBeFocused();
});

for (const action of ["Remove launcher", "Change page", "Switch pages"]) {
  test(`${action} does not restore an obsolete opener`, async ({ page }) => {
    const persistent = action === "Switch pages";
    const launch = page.getByRole("button", { name: persistent ? "Launch persistent" : "Launch drawer" });
    await launch.click();
    await launch.evaluate((el) =>
      el.addEventListener("focus", () => {
        document.body.dataset.staleFocus = "true";
      }),
    );
    await page.getByRole("button", { name: action }).click();
    await expect(page.getByRole("dialog", { name: persistent ? "Reusable" : "Panel" })).toHaveCount(0);
    if (action === "Remove launcher") await expect(launch).toHaveCount(0);
    else {
      await expect(launch).not.toBeFocused();
      await expect(launch).not.toHaveAttribute("inert");
    }
    await expect(page.locator("body")).not.toHaveAttribute("data-stale-focus", "true");
  });
}
