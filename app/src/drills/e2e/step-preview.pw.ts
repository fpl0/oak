import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";
import { stack } from "./playwright.config.ts";

type Capture = {
  __oakStrudel: OakStrudel;
  pairs: number[][];
  peak: () => number;
};

async function setup(page: Page) {
  const writes: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST" && /\/api\/(drills|srs)\//.test(req.url())) writes.push(req.url());
  });
  await page.routeWebSocket(/.*/, () => {});
  await page.addInitScript(() => {
    (window as Window & { __oakDrillOpenAll?: boolean }).__oakDrillOpenAll = true;
  });
  await page.goto("/practice/fam.pit.steps");
  await expect(page.getByTestId("start-set")).toBeVisible({ timeout: 40_000 });
  return writes;
}

test("one Start opens one practice session even without listening first", async ({ page }) => {
  const starts: string[] = [];
  await page.route("**/api/drills/sessions", async (route) => {
    const response = await route.fetch();
    starts.push((await response.json()).id);
    await route.fulfill({ response });
  });
  await setup(page);
  await page.getByTestId("start-set").click();
  await expect(page.getByRole("radio").first()).toBeEnabled({ timeout: 20000 });
  expect(new Set(starts).size).toBe(1);
});

test("a failed practice start can still be retried", async ({ page }) => {
  let requests = 0;
  await page.route("**/api/drills/sessions", async (route) => {
    requests++;
    if (requests === 1) return route.abort("connectionrefused");
    await route.continue();
  });
  await setup(page);
  await page.getByTestId("start-set").click();
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible({ timeout: 20000 });
  expect(requests).toBe(1);
  await retry.click();
  await expect(page.getByRole("radio").first()).toBeEnabled({ timeout: 20000 });
  expect(requests).toBe(2);
});

test("step preview supports downward examples at the open higher level", async ({ page }) => {
  const writes = await setup(page);
  await page.getByRole("spinbutton", { name: "Start at level" }).fill("2");
  await page.getByTestId("listen-first").click();
  const block = page.getByTestId("step-preview");
  const status = block.getByRole("status");
  await expect(status).toHaveText("Half step up", { timeout: 20000 });
  await capture(page);
  await block.getByRole("button", { name: "Try going down" }).click();
  await expect(status).toHaveText("Half step down");
  await expect(status).toHaveText("Whole step down");
  const plans = await page.evaluate(() => (globalThis as unknown as Capture).pairs);
  const start = Number(plans[0]?.[0]);
  expect(plans).toEqual([
    [start, start - 1],
    [start, start - 2],
  ]);
  await page.reload();
  await expect(page.getByTestId("start-set")).toBeVisible({ timeout: 20000 });
  expect(writes).toEqual([]);
});

