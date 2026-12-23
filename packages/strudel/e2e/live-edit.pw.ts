import { expect, test } from "@playwright/test";
import type {} from "./offline-test.ts";

test.beforeEach(async ({ page }) => {
  await page.goto("/offline-test.html");
  await page.waitForFunction(() => window.__offline !== undefined);
});
test.afterEach(async ({ page }) => {
  await page.evaluate(() => window.__offline?.dispose());
});

test("quantized replacement changes notes and tempo on one downbeat without stopping", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { seed, oak, capture, ctx } = window.__offline;
    const source = 'setcpm(240/4)\nmel: note("c4*4").s("triangle").clip(.2).release(.03)';
    const editor = await seed(source);
    await editor.play();
    const changes: string[] = [];
    const off = oak.coordinator.subscribe((s) => changes.push(s.kind ?? "none"));
    const recording = capture(0, 3);
    await new Promise((resolve) => setTimeout(resolve, 200));
    editor.setCode(source.replace("c4", "d4"));
    const superseded = await editor.evaluate({ nextBar: true });
    editor.setCode(source.replace("c4", "g4").replace("240", "180"));
    const next = await editor.evaluate({ nextBar: true });
    const oldTempo = oak.transport.cps();
    editor.setCode(source.replace("c4", "h4"));
    const invalid = await editor.evaluate({ nextBar: true });
    const notes = editor.queryHaps(0, 2).map((h) => h.value.note);
    const { left } = await recording;
    let last = -1;
    const hits: number[] = [];
    for (let i = 0; i < left.length; i++)
      if (Math.abs(left[i] ?? 0) > 0.015) {
        const t = i / ctx.sampleRate;
        if (t - last > 0.055) hits.push(t);
        last = t;
      }
    const now = oak.transport.cps();
    off();
    return {
      hits,
      now,
      oldTempo,
      first: superseded.switchCycle,
      at: next.switchCycle,
      invalid: invalid.ok,
      notes,
      changes,
    };
  });
  expect(result).toMatchObject({
    oldTempo: 1,
    now: 0.75,
    first: 1,
    at: 1,
    invalid: false,
    notes: ["c4", "c4", "c4", "c4", "g4", "g4", "g4", "g4"],
    changes: [],
  });
  expect(result.hits).toHaveLength(10);
  for (const [i, time] of result.hits.entries())
    expect(Math.abs(time - (i < 4 ? i * 0.25 : 1 + (i - 4) / 3))).toBeLessThan(0.045);
});

test("an isolated phrase uses its constants and skips an unrelated broken track without taking the clock", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { seed, oak, ctx } = window.__offline;
    const editor = await seed('setcpm(120/4)\nmel: note("a3").s("sine").gain(0)');
    await editor.play();
    const before = oak.coordinator.get();
    const code =
      'const voice = "triangle"\nmel: note("d4 [e4 a4] f4*2")\n  .s(voice)\nbass: n("0").scale("C4:whatever")';
    editor.setCode(code);
    const from = code.indexOf("e4");
    let peak = 0;
    const t0 = ctx.currentTime;
    const sample = setInterval(() => {
      peak = Math.max(peak, oak.master.level().rms);
    }, 10);
    const error = await editor.audition?.hear({ range: { from, to: from + 5 }, bars: 1, cps: 0.5 });
    clearInterval(sample);
    const seconds = ctx.currentTime - t0;
    return {
      error,
      peak,
      seconds,
      still: before === oak.coordinator.get() && editor.playing,
      unchanged: editor.getCode() === code,
      old: editor.queryHaps(0, 1)[0]?.value.note,
    };
  });
  expect(result).toMatchObject({ error: "", still: true, unchanged: true, old: "a3" });
  expect(result.peak).toBeGreaterThan(0.005);
  expect(result.seconds).toBeGreaterThan(0.45);
  expect(result.seconds).toBeLessThan(1.6);
});

