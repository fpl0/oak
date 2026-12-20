import type { Habits, SketchDetail } from "@oak/api";
import { expect, test } from "@playwright/test";
import { api, createSketch, openSketch, rms, WB } from "./helpers.ts";

test("the guided start is not a habit. Two real saves illustrate the first audible part", async ({
  page,
}) => {
  page.setDefaultTimeout(12000);
  await page.routeWebSocket(/.*/, () => {});
  expect((await api(page, "POST", "/dev/seed", { point: "fresh" })).status).toBe(200);
  await page.goto("/studio");
  await page.getByRole("button", { name: "Try four notes" }).click();
  await expect(page.locator(`${WB}[data-analysis=ready]`)).toBeVisible({ timeout: 60000 });
  const first = new URL(page.url()).pathname.split("/").pop() as string;
  const starter = (await api<SketchDetail>(page, "GET", `/sketches/${first}`)).body.versions[0];
  expect(starter?.code).toContain("c4 d4 e4 g4");
  const second = await createSketch(page, "Birdsong", starter?.code);
  const third = await createSketch(page, "Skylark", starter?.code);
  expect((await api<Habits>(page, "GET", "/habits")).body).toEqual({ sketches: 0, habits: [] });

  for (const [id, pitch] of [
    [first, "d4"],
    [second, "e4"],
    [third, "a4"],
  ] as const) {
    await openSketch(page, id);
    await page.locator(".cm-content").first().click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.insertText(
      `setcpm(90/4)\nmel: note("~ ~ ~ ${pitch}").s("piano")\ndrums: s("bd ~ sd ~")\n// arrange([1,a],[2,b])`,
    );
    await page.keyboard.press("ControlOrMeta+Enter");
    await expect(page.getByTestId("save-state")).toContainText("Saved v2", { timeout: 20000 });
    await page.keyboard.press("ControlOrMeta+.");
  }
  const { habits } = (await api<Habits>(page, "GET", "/habits")).body;
  expect(habits.map((h) => h.id).sort()).toEqual(["drums.bd_~_sd_~", "first.drums"]);
  expect(habits.find((h) => h.id === "first.drums")?.examples).toEqual([
    { sketchId: third, version: 2 },
    { sketchId: second, version: 2 },
  ]);
  await page.goto("/studio?habits=1");
  const area = page.getByTestId("habits-tab");
  const drums = area.getByRole("button", { name: /start with the drums/ });
  const examples = area.getByTestId("habit-examples");
  await expect(examples).toHaveCount(0);
  await expect(drums).toHaveAttribute("aria-expanded", "false");
  // A second tab archives the source between reading the list and opening its examples.
  expect((await api(page, "PATCH", `/sketches/${second}`, { archived: true })).status).toBe(200);
  await drums.click();
  await expect(examples).toContainText("This sketch changed");
  await expect(examples.getByRole("button", { name: "Play Birdsong" })).toHaveCount(0);
  expect((await api(page, "PATCH", `/sketches/${second}`, { archived: false })).status).toBe(200);
  await page.reload();
  await drums.click();
  await expect(examples.getByRole("link", { name: "Skylark" })).toHaveAttribute("href", `/studio/${third}`);
  await expect(examples.getByRole("link", { name: "Birdsong" })).toHaveAttribute("href", `/studio/${second}`);
  await expect(examples.getByRole("button", { name: /^Play/ })).toHaveCount(2);
  await examples.getByRole("button", { name: "Play Skylark" }).click();
  await expect(examples.getByRole("button", { name: "Stop Skylark" })).toBeVisible();
  expect(await rms(page, 1000)).toBeGreaterThan(0.001);
  await examples.getByRole("button", { name: "Play Birdsong" }).click();
  await expect(examples.getByRole("button", { name: "Play Skylark" })).toBeVisible();
  await expect(examples.getByRole("button", { name: "Stop Birdsong" })).toBeVisible();
  await drums.click();
  await expect(examples).toHaveCount(0);
  await expect.poll(() => rms(page, 300)).toBeLessThan(0.001);
  await drums.click();
  await examples.getByRole("link", { name: "Skylark" }).click();
  await expect(page.locator(`${WB}[data-analysis=ready]`)).toBeVisible({ timeout: 60000 });
  await expect(page.locator(".cm-content").first()).toContainText("~ ~ ~ a4");
});
