import type { Goal, Sketch } from "@oak/api";
import { expect, test } from "@playwright/test";
import { api } from "./support.ts";

test("retrying a lost goal reply keeps one project and sketch, while an edited request gets a new key", async ({
  page,
  request,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await api(request, "POST", "/api/dev/seed", { point: "fresh" });
  try {
    const title = "Write a new chorus";
    const dialog = page.getByRole("dialog");
    const save = dialog.getByRole("button", { name: "Create goal and sketch" });
    const start = async () => {
      await page.getByRole("button", { name: /Compose from scratch/ }).click({ timeout: 60000 });
      await dialog.getByLabel("Goal name").fill(title);
    };
    const keys: string[] = [];
    let first: Goal | undefined;
    // Let the sketch list discover the committed blank before we retry.
    // A regenerated default title would now get a "2" suffix.
    let release!: () => void;
    const saved = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/sketches", async (route) => {
      await saved;
      return route.continue();
    });
    await page.route("**/api/goals", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      keys.push(route.request().postDataJSON().idempotencyKey);
      if (keys.length === 1) {
        const response = await route.fetch();
        expect(response.ok()).toBe(true);
        first = await response.json();
        release();
        return route.abort();
      }
      // The alternate title and a later new project both fail before reaching Oak.
      if (keys.length === 2 || keys.length === 4) return route.abort();
      return route.continue();
    });

    await page.goto("/goals");
    await start();
    await save.click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await expect(dialog.locator("select option").filter({ hasText: title })).toHaveCount(1);
    await expect(dialog.getByLabel("Sketch title")).toHaveValue(title);
    // Trying a different title and tempo must not forget the original request.
    const tempo = dialog.getByLabel("Tempo");
    const initialTempo = await tempo.inputValue();
    await dialog.getByLabel("Goal name").fill("Try a bridge");
    await tempo.fill("84");
    await save.click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await dialog.getByLabel("Goal name").fill(title);
    await tempo.fill(initialTempo);
    await expect(dialog.getByLabel("Sketch title")).toHaveValue(title);
    await save.click();
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId("goal")).toHaveCount(1, { timeout: 30000 });
    expect((await api<{ items: Goal[] }>(request, "GET", "/api/goals")).items).toEqual([first]);
    const sketches = async () => (await api<{ items: Sketch[] }>(request, "GET", "/api/sketches")).items;
    expect((await sketches()).map((s) => s.id)).toEqual([first?.sketchId]);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).not.toBe(keys[0]);
    expect(keys[2]).toBe(keys[0]);

    await start();
    await save.click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await dialog.getByLabel("Tempo").fill("84");
    await save.click();
    await expect(dialog).toHaveCount(0);
    expect(keys).toHaveLength(5);
    expect(new Set(keys).size).toBe(4);
    await expect(page.getByTestId("goal")).toHaveCount(2);
    expect(await sketches()).toHaveLength(2);
  } finally {
    await page.close();
    await api(request, "POST", "/api/dev/seed", { point: "fresh" });
  }
});