test("step preview is reachable from The Oak and Enter plays the focused button", async ({ page }) => {
  const headers = { "X-Oak": "1", Origin: stack.baseURL, "Content-Type": "application/json" };
  const seed = (point: string) =>
    page.request.post(`${stack.apiURL}/api/dev/seed`, { headers, data: { point } });
  const seeded = await seed("after U02.L03");
  expect(seeded.ok(), await seeded.text()).toBe(true);
  try {
    await page.goto("/oak?view=tree&leaf=P03");
    const link = page.getByTestId("practise-this");
    await expect(link).toHaveAttribute("href", "/practice/fam.pit.steps", { timeout: 20000 });
    await link.click();
    await expect(page.getByTestId("listen-first")).toBeVisible({ timeout: 20000 });
    await page.getByTestId("listen-first").click();
    const block = page.getByTestId("step-preview");
    await expect(block.getByRole("button", { name: /Play both/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(block.getByRole("status")).toHaveText("Half step up", { timeout: 20000 });
    await block.getByRole("button", { name: "Back to setup" }).click();
    await expect(page.getByTestId("listen-first")).toBeVisible();
  } finally {
    expect((await seed("fresh")).ok()).toBe(true);
  }
});

async function capture(page: Page) {
  await page.evaluate(() => {
    const w = globalThis as unknown as Capture;
    const oak = w.__oakStrudel;
    const play = oak.playEvents.bind(oak);
    w.pairs = [];
    oak.playEvents = (plan, opts) => {
      w.pairs.push(plan.events.map((e) => Number(e.value.note)));
      return play(plan, opts);
    };
    const meter = oak.ctx.createAnalyser();
    oak.master.analyser.connect(meter);
    const samples = new Float32Array(meter.fftSize);
    w.peak = () => {
      meter.getFloatTimeDomainData(samples);
      return samples.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
    };
  });
}

test("step preview isolates the two distances and bridges the gap without recording trials", async ({
  page,
}) => {
  const writes = await setup(page);
  const open = page.getByTestId("listen-first");
  await expect(open).toContainText("Compare steps first");
  await page.keyboard.press("l");
  const block = page.getByTestId("step-preview");
  await expect(block).toContainText("Unscored");
  const status = block.getByRole("status");
  await expect(status).toHaveText("Half step up", { timeout: 20000 });
  await expect(status).toHaveText("Whole step up");
  await expect(block.getByRole("button", { name: "Try going down" })).toHaveCount(0);
  await capture(page);
  await page.keyboard.press("r");
  await expect(status).toHaveText("Half step up");
  const sounds = () =>
    expect
      .poll(() => page.evaluate(() => (globalThis as unknown as Capture).peak()), { timeout: 1100 })
      .toBeGreaterThan(0.002);
  await sounds();
  await expect(status).toHaveText("Whole step up");
  await sounds();
  const pairs = () => page.evaluate(() => (globalThis as unknown as Capture).pairs);
  const [half, whole] = await pairs();
  const start = Number(half?.[0]);
  expect(half).toEqual([start, start + 1]);
  expect(whole).toEqual([start, start + 2]);
  const button = (name: string) => block.getByRole("button", { name, exact: true });
  await button("Half step").focus();
  await page.keyboard.press("Enter");
  await expect(status).toHaveText("Half step up");
  await button("Whole step").click();
  await expect(status).toHaveText("Whole step up");
  await button("Hear the key in between").click();
  await expect(status).toHaveText("Two half steps up");
  await expect(status).toHaveText("Whole step up");
  expect(await pairs()).toEqual([half, whole, half, whole, [start, start + 1, start + 2], whole]);
  await button("New starting note").click();
  await expect(status).toHaveText("Half step up");
  expect((await pairs()).at(-1)?.[0]).not.toBe(start);
  await button("Stop").click();
  await expect(status).toHaveText("Stopped");
  await button("Back to setup").click();
  await expect(open).toBeVisible();
  expect(writes).toEqual([]);
  await open.click();
  await expect(status).toHaveText("Half step up");
  await button("Start the set").click();
  await expect(block).toHaveCount(0);
  await expect(page.getByRole("radio").first()).toBeEnabled({ timeout: 20000 });
  expect(writes.filter((url) => url.endsWith("/drills/sessions"))).toHaveLength(1);
  expect(writes).toHaveLength(1);
});

test("same starting note supports a blind self-check without a grade or a visible cue", async ({ page }) => {
  const writes = await setup(page);
  await page.getByTestId("listen-first").click();
  const block = page.getByTestId("step-preview");
  const button = (name: string) => block.getByRole("button", { name, exact: true });
  await expect(block.getByRole("status")).toHaveText("Half step up", { timeout: 20000 });
  await capture(page);
  await button("Try one by ear").click();
  const reveal = button("Reveal the step");
  await expect(block.getByRole("status")).toHaveText("Which step did you hear?");
  await expect(block.locator('[aria-pressed="true"]')).toHaveCount(0);
  await expect(reveal).toBeDisabled();
  await button("Stop").click();
  await expect(reveal).toBeDisabled();
  await page.keyboard.press("r");
  await expect(reveal).toBeEnabled();
  const pitches = await page.evaluate(() => (window as unknown as Capture).pairs.at(-1));
  expect(pitches?.[0]).toBe(60);
  expect([61, 62]).toContain(pitches?.[1]);
  await reveal.click();
  await expect(block.getByRole("status")).toHaveText(pitches?.[1] === 61 ? "Half step up" : "Whole step up");
  await button("Try another").click();
  await expect(reveal).toBeDisabled();
  await block.getByRole("button", { name: /^Play both/ }).click();
  await expect(reveal).toHaveCount(0);
  await expect(block.getByRole("status")).toHaveText("Half step up");
  expect(writes).toEqual([]);
});
