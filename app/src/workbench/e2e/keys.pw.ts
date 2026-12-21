import { expect, test } from "@playwright/test";

type Probe = {
  __oakStrudel: { playNote(note: { note: number }): void };
  requested: number[];
};

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/?example=degrees-d");
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-analysis", "ready", { timeout: 35_000 });
});

test("the keyboard follows the staff spelling and playback across two octaves", async ({ page }) => {
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText('setcpm(96/4)\nmel: note("db3 c4 db4 db5").s("sine")');
  const staff = page.getByTestId("staff-view");
  await expect(staff.locator('[data-oak-events*="|73|"]').first()).toBeVisible();
  const keys = page.getByTestId("keyboard");
  for (const [midi, octave] of [
    [49, 3],
    [61, 4],
    [73, 5],
  ]) {
    const spelling = new RegExp(`D(b|♭| flat )${octave}`);
    await expect(staff.locator(`[data-oak-events*="|${midi}|"]`).first()).toHaveAccessibleName(spelling);
    await expect(keys.locator(`[data-midi="${midi}"]`)).toHaveAccessibleName(spelling);
  }
  await page.getByTestId("play-toggle").click();
  const heard = new Set<number>();
  await expect
    .poll(
      async () => {
        const synced = await page.evaluate(() => {
          const active = document
            .querySelector(".oak-staff-host .oak-playing")
            ?.getAttribute("data-oak-events");
          const key = document.querySelector(".oak-key[data-lit]")?.getAttribute("data-midi");
          return key && active?.includes(`|${key}|`) ? Number(key) : null;
        });
        if (synced !== null) heard.add(synced);
        return [...heard].sort();
      },
      { intervals: [75], timeout: 15_000 },
    )
    .toEqual([49, 60, 61, 73]);
  await page.getByTestId("play-toggle").click();
  await expect(keys.locator("[data-lit]")).toHaveCount(0);
});

test("one focusable piano key, half steps and octaves audition the selected pitch", async ({ page }) => {
  const keyboard = page.getByTestId("keyboard");
  const stops = keyboard.locator('[tabindex="0"]');
  await expect(stops).toHaveCount(1);
  await page.evaluate(() => {
    const probe = globalThis as unknown as Probe;
    probe.requested = [];
    probe.__oakStrudel.playNote = ({ note }) => probe.requested.push(note);
  });
  const natural = keyboard.locator('[data-midi="65"]');
  const sharp = keyboard.locator('[data-midi="66"]');
  await natural.focus();
  await page.keyboard.press("ArrowRight");
  await expect(sharp).toBeFocused();
  await expect(sharp).toHaveAccessibleName(/F♯4|F sharp 4/);
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await expect(keyboard.locator('[data-midi="54"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await natural.locator("rect").click({ position: { x: 8, y: 63 } });
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Probe).requested))
    .toEqual([66, 54, 65]);
  await expect(stops).toHaveCount(1);
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-playing", "0");
});

test("typing on a non-C tonic follows the active octave and clears the previous keys", async ({ page }) => {
  const keyboard = page.getByTestId("keyboard");
  await page.getByTestId("workbench").focus();
  await page.keyboard.press("k");
  await page.keyboard.down("a");
  await expect(keyboard.locator("[data-lit]")).toHaveAttribute("data-midi", "62");
  await page.keyboard.press("x");
  await page.keyboard.up("a");
  await expect(keyboard.locator("[data-lit]")).toHaveCount(0);
  await page.keyboard.down("k");
  await expect(keyboard.locator("[data-lit]")).toHaveAttribute("data-midi", "86");
  await page.keyboard.press("Escape");
  await page.keyboard.up("k");
  await expect(keyboard.locator("[data-lit]")).toHaveCount(0);
  await page.keyboard.press("k");
  await page.keyboard.down("a");
  await expect(keyboard.locator("[data-lit]")).toHaveAttribute("data-midi", "74");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(keyboard.locator("[data-lit]")).toHaveCount(0);
  await page.keyboard.up("a");
});

test("the degree lens labels in-key sharps, including the sounding key", async ({ page }) => {
  await page.goto("/?example=degrees-d&lenses=1");
  const keys = page.getByTestId("keyboard");
  const sharp = keys.locator('[data-midi="66"]');
  await expect(sharp).toHaveAccessibleName(/F♯4, degree 3/);
  await expect(sharp.locator("text")).toHaveText("3");
  await expect(keys.locator('[data-midi="61"] text')).toHaveText("7");
  await expect(keys.locator('[data-midi="63"] text')).toHaveCount(0);
  await page.getByTestId("workbench").focus();
  await page.keyboard.press("k");
  await page.keyboard.down("d");
  await expect(sharp).toHaveAttribute("data-lit", "1");
  await expect(sharp.locator("text")).toHaveText("3");
  await expect(sharp.locator("circle")).toHaveCount(0);
  await page.keyboard.up("d");
  await page.keyboard.press("Escape");
  await page.keyboard.press("d");
  await expect(keys.locator("text:not([data-octave-label])")).toHaveCount(0);
  await expect(sharp).not.toHaveAccessibleName(/degree/);
});

test("a parked selection cannot light a second note during playback, even in a rest", async ({ page }) => {
  const staff = page.getByTestId("staff-view");
  const selected = staff.locator("g[data-oak-events]").first();
  await selected.click();
  await expect(selected).toHaveClass(/oak-selected/);
  const play = page.getByTestId("play-toggle");
  await play.click();
  const sounding = staff.locator(".oak-playing[data-oak-events]");
  await expect(sounding).toHaveCount(1);
  await expect(staff.locator(".oak-selected")).toHaveCount(0, { timeout: 800 });
  await selected.hover();
  await expect(staff.locator(".oak-hover")).toHaveCount(0);
  await expect.poll(() => sounding.count(), { intervals: [60], timeout: 7_000 }).toBe(0);
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-playing", "1");
  await expect(staff.locator(".oak-selected")).toHaveCount(0);
  await play.click();
  await expect(selected).toHaveClass(/oak-selected/);
});
