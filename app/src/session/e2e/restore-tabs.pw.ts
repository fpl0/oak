import { expect, type Page, test } from "@playwright/test";
import { api } from "./support.ts";

test.use({
  launchOptions: {
    args: [
      "--autoplay-policy=no-user-gesture-required",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  },
});

async function exportBackup(data: Page) {
  await data.goto("/settings/data");
  const [backup] = await Promise.all([
    data.waitForEvent("download"),
    data.getByRole("button", { name: "Export backup" }).click(),
  ]);
  return backup.path();
}

async function restore(data: Page, file: string, other: Page) {
  const refreshed = other.waitForResponse("**/api/bootstrap");
  data.once("dialog", (dialog) => dialog.accept());
  await data.locator('input[accept*="oakbackup"]').setInputFiles(file);
  await expect(data.getByText("Backup restored", { exact: true })).toBeVisible({ timeout: 30_000 });
  expect((await refreshed).ok()).toBe(true);
}

test("High contrast stays on in both windows after import and reload", async ({ page, context, request }) => {
  await api(request, "POST", "/api/dev/seed", { point: "after U01.L01" });
  const other = await context.newPage();
  try {
    await page.goto("/settings/appearance");
    await page.getByRole("switch", { name: "High contrast" }).click();
    const file = await exportBackup(page);
    await other.goto("/settings/appearance");
    const contrast = other.getByRole("switch", { name: "High contrast" });
    await expect(contrast).toBeChecked();
    await restore(page, file, other);
    for (const tab of [page, other])
      await expect(tab.locator("html")).toHaveAttribute("data-contrast", "high");
    await page.reload();
    await expect(page.getByRole("button", { name: "Export backup" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-contrast", "high");
    await expect(contrast).toBeChecked();
    await contrast.click();
    await expect(page.locator("html")).not.toHaveAttribute("data-contrast", "high");
  } finally {
    await other.close();
  }
});

for (const setting of ["Quiet", "font", "font during startup"] as const) {
  test(`old ${setting} edits cannot overwrite an import, and new edits still save`, async ({
    page,
    context,
    request,
  }) => {
    await api(request, "POST", "/api/dev/seed", { point: "after U01.L01" });
    await api(request, "PUT", "/api/profile", {
      inputKind: "builtin",
      outputKind: "wired",
      noiseFloorDb: -60,
      quiet: true,
    });
    const data = await context.newPage();
    const quiet = setting === "Quiet";
    const starting = setting === "font during startup";
    const path = quiet ? "**/api/voice/quiet" : "**/api/settings/editorFontSize";
    const toggle = page.getByRole("switch", { name: "Quiet mode", exact: true });
    const font = page.getByRole("slider", { name: "Editor font size" });
    const saved = async () => {
      if (quiet) return (await api<{ quiet: boolean }>(request, "GET", "/api/voice")).quiet;
      return (await api<{ settings: { editorFontSize: number } }>(request, "GET", "/api/bootstrap")).settings
        .editorFontSize;
    };
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let load!: () => void;
    const loading = new Promise<void>((resolve) => {
      load = resolve;
    });
    try {
      const file = await exportBackup(data);
      if (starting)
        await page.route("**/api/bootstrap", async (route) => {
          await loading;
          await route.continue();
        });
      await page.goto(quiet ? "/settings/voice" : "/settings/appearance");
      if (quiet) await expect(toggle).toBeChecked();
      else await expect(font).toHaveValue("15");
      await page.route(path, async (route) => {
        await gate;
        await route.continue();
      });
      const held = page.waitForRequest(path);
      if (quiet) await toggle.click();
      else await font.press("End");
      await held;
      load();
      if (!quiet) {
        await expect(page.locator("html")).toHaveCSS("--oak-editor-size", "15px");
        // This one is waiting in the mutation queue and has not even reached fetch yet.
        await font.press("Home");
        await expect(font).toHaveValue("13");
      }
      await restore(data, file, page);
      expect(await saved()).toBe(quiet ? true : 15);
      if (!quiet) await expect(font).toHaveValue("15");
      const late = page.waitForResponse(path);
      const queued = quiet
        ? null
        : page.waitForResponse(
            (response) =>
              response.url().endsWith("/api/settings/editorFontSize") &&
              response.request().postDataJSON().value === 13,
          );
      release();
      expect((await late).status()).toBe(409);
      if (queued) expect((await queued).status()).toBe(409);
      if (quiet) await expect(toggle).toBeChecked();
      else await expect(font).toHaveValue("15");
      expect(await saved()).toBe(quiet ? true : 15);
      // A learner can make a new choice in this same window without reloading.
      const fresh = page.waitForResponse(path);
      if (quiet) await toggle.click();
      else await font.press("ArrowRight");
      expect((await fresh).ok()).toBe(true);
      expect(await saved()).toBe(quiet ? false : 16);
      await page.reload();
      if (quiet) await expect(toggle).not.toBeChecked();
      else await expect(font).toHaveValue("16");
    } finally {
      load();
      release();
      await data.close();
      await page.close();
      await api(request, "POST", "/api/dev/seed", { point: "fresh" });
    }
  });
}

test("restoring a Quiet backup closes a live input and clears the old capture in another tab", async ({
  page,
  request,
  context,
}) => {
  await context.routeWebSocket(/.*/, () => {});
  await api(request, "POST", "/api/dev/seed", { point: "fresh" });
  const data = await context.newPage();
  try {
    await api(request, "PUT", "/api/profile", {
      inputKind: "builtin",
      outputKind: "wired",
      noiseFloorDb: -60,
      quiet: true,
    });
    const path = await exportBackup(data);
    await api(request, "PUT", "/api/profile", { quiet: false });
    await page.goto("/settings/voice/setup?part=mic");
    await page.evaluate(() => {
      sessionStorage.setItem(
        "oak.capture.pending",
        JSON.stringify({ body: { code: 'note("f3 b3")' }, to: "sketch" }),
      );
      const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (constraints) => {
        const stream = await open(constraints);
        const track = stream.getAudioTracks()[0] as MediaStreamTrack;
        Object.assign(window, { micState: () => track.readyState });
        return stream;
      };
    });
    const state = () => page.evaluate(() => (window as unknown as { micState?: () => string }).micState?.());
    await page.getByTestId("mic-allow").click();
    await expect.poll(state, { timeout: 15000 }).toBe("live");
    // The Settings tab may take time to refresh. Input must stop as soon
    // as the restore is confirmed, even if its next bootstrap stalls.
    let resume!: () => void;
    const paused = new Promise<void>((resolve) => {
      resume = resolve;
    });
    await data.route("**/api/bootstrap", async (route) => {
      await paused;
      await route.continue();
    });
    try {
      data.once("dialog", (d) => d.accept());
      const restored = data.waitForResponse("**/api/backup/import");
      await data.locator('input[accept*="oakbackup"]').setInputFiles(path);
      expect((await restored).ok()).toBe(true);
      expect((await api<{ quiet: boolean }>(request, "GET", "/api/voice")).quiet).toBe(true);
      await expect.poll(state).toBe("ended");
    } finally {
      resume();
    }
    await expect(data.getByText("Backup restored", { exact: true })).toBeVisible({ timeout: 30000 });
    await expect(page.getByText(/Quiet mode is on/).first()).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem("oak.capture.pending"))).toBeNull();
  } finally {
    await page.close();
    await data.close();
    await api(request, "POST", "/api/dev/seed", { point: "fresh" });
  }
});
