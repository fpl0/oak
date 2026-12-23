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

test("a later exclusive plan wins even while the older editor waits for its piano sample", async ({
  page,
}) => {
  const errors = await openPage(page);
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requested = false;
  await page.route("**/sounds/**", async (route) => {
    if (!requested) {
      requested = true;
      await page.evaluate(() => {
        const { oak } = (window as unknown as TestPage).__oak;
        oak.playEvents({
          events: [{ at: 0, dur: 2, value: { s: "sine", note: "a3" } }],
          preload: [],
          durationSec: 2,
        });
      });
    }
    await held;
    await route.continue();
  });
  try {
    const result = await page.evaluate(async () => {
      const { oak, mountImperative } = (window as unknown as TestPage).__oak;
      const e = mountImperative("oak_claim_0_", 'mel: note("c4").s("piano")');
      await e.play();
      const state = { playing: e.playing, owner: oak.coordinator.get().kind };
      e.dispose();
      return state;
    });
    expect(requested).toBe(true);
    expect(result).toEqual({ playing: false, owner: "plan" });
  } finally {
    release();
  }
  expect(errors).toEqual([]);
});

test("event inspection uses the playback rate for tempo-sensitive sample speeds", async ({ page }) => {
  await openPage(page);
  const result = await page.evaluate(async () => {
    const { oak, mountImperative } = (window as unknown as TestPage).__oak;
    const e = mountImperative("oak_speed_0_", 'setcpm(90/4)\ndrums: s("brk").loopAt(1)');
    await e.evaluate({ autostart: false });
    const full = e.queryHaps(0, 1)[0]?.value.speed;
    e.setCpsScale(0.5);
    const half = oak.transport.haps(0, 1)[0]?.value.speed;
    e.dispose();
    return { full, half };
  });
  expect(result.full).toBeCloseTo(0.375);
  expect(result.half).toBeCloseTo(0.1875);
});

test("a cold one-shot starts after decode and shares one retry with a concurrent piano request", async ({
  page,
}) => {
  await openPage(page);
  const files: string[] = [];
  await page.route("**/sounds/**", async (route) => {
    files.push(route.request().url());
    if (files.length === 1) return route.abort();
    await new Promise((resolve) => setTimeout(resolve, 320));
    return route.continue();
  });
  const result = await page.evaluate(async () => {
    const { oak, maxLevel } = (window as unknown as TestPage).__oak;
    await oak.unlock();
    const start = oak.ctx.currentTime;
    const h = oak.playEvents({
      events: [{ at: 0, dur: 0.14, value: { s: "piano", note: "c4" } }],
      preload: ["piano"],
      durationSec: 0.14,
    });
    const [report, level] = await Promise.all([
      oak.preload({ sounds: [{ s: "piano", notes: ["c4"] }] }),
      maxLevel(850),
      h.done,
    ]);
    return { report, level, lead: h.startTime - start, interrupted: h.interrupted };
  });
  expect(files).toHaveLength(2);
  expect(new Set(files).size).toBe(1);
  expect(result.report.missing).toEqual([]);
  expect(result.interrupted).toBe(false);
  expect(result.lead).toBeGreaterThan(0.3);
  expect(result.level.rms).toBeGreaterThan(0.005);
});

test("a failed edit keeps the audible pattern and tempo and the same pitch can recover on Run", async ({
  page,
}) => {
  await openPage(page);
  let requests = 0;
  await page.route("**/sounds/**", async (route) => {
    requests++;
    if (requests === 1) return route.fulfill({ status: 503, body: "unavailable" });
    if (requests === 2) return route.fulfill({ status: 200, body: "invalid audio" });
    return route.continue();
  });
  const result = await page.evaluate(async () => {
    const { oak, mountImperative, maxLevel } = (window as unknown as TestPage).__oak;
    const e = mountImperative("oak_retry_0_", 'setcpm(30)\nmel: note("e4*4").s("triangle")');
    try {
      await e.play();
      e.setCode('setcpm(60)\nmel: note("c4*4").s("piano")');
      const failed = await e.evaluate({ nextBar: true });
      const previous = {
        playing: e.playing,
        cps: oak.transport.get().cps,
        s: oak.transport.haps(0, 1)[0]?.value.s,
      };
      const oldSound = await maxLevel(500);
      const retry = await e.play();
      return {
        failed: failed.ok,
        message: failed.diagnostics[0]?.message,
        previous,
        oldSound,
        retry: retry.ok,
        s: oak.transport.haps(0, 1)[0]?.value.s,
        cps: oak.transport.get().cps,
      };
    } finally {
      e.dispose();
    }
  });
  expect(result.failed).toBe(false);
  expect(result.message).toMatch(/load piano.*retry/i);
  expect(result.previous).toEqual({ playing: true, cps: 0.5, s: "triangle" });
  expect(result.oldSound.rms).toBeGreaterThan(0.005);
  expect(result.retry).toBe(true);
  expect(result.s).toBe("piano");
  expect(result.cps).toBe(1);
  expect(requests).toBe(3);
});
