import type { UnitSongDetail, UnitSongReleaseResult } from "@oak/api";
import { expect, test } from "@playwright/test";
import { api } from "./support.ts";

test("a delayed song release respects Stop, a newer selection and leaving the page", async ({
  page,
  request,
}) => {
  test.setTimeout(150000);
  page.setDefaultTimeout(25000);
  await page.routeWebSocket(/.*/, () => {});
  await api(request, "POST", "/api/dev/seed", { point: "after U01.CP" });
  const unit = "/api/songs/U01";
  const detail = await api<UnitSongDetail>(request, "GET", unit);
  const release = (title: string) =>
    api<UnitSongReleaseResult>(request, "POST", `${unit}/release`, { title });
  const first = await release("Early rain");
  await api(request, "POST", `${unit}/flavour`, {
    flavour: detail.flavour === "flavour.indie" ? "flavour.funk" : "flavour.indie",
  });
  const second = await release("Late rain");
  const row = (title: string) => page.getByTestId("song-release-row").filter({ hasText: title });
  const earlier = row("Early rain").getByTestId("song-shelf-play");
  const later = row("Late rain").getByTestId("song-shelf-play");

  // Delay only the requested snapshot. The sound, router and player remain live.
  const block = async (id: number) => {
    const url = `**${unit}/releases/${id}`;
    let resume!: () => void;
    const pending = new Promise<void>((resolve) => {
      resume = resolve;
    });
    await page.route(
      url,
      async (route) => {
        await pending;
        await route.continue();
      },
      { times: 1 },
    );
    return async () => {
      const response = page.waitForResponse(url, { timeout: 10000 });
      resume();
      await (await response).finished();
      // Give a stale play request time to reach the already warm player.
      await page.waitForTimeout(300);
    };
  };
  try {
    await page.goto("/song/U01");
    await expect(earlier).toBeVisible({ timeout: 30000 });
    const cancelled = await block(first.releaseId);
    await earlier.click();
    await expect(earlier).toHaveAttribute("data-state", "loading");
    await expect(earlier).toHaveAccessibleName(/Stop/);
    await earlier.click();
    await expect(earlier).toHaveAttribute("data-state", "stopped");
    await cancelled();
    await expect(earlier).toHaveAttribute("data-state", "stopped");
    await expect(page.getByText("Loading song…", { exact: true })).toHaveCount(0);

    await page.reload();
    const previous = await block(first.releaseId);
    await earlier.click();
    await expect(earlier).toHaveAttribute("data-state", "loading");
    await later.click();
    await expect(later).toHaveAttribute("data-state", "playing", { timeout: 30000 });
    await previous();
    await expect(later).toHaveAttribute("data-state", "playing");
    await expect(earlier).toHaveAttribute("data-state", "stopped");
    await later.click();

    await page.reload();
    const abandoned = await block(first.releaseId);
    await earlier.click();
    await expect(earlier).toHaveAttribute("data-state", "loading");
    // Navigate inside the app, to a page that won't fetch any release covers.
    await page.locator('[data-nav="goals"]').click();
    await expect(page).toHaveURL(/\/goals$/);
    await expect(page.getByText("Loading song…", { exact: true })).toHaveCount(0);
    await abandoned();
    await expect(page.getByText("Early rain", { exact: true })).toHaveCount(0);

    const queued = await block(second.releaseId);
    await page.goto("/album");
    const all = page.getByRole("button", { name: "Play all", exact: true });
    await all.click();
    const newest = page
      .locator('[data-testid="song-shelf-tile"][data-unit="U01"]')
      .getByTestId("song-shelf-play");
    await expect(newest).toHaveAttribute("data-state", "loading");
    await newest.click();
    await expect(all).toBeVisible();
    await queued();
    await expect(newest).toHaveAttribute("data-state", "stopped");
  } finally {
    await page.close();
    await api(request, "POST", "/api/dev/seed", { point: "fresh" });
  }
});
