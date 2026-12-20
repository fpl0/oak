import type { UnitSongDetail, UnitSongSnapshot } from "@oak/api";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { api, expectNoOverflow } from "./support.ts";

async function play(page: Page, button: Locator) {
  await button.click();
  await expect(button).toHaveAttribute("data-state", "playing", { timeout: 30000 });
  const level = () =>
    page.evaluate(
      () =>
        (
          globalThis as { __oakStrudel?: { master: { level(): { rms: number } } } }
        ).__oakStrudel?.master.level().rms ?? 0,
    );
  await expect.poll(level, { intervals: [30, 80, 100], timeout: 15000 }).toBeGreaterThan(0.001);
}

async function stop(button: Locator) {
  await button.click();
  await expect(button).toHaveAttribute("data-state", "stopped");
}

test("A second release preserves the first export, and the first mix still plays after album removal", async ({
  page,
  request,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  const seed = (point: string) => api(request, "POST", "/api/dev/seed", { point });
  try {
    await seed("after U01.CP");
    await api(request, "GET", "/api/songs/U01");
    await api(request, "POST", "/api/songs/U01/flavour", { flavour: "flavour.funk" });
    await page.goto("/song/U01");
    const album = page.getByTestId("song-album");
    const release = async (name: string) => {
      await album.getByLabel("Title on the album").fill(name);
      await album.getByTestId("song-release-go").click();
      await expect(album.getByTestId("song-release-done")).toContainText(name);
    };
    await release("Early show");
    await page.getByRole("radio", { name: "Indie", exact: true }).click();
    await expect(album).toHaveAttribute("data-offer", "again");
    await release("Late show");
    await album.getByTestId("song-release-open").click();
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("Late show");
    await expect(page.getByText("Indie", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: /Version 1 / }).click();
    await expect(page).toHaveURL(/\?v=1$/);
    await page.reload();
    await expect(heading).toHaveText("Early show");
    await expect(page).toHaveTitle("Early show · Oak");
    await expect(page.getByText("Funk", { exact: true })).toBeVisible();
    const playBefore = page.getByTestId("track-song-release").getByTestId("song-shelf-play");
    await play(page, playBefore);
    await stop(playBefore);
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 60000 }),
      page.getByTestId("export-wav").click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/-early-show-v1\.wav$/);
    await page.getByRole("link", { name: /Version 2 / }).click();
    await expect(heading).toHaveText("Late show");
    await expect(page.getByText("Indie", { exact: true })).toBeVisible();
    const remove = page.getByRole("button", { name: "Remove from album", exact: true });
    page.once("dialog", (dialog) => dialog.dismiss());
    await remove.click();
    await expect(heading).toHaveText("Late show");
    let question = "";
    page.once("dialog", (dialog) => {
      question = dialog.message();
      return dialog.accept();
    });
    await remove.click();
    await expect(page).toHaveURL(/\/album$/);
    expect(question).toContain("2 versions");
    expect(question).toContain("song page");
    const tile = page.locator('[data-testid="song-shelf-tile"][data-unit="U01"]');
    await tile.getByTestId("song-shelf-release").click();
    const rows = album.getByTestId("song-release-row");
    await expect(rows.filter({ hasText: "Removed from the album" })).toHaveCount(2);
    const removed = rows.filter({ hasText: "Early show" }).getByTestId("song-shelf-play");
    await play(page, removed);
    await stop(removed);
    await release("Return show");
    await album.getByTestId("song-release-open").click();
    await expect(heading).toHaveText("Return show");
    await expect(page.getByRole("link", { name: /Version 1 / })).toBeVisible();
    await expect(page.getByRole("link", { name: /Version 2 / })).toHaveCount(0);
  } finally {
    await page.close();
    await seed("fresh");
  }
});

