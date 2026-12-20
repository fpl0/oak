// Real four-bar stereo performances on the throwaway capstone stack.
// Observe what reaches the master without replacing the editor, renderer or player.
import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";
import { editor, setCode, watchErrors } from "./w5-support.ts";
import { seedPoint, startFirstSession } from "./w7-support.ts";

interface SoundPage {
  __oakStrudel: OakStrudel;
  starts: { when: number; buffer: AudioBuffer }[];
}

async function start(page: Page, id: "C0" | "RC1" | "RC2") {
  await seedPoint(page, id === "C0" ? "after U01.CP" : `${id} open`);
  await startFirstSession(page, id);
  await editor(page, id);
  await page.evaluate(() => {
    const w = globalThis as unknown as SoundPage;
    const ctx = w.__oakStrudel.ctx;
    w.starts = [];
    const play = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.context === ctx && this.buffer && this.buffer.duration > 4)
        w.starts.push({ when: args[0] ?? ctx.currentTime, buffer: this.buffer });
      play.apply(this, args);
    };
  });
  const name = "Count through a silent bar";
  const open = page.getByRole("button", { name });
  const dialog = page.getByRole("dialog", { name });
  return { open, dialog, play: dialog.getByRole("button", { name: "Mute bar 3" }) };
}

async function audit(page: Page) {
  return page.evaluate(() => {
    const { starts, __oakStrudel: oak } = globalThis as unknown as SoundPage;
    const play = starts.at(-1);
    if (!play) throw new Error("Missing audio");
    const { buffer } = play;
    const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
    const peak = (from: number, to: number) => {
      let level = 0;
      for (const data of channels)
        for (let i = Math.round(from * buffer.sampleRate); i < Math.round(to * buffer.sampleRate); i++)
          level = Math.max(level, Math.abs(data[i] ?? 0));
      return level;
    };
    return {
      seconds: buffer.duration,
      opening: peak(0, 0.1),
      third: peak(4, 6),
      downbeat: peak(6, 6.49),
      response: peak(6.5, 6.6),
      next: peak(7, 7.1),
      recorder: oak.recorder.recording,
    };
  });
}

test("RC2 keeps counting during bar 3 and returns on the two-side, with a silent beat 1", async ({
  page,
}) => {
  const errors = watchErrors(page);
  const { open, dialog, play } = await start(page, "RC2");
  const code = 'setcpm(120/4)\nperc: s("<[rim ~ ~ rim ~ ~ rim ~] [~ ~ rim ~ rim ~ ~ ~]>")';
  // Starting a project stores its starter. Wait for this edit to autosave before
  // attributing any later sketch or progress writes to the listening controls.
  const saved = page.waitForResponse(
    (r) => r.url().endsWith("/api/capstones/RC2/drafts") && r.request().method() !== "GET" && r.ok(),
  );
  await setCode(page, "RC2", code);
  await expect(page.getByTestId("saved-state")).toContainText("Unsaved changes");
  await saved;
  await expect(page.getByTestId("saved-state")).toContainText(/Version \d+ saved/);
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" && /\/api\/(sketches|capstones|attempts)/.test(r.url())) writes.push(r.url());
  });
  await open.click();
  await expect(dialog).toContainText("Which side");
  await play.click();
  await expect(dialog).toContainText("120 BPM", { timeout: 30000 });
  const gap = await audit(page);
  expect(gap.seconds).toBe(8);
  expect(gap.opening).toBeGreaterThan(0.005);
  expect(gap.third).toBe(0);
  expect(gap.downbeat).toBe(0);
  expect(gap.response).toBeGreaterThan(0.005);
  expect(gap.next).toBeGreaterThan(0.005);
  expect(gap.recorder).toBe(false);
  const levels = await page.evaluate(async () => {
    const { starts, __oakStrudel: oak } = globalThis as unknown as SoundPage;
    let gap = 0,
      after = 0,
      count = 0;
    for (;;) {
      const t = oak.ctx.currentTime - (starts[0]?.when ?? 0);
      if (t > 7.5) break;
      if (t >= 4.2 && t < 5.9) {
        count++;
        gap = Math.max(gap, oak.master.level().peak);
      }
      if (t > 6.5) after = Math.max(after, oak.master.level().peak);
      await new Promise((resolve) => setTimeout(resolve, 12));
    }
    return { gap, after, count };
  });
  expect(levels.count).toBeGreaterThan(0);
  expect(levels.gap).toBeLessThan(0.00001);
  expect(levels.after).toBeGreaterThan(0.005);
  await expect(dialog).toContainText("beats 2 and 3");
  await dialog.getByRole("button", { name: "Hear all four bars" }).click();
  await expect(dialog.getByRole("button", { name: "Stop" })).toBeVisible();
  const intact = await audit(page);
  expect(intact.third).toBeGreaterThan(0.005);
  expect(intact).toEqual({ ...gap, third: intact.third });
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect
    .poll(() =>
      page.evaluate(() => (globalThis as unknown as SoundPage).__oakStrudel.coordinator.get().activeId),
    )
    .toBeNull();
  expect(
    await page.evaluate(() =>
      (globalThis as unknown as SoundPage).__oakStrudel.editors.get("oak_capstone-RC2_0_")?.getCode(),
    ),
  ).toBe(code);
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
});

test("RC1 uses the draft’s default tempo, stops on an edit and reads the new tempo", async ({ page }) => {
  const { open, dialog, play } = await start(page, "RC1");
  const code = 'kick: s("bd ~ bd ~")\nhats: s("hh*16")';
  await setCode(page, "RC1", code);
  await expect(open).toBeAttached();
  await page.getByRole("button", { name: "Show first bar guide" }).click();
  await expect(page.getByRole("button", { name: "Pulse · 103 BPM" })).toBeVisible();
  await expect(page.locator('[data-rule="tempo"]')).toHaveAttribute("data-state", "met");
  await open.click();
  await play.click();
  await expect(dialog).toContainText("103 BPM", { timeout: 30000 });
  expect((await audit(page)).seconds).toBeCloseTo((4 * 240) / 103, 4);
  await setCode(page, "RC1", `setcpm((50+6)/2)\n${code}`);
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Pulse · 112 BPM" })).toBeVisible();
  await open.click();
  await play.click();
  await expect(dialog).toContainText("112 BPM", { timeout: 30000 });
  expect((await audit(page)).seconds).toBeCloseTo((4 * 240) / 112, 4);
  await page.keyboard.press("ControlOrMeta+.");
  await expect(play).toBeEnabled();
  await expect(dialog).not.toContainText("Whisper");
});

test("C0 cancels a held render, then hears the draft on a clean retry", async ({ page }) => {
  const { open, dialog, play } = await start(page, "C0");
  let resume = () => {};
  const wait = new Promise<void>((resolve) => {
    resume = resolve;
  });
  const url = "**/offline-render.html";
  await page.route(
    url,
    async (r) => {
      await wait;
      await r.continue();
    },
    { times: 1 },
  );
  await open.click();
  await play.click();
  await expect(page.locator("iframe[data-oak-offline]")).toHaveCount(1);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  resume();
  await expect(page.locator("iframe[data-oak-offline]")).toHaveCount(0);
  await expect(play).toBeEnabled();
  await play.click();
  await expect(dialog).toContainText("100 BPM", { timeout: 30000 });
  expect((await audit(page)).seconds).toBeCloseTo(9.6, 4);
  expect(await page.evaluate(() => (globalThis as unknown as SoundPage).starts.length)).toBe(1);
  await dialog.getByRole("button", { name: "Stop" }).click();
  await expect(dialog).not.toContainText("Did your clap");
});
