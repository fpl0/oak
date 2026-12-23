import { expect, test } from "@playwright/test";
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
    await data.goto("/settings/data");
    const [backup] = await Promise.all([
      data.waitForEvent("download"),
      data.getByRole("button", { name: "Export backup" }).click(),
    ]);
    const path = await backup.path();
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
