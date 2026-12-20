import { expect, setCode, stepIs, test } from "./support.ts";
import { noOverflow, onScreen } from "./w3support.ts";

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
});

for (const step of ["S3", "S5"]) {
  test(`all sixteen counts and hit targets fit the desktop lesson in ${step}`, async ({ page }, info) => {
    await page.setViewportSize({ width: 1376, height: 900 });
    await page.goto(`/learn/U01.L06?preview=true&step=${step}`);
    await stepIs(page, step);
    const bench = page.getByTestId("workbench");
    const grid = bench.locator(".oak-drum-grid");
    const counts = grid.locator(".oak-count");
    await expect(counts).toHaveText("1 e & a 2 e & a 3 e & a 4 e & a".split(" "));
    // The session frame is narrower than a standalone preview. Check its exact
    // 900px workbench as well as a few common window sizes.
    const inset = await bench.evaluate((el) => window.innerWidth - el.clientWidth);
    for (const [width, height] of [
      [900 + inset, 900],
      [1376, 900],
      [1440, 900],
      [1280, 900],
      [1216, 900],
      [1280, 800],
      [1024, 740],
    ] as const) {
      await page.setViewportSize({ width, height });
      if (width === 900 + inset) await expect(bench).toHaveClass(/oak-layout--stacked/);
      if (height <= 800) await expect(bench).toHaveClass(/oak-layout--tabs/);
      await expect
        .poll(() => grid.locator("..").evaluate((box) => box.scrollWidth - box.clientWidth), {
          timeout: 3_000,
          message: `all counts in ${width} × ${height}`,
        })
        .toBe(0);
      const usable = await grid.locator("button").evaluateAll((buttons) =>
        buttons.every((button) => {
          const box = button.getBoundingClientRect();
          return box.width >= 24 && box.height >= 24;
        }),
      );
      expect(usable).toBe(true);
      await expect(counts.last()).toBeInViewport();
      if (height <= 800 || width < 1280) {
        await expect
          .poll(() =>
            bench.evaluate((el) => {
              const views = el.querySelector(".oak-wb-views");
              return el.clientWidth - (views?.clientWidth ?? 0);
            }),
          )
          .toBe(0);
      } else if (step === "S3") {
        await expect(bench.getByTestId("staff-view")).toBeInViewport({ ratio: 1 });
      }
      await noOverflow(page);
      await onScreen(page, "check");
      if (width === 900 + inset || width === 1280) {
        await bench.screenshot({ path: info.outputPath(`${step}-${width}x${height}.png`) });
      }
    }
  });
}

test("the editor keeps its width during a sixteenth-note edit", async ({ page }) => {
  await page.setViewportSize({ width: 1376, height: 900 });
  await page.goto("/learn/U01.L06?preview=true&step=S5");
  await stepIs(page, "S5");
  const editor = page.getByTestId("editor-root");
  const grid = page.getByTestId("beat-grid");
  await expect(grid.locator(".oak-count")).toHaveCount(16);
  await expect(grid).toBeVisible();
  const source = (await editor.locator(".cm-line").allTextContents()).join("\n");
  const width = await editor.evaluate((el) => el.clientWidth);
  const edit = (value: string) => setCode(page, source.replace(/~(?="\)\s*$)/, value));
  await edit("[");
  await expect(grid).toBeHidden();
  await expect(page.getByTestId("workbench").locator("[inert] .oak-drum-grid")).toHaveCount(1);
  expect(await editor.evaluate((el) => el.clientWidth)).toBe(width);
  await edit("[~ ~]");
  await expect(editor).toContainText("[~ ~]");
  await expect(grid).toBeVisible();
  await expect(grid.locator(".oak-count")).toHaveCount(16);
  expect(await editor.evaluate((el) => el.clientWidth)).toBe(width);
});

test("the narrow drum grid scrolls locally and keyboard focus reaches the last hit", async ({ page }) => {
  await page.setViewportSize({ width: 824, height: 800 });
  await page.goto("/learn/U01.L06?preview=true&step=S3");
  await stepIs(page, "S3");
  const grid = page.getByTestId("beat-grid").locator(".oak-drum-grid");
  const buttons = grid.getByRole("button", { name: /^Hi-hat/ });
  await expect(buttons).toHaveCount(16);
  const area = grid.locator("..");
  expect(await area.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await buttons.nth(14).focus();
  await page.keyboard.press("Tab");
  await expect(buttons.last()).toBeFocused();
  await expect(buttons.last()).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Space");
  await expect(buttons.last()).toHaveAttribute("aria-pressed", "true");
  await expect(buttons.last()).toBeFocused();
  expect(await area.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  await noOverflow(page);
});