test("An imported arrangement that fails review stops playback and export, then a clean copy works", async ({
  page,
  request,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  const seed = (point: string) => api(request, "POST", "/api/dev/seed", { point });
  try {
    await seed("after U01.CP");
    const detail = await api<UnitSongDetail>(request, "GET", "/api/songs/U01");
    const newest = detail.takes.at(-1);
    if (!newest) throw new Error("Missing synthetic take");
    let sketchRequests = 0;
    await page.route(`**/api/sketches/${newest.sketchId}`, async (route) => {
      sketchRequests++;
      await route.fulfill({ status: 404 });
    });
    const release = await api<{ albumTrackId: string; releaseId: number }>(
      request,
      "POST",
      "/api/songs/U01/release",
      { title: "From a backup" },
    );
    let clean = false;
    await page.route(`**/api/songs/U01/releases/${release.releaseId}`, async (route) => {
      const response = await route.fetch();
      const snapshot: UnitSongSnapshot = await response.json();
      await route.fulfill({
        response,
        json: {
          ...snapshot,
          reviewBeforeRun: true,
          oakCode: clean ? snapshot.oakCode : "document.title",
        },
      });
    });
    await page.goto(`/album/${release.albumTrackId}`);
    const listen = page.getByTestId("track-song-release");
    const song = listen.getByTestId("song-shelf-play");
    await song.click();
    await expect(listen.getByTestId("song-shelf-play-error")).toContainText("safety check");
    await expect(song).toHaveAttribute("data-state", "stopped");
    await page.getByTestId("export-wav").click();
    await expect(page.getByTestId("export")).toContainText("safety check");
    clean = true;
    await page.reload();
    await play(page, song);
    await stop(song);
    expect(sketchRequests).toBe(0);
  } finally {
    await page.close();
    await seed("fresh");
  }
});

test("A unit song keeps its lesson takes and the released mix when the learner changes style", async ({
  page,
  request,
}) => {
  test.setTimeout(180000);
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 1280, height: 800 });
  const seed = (point: string) => api(request, "POST", "/api/dev/seed", { point });
  const detail = () => api<UnitSongDetail>(request, "GET", "/api/songs/U01");
  try {
    await seed("after U01.CP");
    // The session stack starts the song on first read and backfills the learner's completed Makes.
    const original = await detail();
    expect(original.releasable).toBe(true);
    expect(original.takes.length).toBeGreaterThan(1);
    await page.goto("/album");
    const tile = page.locator('[data-testid="song-shelf-tile"][data-unit="U01"]');
    const preview = tile.getByTestId("song-shelf-play");
    await play(page, preview);
    await stop(preview);
    await tile.getByRole("link", { name: original.title, exact: true }).click();

    const song = page.getByTestId("song-page");
    const title = song.getByTestId("song-page-title");
    const rename = song.getByTestId("song-rename");
    const field = song.getByLabel("Song title", { exact: true });
    await expect(title).toHaveText(original.title);
    await expect(song.getByTestId("song-take")).toHaveCount(original.takes.length);
    await expectNoOverflow(page);
    await rename.click();
    await field.fill("Discard this title");
    await field.press("Escape");
    await expect(title).toHaveText(original.title);
    await rename.click();
    await field.fill("Four steps home");
    await field.press("Enter");
    await expect(title).toHaveText("Four steps home");

    const latest = song.getByTestId("song-page-play");
    const now = song.getByTestId("song-page-now");
    const button = (name: string) => song.getByRole("button", { name, exact: true });
    const verse = song
      .getByTestId("song-grid")
      .getByRole("button", { name: /^(Loop|Stop looping) / })
      .nth(1);
    await play(page, latest);
    await verse.click();
    await expect(verse).toHaveAttribute("aria-pressed", "true");
    await expect(now).toContainText("Looping");
    await button("Mute Kick").click();
    await expect(now).toContainText("Kick muted.");
    await button("Solo Snare").click();
    await expect(now).toContainText("Only Snare plays.");
    await button("Solo Kick").click();
    await expect(now).toContainText("play together.");
    await button("Clear solo").click();
    await expect(now).toContainText("Kick muted.");
    await button("Mute Kick").click();
    await button("Stop the loop").click();
    await expect(verse).toHaveAttribute("aria-pressed", "false");
    await expect(latest).toHaveAttribute("data-state", "playing");

    const firstTake = song.getByTestId("song-take").first();
    const earlier = firstTake.getByTestId("song-take-play");
    await play(page, earlier);
    await expect(latest).toHaveAttribute("data-state", "stopped");
    await expect(now).toContainText("previewing another version");
    await stop(earlier);

    // The album plays a frozen version. Its link takes the learner back to the editable song.
    const album = song.getByTestId("song-album");
    await expect(album).toHaveAttribute("data-offer", "release");
    await album.getByLabel("Title on the album").fill("Four steps home");
    await album.getByTestId("song-release-go").click();
    await expect(album.getByTestId("song-release-done")).toContainText("Four steps home");
    await album.getByTestId("song-release-open").click();
    const track = page.getByTestId("track-song-release");
    const released = track.getByTestId("song-shelf-play");
    await play(page, released);
    await stop(released);
    await track.getByRole("link", { name: "Open the song" }).click();
    await expect(album).toHaveAttribute("data-offer", "on-album");
    await play(page, latest);
    const style = original.flavour === "flavour.indie" ? "Funk" : "Indie";
    const choice = song.getByRole("radio", { name: style, exact: true });
    await choice.click();
    await expect(latest).toHaveAttribute("data-state", "stopped");
    await expect(album).toHaveAttribute("data-offer", "again");
    await page.reload();
    await expect(title).toHaveText("Four steps home");
    await expect(choice).toBeChecked();
    await expect(album.getByTestId("song-release-row")).toContainText("Four steps home");
    const changed = await detail();
    expect(changed.flavour).not.toBe(original.flavour);
    expect(changed.takes).toEqual(original.takes);
    expect(changed.releases).toHaveLength(1);
    const snapshot = await api<UnitSongSnapshot>(
      request,
      "GET",
      `/api/songs/U01/releases/${changed.releases[0]?.id}`,
    );
    expect(snapshot.flavour).toBe(original.flavour);
    expect(snapshot.takes.map((t) => t.code)).toEqual(original.takes.map((t) => t.code));

    const sketch = firstTake.getByRole("link", { name: /Open the sketch/ });
    await expect(sketch).toHaveAttribute("href", `/studio/${original.takes[0]?.sketchId}`);
    await sketch.click();
    await expect(page.getByTestId("workbench")).toBeVisible({ timeout: 30000 });
  } finally {
    await page.close();
    await seed("fresh");
  }
});