test("live gain sweeps, Escape, one undo, keyboard steps, tempo and locked code", async ({ page }) => {
  const source = 'setcpm(120/4)\nmel: note("c4*16").s("triangle").gain(0.5)';
  await page.evaluate(async (code) => {
    const e = await window.__offline.seed(code);
    await e.play();
  }, source);
  const peak = () =>
    page.evaluate(async () => {
      const { oak } = window.__offline;
      let max = 0;
      for (let i = 0; i < 18; i++) {
        await new Promise((r) => setTimeout(r, 15));
        max = Math.max(max, oak.master.level().rms);
      }
      return max;
    });
  const drag = async (text: string, dx: number) => {
    const box = await page.locator(".oak-dial").filter({ hasText: text }).first().boundingBox();
    if (!box) throw Error("No number to drag");
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.keyboard.down("Alt");
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y, { steps: 10 });
  };
  const end = async () => {
    await page.mouse.up();
    await page.keyboard.up("Alt");
  };
  const state = () =>
    page.evaluate(() => {
      const { editor, oak } = window.__offline;
      return {
        gain: editor?.queryHaps(0, 1)[0]?.value.gain,
        code: editor?.getCode(),
        tempo: oak.transport.get().bpm,
      };
    });
  expect(await peak()).toBeGreaterThan(0.005);
  await drag("0.5", -102);
  await expect(page.locator(".oak-dial-tip")).toHaveText("gain 0");
  await page.waitForTimeout(460);
  expect(await peak()).toBeLessThan(0.003);
  await page.keyboard.press("Escape");
  await end();
  await expect(page.locator(".oak-dial-tip")).toHaveCount(0);
  expect((await state()).code).toBe(source);
  // Attacks already in Web Audio's lookahead still carry the zero gain.
  await expect.poll(peak, { timeout: 1200 }).toBeGreaterThan(0.005);
  await drag("0.5", 40);
  await end();
  await expect.poll(state).toMatchObject({ gain: 0.7 });
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(state).toMatchObject({ gain: 0.5, code: source });
  await drag("120", 40);
  expect((await state()).tempo).toBe(140);
  await end();
  await page.keyboard.press("Alt+ArrowUp");
  await expect.poll(state).toMatchObject({ tempo: 141, code: source.replace("120", "141") });
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(state).toMatchObject({ tempo: 120, code: source });
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect.poll(state).toMatchObject({ tempo: 141, code: source.replace("120", "141") });
  await page.evaluate(() => window.__offline.editor?.setEditable({ editable: [{ from: 7, to: 10 }] }));
  await expect(page.locator(".oak-dial")).toHaveCount(1);
  await expect(page.locator(".oak-dial")).toHaveText("141");
});

test("practice speed scales the current bar until the queued tempo takes over", async ({ page }) => {
  const rates = await page.evaluate(async () => {
    const { seed, oak } = window.__offline;
    const source = 'setcpm(240/4)\nmel: note("c4*4").s("triangle")';
    const e = await seed(source);
    await e.play();
    e.setCode(source.replace("240", "120"));
    await e.evaluate({ nextBar: true });
    e.setCpsScale(0.8);
    const before = oak.transport.cps();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return [before, oak.transport.cps()];
  });
  expect(rates).toEqual([0.8, 0.4]);
});

test("a cold piano preview waits for its own note and can be cancelled during download", async ({ page }) => {
  const code = 'mel: note("c4 e4").s("piano")';
  await page.evaluate(async (code) => {
    await window.__offline.seed(code);
  }, code);
  let downloads = 0;
  await page.route("**/sounds/**", async (route) => {
    if (++downloads === 1) await page.evaluate(() => window.__offline.editor?.audition?.stop());
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.continue();
  });
  const result = await page.evaluate(async () => {
    const { editor, oak } = window.__offline;
    const listen = async (note: string) => {
      if (!editor?.audition) throw Error("No preview");
      const from = editor.getCode().indexOf(note);
      let peak = 0;
      const timer = setInterval(() => {
        peak = Math.max(peak, oak.master.level().rms);
      }, 10);
      const error = await editor.audition.hear({ range: { from, to: from }, cps: 0.5, bars: 1, atom: true });
      await new Promise((resolve) => setTimeout(resolve, 100));
      clearInterval(timer);
      return { peak, error };
    };
    return [await listen("c4"), await listen("e4")] as const;
  });
  expect(downloads).toBe(2);
  expect(result[0].peak).toBeLessThan(0.001);
  expect(result[1].error).toBe("");
  expect(result[1].peak).toBeGreaterThan(0.005);
});

