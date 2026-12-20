import { expect, test } from "@playwright/test";
import type { EditorHandle, OakStrudel } from "../src/types.ts";
import { openPage } from "./helpers.ts";

type TestPage = Window & {
  __oak: {
    oak: OakStrudel;
    mountImperative(id: string, code: string): EditorHandle;
    maxLevel(ms: number): Promise<{ rms: number }>;
  };
};

test("preparing a comparison keeps the clock and notes of the editor that still plays", async ({ page }) => {
  const errors = await openPage(page);
  const result = await page.evaluate(async () => {
    const { oak, mountImperative, maxLevel } = (window as unknown as TestPage).__oak;
    const editor = mountImperative("oak_transport_0_", 'mel: note("c4 e4").s("triangle")');
    const player = oak.createPatternPlayer();
    try {
      await editor.play();
      const loaded = await player.load('bass: note("g2").s("sine")', { bars: 1, cps: 1 });
      const during = oak.transport.get();
      const tracks = oak.transport.haps(0, 1).map((h) => h.track);
      const level = await maxLevel(450);
      await player.play();
      return { loaded: loaded.ok, during, tracks, level, after: oak.transport.get(), editor: editor.playing };
    } finally {
      player.dispose();
      editor.dispose();
    }
  });
  expect(result.loaded).toBe(true);
  expect(result.level.rms).toBeGreaterThan(0.01);
  expect(result.during).toMatchObject({ playing: true, activeEditorId: "oak_transport_0_", cps: 0.5 });
  expect(result.tracks).toEqual(["mel", "mel"]);
  expect(result.after).toMatchObject({ playing: true, cps: 1 });
  expect(result.editor).toBe(false);
  expect(errors).toEqual([]);
});

test("a section loop waits at its first beat during the scheduler's lead-in", async ({ page }) => {
  const errors = await openPage(page);
  const position = await page.evaluate(async () => {
    const { oak } = (window as unknown as TestPage).__oak;
    const player = oak.createPatternPlayer();
    try {
      await player.load('mel: note("<c4 d4 e4 f4>").s("triangle")', { bars: 4, cps: 0.5 });
      player.setLoop({ fromBar: 2, bars: 2 });
      await player.play();
      return player.position();
    } finally {
      player.dispose();
    }
  });
  expect(position).toBeGreaterThanOrEqual(2);
  expect(position).toBeLessThan(2.1);
  expect(errors).toEqual([]);
});

test("an editor stopped during sample loading stays silent and plays again on request", async ({ page }) => {
  const errors = await openPage(page);
  let stopped = false;
  await page.route("**/sounds/**", async (route) => {
    if (!stopped) {
      stopped = true;
      await page.evaluate(() => (window as unknown as TestPage).__oak.oak.editors.get("oak_warm_0_")?.stop());
    }
    await route.continue();
  });
  const result = await page.evaluate(async () => {
    const { oak, mountImperative, maxLevel } = (window as unknown as TestPage).__oak;
    const editor = mountImperative("oak_warm_0_", 'mel: note("c4 e4").s("piano")');
    try {
      await editor.play();
      const after = { active: oak.coordinator.get().activeId, playing: editor.playing };
      const quiet = await maxLevel(400);
      await editor.play();
      return { after, quiet, replay: editor.playing, loud: await maxLevel(400) };
    } finally {
      editor.dispose();
    }
  });
  expect(stopped).toBe(true);
  expect(result.after).toEqual({ active: null, playing: false });
  expect(result.quiet.rms).toBeLessThan(0.001);
  expect(result.replay).toBe(true);
  expect(result.loud.rms).toBeGreaterThan(0.01);
  expect(errors).toEqual([]);
});

test("panic cancels both queued editor and pattern starts before they own the speakers", async ({ page }) => {
  const errors = await openPage(page);
  const result = await page.evaluate(async () => {
    const { oak, mountImperative } = (window as unknown as TestPage).__oak;
    const editor = mountImperative("oak_panic_0_", 'note("c4").s("triangle")');
    const player = oak.createPatternPlayer();
    try {
      await player.load('note("a3").s("sine")', { bars: 1, cps: 1 });
      const starting = player.play();
      oak.stopAll();
      await starting;
      const pattern = player.playing;
      const queued = editor.play();
      oak.stopAll();
      await queued;
      const stopped = { pattern, editor: editor.playing, active: oak.coordinator.get().activeId };
      await player.play();
      return { stopped, replay: player.playing };
    } finally {
      editor.dispose();
      player.dispose();
    }
  });
  expect(result.stopped).toEqual({ pattern: false, editor: false, active: null });
  expect(result.replay).toBe(true);
  expect(errors).toEqual([]);
});
