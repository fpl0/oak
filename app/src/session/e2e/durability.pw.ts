import type { UnitSongDetail } from "@oak/api";
import { expect, test } from "@playwright/test";
import { api } from "./support.ts";

test.beforeEach(async ({ request, page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await api(request, "POST", "/api/dev/seed", { point: "after U01.CP" });
});

test.afterEach(async ({ request, page }) => {
  await page.close();
  await api(request, "POST", "/api/dev/seed", { point: "fresh" });
});

test("restarting a course keeps unfinished music across the new profile date", async ({ page, request }) => {
  const song = await api<UnitSongDetail>(request, "GET", "/api/songs/U01");
  const url = `/studio/${song.takes[0]?.sketchId}`;
  const editor = page.locator(".cm-content").first();
  await page.goto(url);
  await editor.click();
  await page.keyboard.press("ControlOrMeta+End");
  const edit = 'bells: s("hh ~ hh cp")';
  await page.keyboard.insertText(`\n${edit}`);
  await expect(page.getByTestId("save-state")).toContainText("Draft");
  await page.reload();
  await expect(editor).toContainText(edit, { timeout: 30000 });
  await page.goto("/settings/data");
  await page.getByRole("button", { name: "Restart course…" }).click();
  const first = await page.evaluate(() => {
    localStorage.setItem("oak.lesson.draft.U01.L02", "lesson response");
    return localStorage.getItem("oak.profile.epoch.v1");
  });
  expect(first).toBeTruthy();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("RESET OAK");
  page.once("dialog", (d) => d.accept());
  await dialog.getByRole("button", { name: "Restart course" }).click();
  await expect(page.getByTestId("today-card")).toHaveAttribute("data-state", "first-run");
  await page.reload();
  await expect(page.getByTestId("today-card")).toHaveAttribute("data-state", "first-run");
  const saved = await page.evaluate(() => ({ ...localStorage }));
  expect(saved["oak.profile.epoch.v1"]).toBeTruthy();
  expect(saved["oak.profile.epoch.v1"]).not.toBe(first);
  expect(saved["oak.lesson.draft.U01.L02"]).toBeUndefined();
  expect(Object.values(saved).some((value) => value.includes("hh ~ hh cp"))).toBe(true);
  await page.goto(url);
  await expect(editor).toContainText(edit, { timeout: 30000 });
});

test("erasing a disposable profile also forgets the pending capture and the microphone advice", async ({
  page,
}) => {
  await page.goto("/settings/appearance");
  await page.getByRole("switch", { name: "High contrast" }).click();
  await page.goto("/settings/data");
  await expect(page.locator("html")).toHaveAttribute("data-contrast", "high");
  await page.getByRole("button", { name: "Erase all data…" }).click();
  await page.evaluate(() => {
    sessionStorage.setItem(
      "oak.capture.pending",
      JSON.stringify({ body: { code: 'note("f3 b3")' }, to: "sketch" }),
    );
    localStorage.setItem("oak.capture.last", JSON.stringify({ bpm: 142, target: "bass" }));
    localStorage.setItem("oak.voice.recheck", JSON.stringify({ at: Date.now(), kind: "bleed" }));
    localStorage.setItem("unrelated", "keep");
  });
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("RESET OAK");
  page.once("dialog", (d) => d.accept());
  await dialog.getByRole("button", { name: "Erase all data" }).click();
  await expect(page.getByTestId("today-card")).toHaveAttribute("data-state", "first-run");
  await expect(page.locator("html")).not.toHaveAttribute("data-contrast", "high");
  const remaining = await page.evaluate(() => [
    sessionStorage.getItem("oak.capture.pending"),
    localStorage.getItem("oak.capture.last"),
    localStorage.getItem("oak.voice.recheck"),
    localStorage.getItem("unrelated"),
  ]);
  expect(remaining).toEqual([null, null, null, "keep"]);
});

test("a style change followed by a return to the original style releases the intended mix", async ({
  page,
  request,
}) => {
  const song = await api<UnitSongDetail>(request, "GET", "/api/songs/U01");
  const style = "**/api/songs/U01/flavour";
  let resume!: () => void;
  const waiting = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route(
    style,
    async (route) => {
      await waiting;
      await route.continue();
    },
    { times: 1 },
  );
  await page.goto("/song/U01");
  const original = page.getByRole("radiogroup", { name: "Style" }).getByRole("radio", { checked: true });
  const initial = (await original.textContent())?.trim() ?? "";
  const next = initial === "Indie" ? "Funk" : "Indie";
  const radio = (name: string) => page.getByRole("radio", { name, exact: true });
  const sent = page.waitForRequest(style);
  await radio(next).click();
  await sent;
  try {
    await expect(page.getByTestId("song-release-go")).toBeDisabled();
    await radio(initial).click();
  } finally {
    resume();
  }
  await expect(page.getByTestId("song-style-line")).toContainText("Your lines");
  await expect(radio(initial)).toBeChecked();
  await page.getByTestId("song-release-go").click();
  await expect(page.getByTestId("song-release-done")).toBeVisible();
  const saved = await api<UnitSongDetail>(request, "GET", "/api/songs/U01");
  expect(saved.releases.at(-1)?.flavour).toBe(song.flavour);
});

test("a second tab cannot silently rename another release or the live song", async ({ page, request }) => {
  await page.goto("/song/U01");
  const album = page.getByTestId("song-album");
  await album.getByLabel("Title on the album").fill("Other tab");
  // Another page releases and then continues editing the live song.
  await api(request, "POST", "/api/songs/U01/release", { title: "Opening night" });
  await api(request, "POST", "/api/songs/U01/title", { title: "Work in progress" });
  await album.getByTestId("song-release-go").click();
  await expect(album.getByTestId("song-release-done")).toContainText("Opening night");
  const saved = await api<UnitSongDetail>(request, "GET", "/api/songs/U01");
  expect(saved.releases).toHaveLength(1);
  expect(saved.title).toBe("Work in progress");
  await album.getByTestId("song-release-open").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Opening night");
});

test("a lost album confirmation recovers the saved song without repeating the release", async ({
  page,
  request,
}) => {
  await page.goto("/song/U01");
  const album = page.getByTestId("song-album");
  await album.getByLabel("Title on the album").fill("One night");
  await page.route(
    "**/api/songs/U01/release",
    async (route) => {
      const response = await route.fetch();
      expect(response.ok()).toBe(true);
      await route.abort();
    },
    { times: 1 },
  );
  await album.getByTestId("song-release-go").click();
  await expect(album.getByTestId("song-release-done")).toContainText("One night");
  const saved = await api<UnitSongDetail>(request, "GET", "/api/songs/U01");
  expect(saved.releases.map((r) => r.title)).toEqual(["One night"]);
});

test("going back to a playing song restores the controls for the solo and the underlying mute", async ({
  page,
  request,
}) => {
  const song = await api<UnitSongDetail>(request, "GET", "/api/songs/U01");
  await page.goto("/album");
  const tile = page.locator('[data-testid="song-shelf-tile"][data-unit="U01"]');
  const open = tile.getByRole("link", { name: song.title, exact: true });
  await open.click();
  const play = page.getByTestId("song-page-play");
  const mute = page.getByRole("button", { name: "Mute Kick", exact: true });
  const solo = page.getByRole("button", { name: "Solo Snare", exact: true });
  await mute.click();
  await solo.click();
  await play.click();
  await expect(play).toHaveAttribute("data-state", "playing", { timeout: 30000 });
  await page.goBack();
  await open.click();
  await expect(play).toHaveAttribute("data-state", "playing");
  await expect(solo).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Clear solo" }).click();
  await expect(mute).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("song-page-now")).toContainText("Kick muted.");
});

