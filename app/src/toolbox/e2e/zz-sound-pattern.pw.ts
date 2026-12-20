import type { CourseProgress, SketchDetail } from "@oak/api";
import { expect, test } from "@playwright/test";
import { rms } from "../../studio/e2e/helpers.ts";
import { stack } from "./playwright.config.ts";

test("four values play by beat, stay hidden during recall and open as a Studio preview", async ({
  page,
  request,
}, info) => {
  const headers = { origin: stack.baseURL, "x-oak": "1" };
  const seed = async (point: string) => {
    const result = await request.post(`${stack.apiURL}/api/dev/seed`, { headers, data: { point } });
    expect(result.ok()).toBe(true);
  };
  const get = async (path: string) => {
    const response = await request.get(`${stack.apiURL}/api/${path}`, { headers });
    expect(response.ok()).toBe(true);
    return response.json();
  };
  const progress = async () => {
    // Unstarted lessons get the time of this read in updatedAt.
    const data: CourseProgress = await get("lessons/progress");
    return { ...data, lessons: data.lessons.map(({ updatedAt: _updated, ...lesson }) => lesson) };
  };
  await page.routeWebSocket(/.*/, () => {});
  const experiment = page.getByTestId("sound-pattern");
  const button = (name: string) => experiment.getByRole("button", { name, exact: true });
  try {
    await seed("after U01.L03");
    const unlocks = await get("unlocks");
    const course = await progress();
    await page.goto("/toolbox/tb.gain");
    await expect(experiment).toBeVisible({ timeout: 60_000 });
    await button("Hear four values").click();
    await expect(button("Stop four values")).toBeVisible({ timeout: 20000 });
    expect(await rms(page, 780)).toBeGreaterThan(0.001);
    const example = page.getByTestId("tool-example");
    await example.getByRole("button", { name: "Try from memory" }).click();
    await expect(experiment).toHaveCount(0);
    await example.getByRole("button", { name: "Back to example" }).click();
    await expect(button("Hear four values")).toBeVisible();
    await page.goto("/toolbox/tb.room");
    await expect(experiment).toContainText('.room("0 0.25 0.5 0.9")');
    await button("Hear four values").click();
    await expect(button("Stop four values")).toBeVisible({ timeout: 20000 });
    expect(await rms(page, 850)).toBeGreaterThan(0.001);
    await button("Stop four values").click();

    await page.goto("/toolbox/tb.lpf");
    await expect(page.getByTestId("tool-locked")).toBeVisible();
    await page.setViewportSize({ width: 960, height: 660 });
    const settings = '.lpf("360 1500 2800 660")';
    await expect(experiment).toContainText(settings);
    await experiment.screenshot({ path: info.outputPath("four-cutoffs.png") });
    await button("Hear one value").click();
    await expect(button("Stop one value")).toBeVisible({ timeout: 20000 });
    expect(await rms(page, 830)).toBeGreaterThan(0.001);
    await button("Hear four values").click();
    await expect(button("Hear one value")).toBeVisible();
    const beat = experiment.locator('[aria-current="step"]');
    await expect(beat).toHaveText("360");
    await expect(beat).toHaveText("1500");
    expect(await rms(page, 820)).toBeGreaterThan(0.001);
    await expect(button("Hear four values")).toBeVisible();
    await expect(beat).toHaveCount(0);
    await button("Edit four values in Studio").click();
    await expect(page).toHaveURL(/\/studio\/sk/);
    await expect(page.locator(".cm-content")).toContainText(settings, { timeout: 30000 });
    const id = new URL(page.url()).pathname.split("/").at(-1);
    const detail: SketchDetail = await get(`sketches/${id}`);
    const saved = detail.versions[0];
    expect(saved?.code).toContain(settings);
    expect(saved?.flags.previewTools).toContain("tb.lpf");
    expect(saved?.flags.lockedTools).toEqual([]);
    expect(await get("unlocks")).toEqual(unlocks);
    expect(await progress()).toEqual(course);
  } finally {
    await page.close();
    await seed("fresh");
  }
});