test("a scale step moves without moving its line, timing, samples or locked pitches", async ({ page }) => {
  const code =
    'setcpm(100/4)\nmel: n("-1 [2 3]*2 ~ 4").fast(2).scale("C4:minor:pentatonic")\nkit: n("0 1").s("bd")';
  await page.evaluate(async (code) => {
    await window.__offline.seed(code);
  }, code);
  const select = async (text: string, length = text.length) => {
    await page.evaluate(
      ([text, length]) => {
        const e = window.__offline.editor;
        if (!e) throw Error("no editor");
        const from = e.getCode().indexOf(text);
        if (from < 0) throw Error(`missing ${text}`);
        e.focusRanges([{ from, to: from + length }]);
        e.view.focus();
      },
      [text, length] as const,
    );
  };
  const doc = () => page.evaluate(() => window.__offline.editor?.getCode());
  await select("-1 [2 3]*2 ~ 4");
  await page.keyboard.press("Alt+ArrowUp");
  expect(await doc()).toBe(code.replace("-1 [2 3]*2 ~ 4", "0 [3 4]*2 ~ 5"));
  await page.keyboard.press("Alt+Shift+ArrowDown");
  expect(await doc()).toBe(code.replace("-1 [2 3]*2 ~ 4", "-5 [-2 -1]*2 ~ 0"));
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+z");
  await select("2 ~", 0);
  await page.keyboard.press("Alt+ArrowUp");
  await select("0 1", 0);
  await page.keyboard.press("Alt+ArrowUp");
  expect(await doc()).toBe(code);
  const from = code.indexOf("-1");
  await page.evaluate(
    (from) => window.__offline.editor?.setEditable({ editable: [{ from, to: from + 2 }] }),
    from,
  );
  await select("-1 [2 3]");
  await page.keyboard.press("Alt+ArrowDown");
  expect(await doc()).toBe(code);
  await expect(page.locator(".oak-locked-edit")).toBeVisible();
  await page.keyboard.press("Escape");
  await select("-1");
  await page.keyboard.press("Alt+ArrowUp");
  expect(await doc()).toBe(code.replace("-1", "0"));
});

test("a queued pitch never lights against the old sound, even at identical offsets", async ({ page }) => {
  const code = 'setcpm(120/4)\nmel: note("c4*8").s("triangle")';
  await page.evaluate(async (code) => {
    const e = await window.__offline.seed(code);
    await e.play();
  }, code);
  const lit = page.locator('.cm-content span[style*="outline"]');
  await expect(lit.filter({ hasText: "c4" })).toHaveCount(1);
  const result = await page.evaluate(async () => {
    const { editor: e, oak } = window.__offline;
    if (!e) throw Error("No editor");
    e.setCode(e.getCode().replace("c4", "g4"));
    const change = await e.evaluate({ nextBar: true });
    const frames: string[] = [];
    const until = (change.switchCycle ?? 0) - 0.025;
    while (oak.transport.audibleCycle() < until && frames.length < 240) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      frames.push(
        [...document.querySelectorAll('.cm-content span[style*="outline"]')]
          .map((el) => el.textContent)
          .join(" "),
      );
    }
    return frames;
  });
  expect(result.length).toBeGreaterThan(0);
  expect(result.filter((s) => s.includes("g4"))).toEqual([]);
  await expect(lit.filter({ hasText: "g4" })).toHaveCount(1);
});

test("preview cancellation fades sustained sound without stopping or changing the backing track", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { seed, oak } = window.__offline;
    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const code = 'mel: note("f4").s("triangle").release(2).room(.2)';
    const e = await seed('bass: note("c2*8").s("sine").gain(.04)');
    await e.play();
    const owner = oak.coordinator.get();
    const peak = async () => {
      let rms = 0;
      for (let i = 0; i < 14; i++) {
        await sleep(15);
        rms = Math.max(rms, oak.master.level().rms);
      }
      return rms;
    };
    await sleep(250);
    const baseline = await peak();
    e.setCode(code);
    const from = code.indexOf("f4");
    const pending = e.audition?.hear({
      range: { from, to: from + 2 },
      replacement: "g4",
      atom: true,
      cps: 0.5,
      bars: 1,
    });
    const together = await peak();
    e.audition?.stop();
    await pending;
    await sleep(65);
    const after = await peak();
    return {
      baseline,
      together,
      after,
      same: oak.coordinator.get() === owner && e.playing,
      code: e.getCode() === code,
    };
  });
  expect(result).toMatchObject({ same: true, code: true });
  expect(result.baseline).toBeGreaterThan(0.0001);
  expect(result.together).toBeGreaterThan(result.baseline * 4);
  expect(result.after).toBeGreaterThan(result.baseline * 0.5);
  expect(result.after).toBeLessThan(result.baseline * 1.5);
});
