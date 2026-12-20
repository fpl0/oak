import type { OakStrudel } from "@oak/strudel";
import { rms } from "../../studio/e2e/helpers.ts";
import { expect, next, stepIs, test } from "./support.ts";
import { noOverflow, onScreen, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));
test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
  await page.setViewportSize({ width: 1280, height: 800 });
});

test("the first percussion staff, the roll and the audible example show the same bar", async ({
  page,
}, info) => {
  await seed(page, "after U01.L04");
  await page.goto("/learn/U01.L05?step=S2");
  await stepIs(page, "S2");
  await expect(page.getByTestId("feature-moment")).toContainText("Staff panel");
  await expect(page.getByTestId("feature-replay")).toHaveCount(0);
  const bench = page.getByTestId("workbench");
  await expect(bench).toHaveAttribute("data-analysis", "ready", { timeout: 10_000 });
  await expect(bench.locator(".cm-content")).toHaveAttribute("aria-readonly", "true");
  const roll = bench.getByTestId("roll-canvas");
  const staff = bench.getByTestId("staff-view");
  await expect(roll).toHaveAttribute("data-notes", "3");
  await expect(staff.getByTestId("staff-clef")).toContainText("Percussion");
  await expect(staff.locator("[data-oak-events]")).toHaveCount(3);
  for (const beat of [1, 3, 4]) {
    await expect(staff.locator(`[data-oak-events][aria-label*="beat ${beat}"]`)).toHaveCount(1);
  }
  await expect(roll).toBeInViewport();
  await expect(staff).toBeInViewport();
  await onScreen(page, "continue");
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath("bar-on-paper.png") });
  const play = bench.getByTestId("play-toggle");
  await play.click();
  await expect(play).toHaveAccessibleName("Stop");
  expect(await rms(page, 1000)).toBeGreaterThan(0.001);
  const events = await page.evaluate(() => {
    const { transport } = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
    return transport.haps(0, 1).map((e) => [e.value.s, e.begin, e.end]);
  });
  expect(events).toEqual([
    ["cr", 0, 0.5],
    ["bd", 0.5, 0.75],
    ["sd", 0.75, 1],
  ]);
  await play.click();
  await next(page);
  await stepIs(page, "S3");
});

test("the kick's line changes width when a hold becomes a rest and returns with an underscore", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1376, height: 900 });
  await page.goto("/learn/U01.L05?preview=true&step=S3");
  await stepIs(page, "S3");
  const roll = page.getByTestId("roll-canvas");
  const staff = page.getByTestId("staff-view");
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  await expect(roll).toHaveAttribute("data-notes", "3");
  await expect(staff.locator("[data-oak-events]")).toHaveCount(3);
  const table = page.getByRole("button", { name: "Notes table" });
  const play = page.getByTestId("play-toggle");
  const row = page.getByTestId("notes-table").locator("tbody tr").first();
  // Sample the lower drum lane, away from the diamond and beat grid. Compare with
  // its background just above the duration line, independently of the theme.
  const hasLine = (beat: number) =>
    roll.evaluate((el: HTMLCanvasElement, n) => {
      const ctx = el.getContext("2d");
      if (!ctx) throw new Error("Missing roll canvas");
      const scale = el.width / el.clientWidth;
      const x = (44 + (el.clientWidth - 44) * ((n - 0.6) / 4)) * scale;
      const color = (y: number) => ctx.getImageData(x, y * scale, 1, 1).data;
      const center = color(39);
      const edge = color(34);
      return center.some((v, i) => Math.abs(v - (edge[i] ?? 0)) > 20);
    }, beat);
  for (const [part, length, name] of [
    ["bd@2", "1/2", "hold"],
    ["bd ~", "1/4", "rest"],
    ["bd _", "1/2", "tie"],
  ] as const) {
    if (name !== "hold") {
      await editor.click();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.insertText(`setcpm(88/4)\n\ndrums: s("${part} sd sd")`);
    }
    await table.click();
    await expect(row.locator("td").last()).toHaveText(length);
    await table.click();
    await expect.poll(() => hasLine(1)).toBe(true);
    await expect.poll(() => hasLine(2)).toBe(name !== "rest");
    await expect.poll(() => hasLine(3)).toBe(false);
    await expect(staff.locator("[data-oak-events]")).toHaveCount(3);
    await expect(staff).toBeInViewport();
    await play.click();
    await expect(play).toHaveAccessibleName("Stop");
    const kick = await page.evaluate(() => {
      const { transport } = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
      return transport.haps(0, 1).find((event) => event.value.s === "bd");
    });
    expect(kick?.end).toBe(name === "rest" ? 0.25 : 0.5);
    await page.screenshot({ path: info.outputPath(`drum-${name}.png`) });
    await play.click();
    await expect(play).toHaveAccessibleName("Play");
  }
});

test("See and Concept examples have a single player with their authored music views", async ({ page }) => {
  for (const [lesson, step, views] of [
    ["U02.L02", "S3", ["roll-canvas", "keyboard"]],
    ["U02.L04", "S2", ["staff-view", "keyboard"]],
    ["U03.L08", "S3", ["roll-canvas", "staff-view"]],
    ["U06.L05", "S5", ["staff-view"]],
  ] as const) {
    await page.goto(`/learn/${lesson}?preview=true&step=${step}`);
    await stepIs(page, step);
    for (const view of views) {
      await expect(page.getByTestId(view)).toHaveCount(1);
      await expect(page.getByTestId(view)).toBeVisible();
      if (view === "staff-view") await expect(page.getByTestId(view)).toHaveAttribute("data-status", "ready");
    }
    if (lesson === "U03.L08")
      await expect(page.getByTestId("staff-view")).toHaveAttribute("data-annotations", /solfege/);
    await expect(page.getByTestId("play-toggle")).toHaveCount(1);
    await expect(page.locator("[data-example]")).toHaveCount(0);
    await noOverflow(page);
  }
});

test("the separate teaching examples appear without playing or duplicating a reading task", async ({
  page,
}, info) => {
  const open = async (lesson: string, step: string) => {
    await page.goto(`/learn/${lesson}?preview=true&step=${step}`);
    await stepIs(page, step);
  };
  await open("U01.L05", "S4");
  const comparison = page.getByRole("figure", { name: "Example whole-bar" });
  await expect(comparison.locator("[data-oak-events]")).toHaveCount(1, { timeout: 10_000 });
  await expect(comparison.getByTestId("staff-clef")).toContainText("Percussion");
  await comparison.screenshot({ path: info.outputPath("whole-bar.png") });
  await expect(page.getByRole("figure", { name: "The music to read" })).toBeVisible();
  await expect(page.locator("[data-example]")).toHaveCount(1);
  const hear = page.locator('[data-example="whole-bar"]');
  await hear.click();
  await expect(hear).toHaveAttribute("aria-pressed", "true");
  expect(await rms(page, 1000)).toBeGreaterThan(0.001);
  await expect(hear).toHaveAttribute("aria-pressed", "false");
  await open("U13.L03", "S5");
  await expect(page.getByTestId("staff-view")).toHaveCount(1);
  await expect(page.locator("[data-example]")).toHaveCount(0);
  await open("U13.L03", "S7");
  await expect(page.getByTestId("example-code")).toBeVisible();
  await expect(page.locator("[data-example]")).toHaveCount(0);
  await open("U14.L03", "S6");
  await expect(page.locator('[data-example="the-minor-climb"]')).toBeVisible();
  await expect(page.getByRole("figure", { name: "Example the-minor-climb" })).toBeVisible();
  await noOverflow(page);
});