test("restoring a backup retires the previous mix, while a cancelled import leaves it playing", async ({
  page,
  request,
}) => {
  const song = await api<UnitSongDetail>(request, "GET", "/api/songs/U01");
  await page.goto("/settings/data");
  const [backup] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export backup" }).click(),
  ]);
  const path = await backup.path();
  await api(request, "POST", "/api/songs/U01/title", { title: "Before restoring" });
  await page.goto("/song/U01");
  const play = page.getByTestId("song-page-play");
  await play.click();
  await expect(play).toHaveAttribute("data-state", "playing", { timeout: 30000 });
  await page.locator('a[href="/settings/audio"]').first().click();
  await page.getByRole("link", { name: "Data", exact: true }).click();
  const playing = page.getByTestId("now-playing");
  await expect(playing).toContainText("Before restoring");
  const file = page.locator('input[accept*="oakbackup"]');
  page.once("dialog", (d) => d.dismiss());
  await file.setInputFiles(path);
  await expect(playing).toContainText("Before restoring");
  page.once("dialog", (d) => d.accept());
  await file.setInputFiles(path);
  await expect(page.getByText("Backup restored", { exact: true })).toBeVisible({ timeout: 30000 });
  expect((await api<UnitSongDetail>(request, "GET", "/api/songs/U01")).title).toBe(song.title);
  await expect(playing).toHaveCount(0);
  await page.goBack();
  await page.goBack();
  await expect(page.getByTestId("song-page-title")).toHaveText(song.title);
  await expect(play).toHaveAttribute("data-state", "stopped");
});
