import type { OakStrudel } from "@oak/strudel";
import { expect, setCode, stepIs, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("the separate wavetable example plays each bar on the scope without changing the learner's editor", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 740 });
  await seed(page, "after U03.L02");
  await page.goto("/learn/A1.L01?step=S7");
  await stepIs(page, "S7");
  const demo = page.getByTestId("make-example");
  const hear = demo.getByRole("button", { name: "Hear the example" });
  await expect(hear).toBeVisible();
  const editor = page.locator(".cm-content").first();
  const before = (await editor.textContent()) ?? "";
  expect(before).not.toContain("wt_");
  await hear.focus();
  await page.keyboard.press("Enter");
  const wave = demo.getByTestId("scope-wave");
  await expect(wave).toBeVisible();
  await expect(wave).toBeInViewport();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(1);
  await expect(demo.getByTestId("scope-panel")).toHaveAttribute("data-heard", "1");
  const frames = await page.evaluate(async () => {
    const oak = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
    const byBar = new Map<number, { name: string; peak: number; display: string }>();
    const started = performance.now();
    const haps = oak.transport.haps(0, 4);
    while (performance.now() - started < 12000) {
      const bar = Math.floor(oak.transport.audibleCycle());
      if (bar >= 4) break;
      if (bar >= 0) {
        const row = byBar.get(bar) ?? {
          name: String(haps.find((h) => h.begin >= bar && h.begin < bar + 1)?.value.s),
          peak: 0,
          display: "",
        };
        row.peak = Math.max(row.peak, oak.master.level().rms);
        row.display =
          document.querySelector('[data-testid="make-example"] [data-testid="scope-source"]')?.textContent ??
          "";
        byBar.set(bar, row);
      }
      await new Promise((resolve) => setTimeout(resolve, 70));
    }
    return [...byBar.values()];
  });
  expect(frames.map((f) => f.name)).toEqual(["wt_organ", "wt_epiano", "wt_chip", "wt_voice"]);
  for (const [i, f] of frames.entries()) {
    expect(f.peak).toBeGreaterThan(0.005);
    expect(f.display).toContain(`Bar ${i + 1} of 4`);
    expect(f.display).toContain(f.name);
  }
  await demo.getByRole("button", { name: "Stop" }).click();
  await expect(hear).toBeVisible();
  await expect(wave).toHaveCount(0);
  await expect(editor).toHaveText(before);
  await hear.click();
  await expect(wave).toBeVisible();
  await page.getByTestId("play-toggle").first().click();
  await expect(hear).toBeVisible();
  await expect(wave).toHaveCount(0);
  await expect(editor).toHaveText(before);
});

test("the source wave has a readable description and changing notes do not inherit a live level from the first", async ({
  page,
}) => {
  await seed(page, "after U03.L02");
  for (const step of ["S3", "S4"]) {
    await page.goto(`/learn/A1.L01?step=${step}`);
    await stepIs(page, step);
    const scope = page.getByTestId("scope-panel");
    await expect(scope).toHaveCount(1);
    await page.getByTestId("play-toggle").first().click();
    await expect(scope).toHaveAttribute("data-heard", "1");
    const wave = scope.getByTestId("scope-wave");
    await expect(wave).toHaveAccessibleName(/Source shapes in bar order/, { timeout: 3000 });
    await expect(wave).toHaveAccessibleName(/round/i);
    await expect(wave).toHaveAccessibleName(/sharp drop/i);
    if (step === "S4") {
      await expect(scope.getByRole("heading", { name: "Harmonics of the first note" })).toBeVisible();
      await page.waitForTimeout(2800);
      await expect(scope.getByTestId("harmonics")).not.toContainText("heard");
    }
  }
});

test("the harmonic probe preserves gaps for waves with odd harmonics", async ({ page }) => {
  await seed(page, "after U03.L02");
  await page.goto("/learn/A1.L01?step=S5");
  await stepIs(page, "S5");
  const play = page.getByTestId("play-toggle").first();
  for (const [wave, amps] of [
    ["triangle", [1, 0, 1 / 9]],
    ["square", [1, 0, 1 / 3]],
  ] as const) {
    for (const length of [2, 3]) {
      await setCode(
        page,
        `setcpm(100/4)\nmel: note("a3").s("${wave}").partials([${Array(length).fill(1).join(",")}])`,
      );
      await play.click();
      const rows = page.getByTestId("harmonics").locator("li");
      await expect(rows).toHaveCount(length);
      expect(await rows.evaluateAll((rr) => rr.map((r) => r.getAttribute("data-amp")))).toEqual(
        amps.slice(0, length).map((a) => a.toFixed(3)),
      );
      await play.click();
    }
  }
});

test("the learner's loop opens and clears its own scope independently of the example", async ({ page }) => {
  await seed(page, "after U03.L02");
  await page.goto("/learn/A1.L01?step=S7");
  await stepIs(page, "S7");
  const play = page.getByTestId("play-toggle").first();
  const code = 'setcpm(96/4)\nmel: note("a3").s("wt_chip")';
  await setCode(page, `${code}.scope()`);
  await play.click();
  const wave = page.getByTestId("scope-wave");
  await expect(wave).toBeVisible({ timeout: 6500 });
  await expect(page.getByTestId("scope-panel")).toHaveAttribute("data-heard", "1");
  await expect(page.getByTestId("make-example").getByTestId("scope-wave")).toHaveCount(0);
  await play.click();
  await setCode(page, code);
  await play.click();
  await expect(wave).toHaveCount(0);
});

test("a separate Make example with a piano roll offers one play control and no stray scope", async ({
  page,
}) => {
  await seed(page, "R3.L02 next");
  await page.goto("/learn/R3.L02?step=S7");
  await stepIs(page, "S7");
  const demo = page.getByTestId("make-example");
  await demo.getByText("Example code and piano roll").click();
  await expect(demo.getByTestId("example-code")).toBeVisible();
  await expect(demo.getByLabel("Example on-the-claves")).toBeVisible();
  await expect(demo.getByRole("button", { name: /Hear/ })).toHaveCount(1);
  await demo.getByRole("button", { name: "Hear the example" }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () => (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel?.master.level().rms ?? 0,
      ),
    )
    .toBeGreaterThan(0.005);
  await expect(demo.getByTestId("scope-panel")).toHaveCount(0);
  await demo.getByRole("button", { name: "Stop" }).click();
});
