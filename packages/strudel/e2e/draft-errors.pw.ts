import { expect, test } from "@playwright/test";
import type {} from "./offline-test.ts";

test.beforeEach(async ({ page }) => {
  await page.goto("/offline-test.html");
  await page.waitForFunction(() => window.__offline !== undefined);
});

test.afterEach(async ({ page }) => {
  await page.evaluate(() => window.__offline?.dispose());
});

test("clearing every line gives a useful message and the next Play still works", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { seed, oak } = window.__offline;
    const code = 'setcpm(112/4)\nmel: note("c4 e4").s("piano")';
    const editor = await seed(code);
    editor.setCode("");
    const empty = await editor.play();
    const player = oak.createPatternPlayer();
    const preview = await player.load("", { bars: 1, cps: 1, lint: editor.recordingSource().lint });
    player.dispose();
    const draft = editor.getCode();
    editor.setCode(code);
    const corrected = await editor.play();
    return {
      draft,
      empty: empty.ok,
      preview: preview.ok,
      message: empty.diagnostics.find((d) => d.severity === "error")?.message,
      playing: corrected.ok && editor.playing,
    };
  });
  expect(result).toMatchObject({ draft: "", empty: false, preview: false, playing: true });
  expect(result.message).toMatch(/empty|add a/i);
});

test("editing during Play never swaps in a different pattern from the one checked", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { seed } = window.__offline;
    const first = 'setcpm(100/4)\nmel: note("c4").s("sine")';
    const next = 'setcpm(100/4)\nmel: note("f4").s("sine")';
    const editor = await seed(first);
    const pending = editor.play();
    // Let evaluation enter its wait for the audio context.
    await Promise.resolve();
    editor.setCode(next);
    const heard = await pending;
    const pitch = editor.queryHaps(0, 1)[0]?.value.note;
    const revised = await editor.play();
    return {
      first: heard.ok && heard.code === first,
      pitch,
      revised: revised.ok && revised.code === next,
      revisedPitch: editor.queryHaps(0, 1)[0]?.value.note,
    };
  });
  expect(result).toEqual({ first: true, pitch: "c4", revised: true, revisedPitch: "f4" });
});

test("a misspelled pitch is marked before playback and export, then a repaired line plays", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { seed, oak, renderPiece } = window.__offline;
    const code = 'setcpm(108/4)\nmel: note("c4 h4 [g4 bb4] 60").s("piano")\n// h4';
    const editor = await seed(code);
    const broken = await editor.play();
    const error = broken.diagnostics.find((d) => d.severity === "error");
    const player = oak.createPatternPlayer();
    const preview = await player.load(code, { bars: 1, cps: 1 });
    player.dispose();
    const failure = await renderPiece({ code, loopBars: 1 }).then(
      () => null,
      (error) => ({ code: error.code, message: error.message }),
    );
    editor.setCode(code.replace("h4", "f#4"));
    const corrected = await editor.play();
    return {
      played: broken.ok,
      preview: preview.ok,
      error,
      expected: code.indexOf("h4"),
      failure,
      repaired: corrected.ok && editor.playing,
      events: editor.queryHaps(0, 1).length,
    };
  });
  expect(result.played).toBe(false);
  expect(result.preview).toBe(false);
  expect(result.error).toMatchObject({ line: 2, range: { from: result.expected, to: result.expected + 2 } });
  expect(result.error?.message).toContain("h4");
  expect(result.error?.message).toContain("A to G");
  expect(result.failure).toMatchObject({ code: "evaluation", message: result.error?.message });
  expect(result.repaired).toBe(true);
  expect(result.events).toBe(5);
});

test("failed stacked edits leave the good take playing, reject preview and export, then recover", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { seed, oak, renderPiece } = window.__offline;
    const good = 'setcpm(112/4)\nmel: note("a4").s("sine")';
    const bad = 'setcpm(84/4)\nmel: note("c4").s("sine")\nbass: note("e3").scaleTranspose(1).s("sine")';
    const editor = await seed(good);
    await editor.play();
    editor.setCode(bad);
    const first = await editor.play();
    const again = await editor.play();
    const error = first.diagnostics.find((d) => d.severity === "error");
    const kept = {
      playing: editor.playing,
      bpm: oak.transport.get().bpm,
      notes: editor.queryHaps(0, 1).map((h) => h.value.note),
      draft: editor.getCode() === bad,
    };
    const player = oak.createPatternPlayer();
    const preview = await player.load(bad, { bars: 1, lint: editor.recordingSource().lint });
    const badScale = 'mel: n("0").scale("C4:notascale")';
    const tonal = await player.load(badScale, {
      bars: 1,
      lint: editor.recordingSource().lint,
    });
    const scaleError = tonal.diagnostics.find((d) => d.severity === "error");
    player.dispose();
    const failure = await renderPiece({ code: bad, loopBars: 1 }).then(
      () => null,
      (e) => ({ code: e.code, message: e.message }),
    );
    editor.setCode(bad.replace("scaleTranspose", "transpose"));
    const fixed = await editor.play();
    const notes = editor.queryHaps(0, 1).length;
    editor.setCode("silence");
    const rest = await editor.evaluate({ autostart: false });
    return {
      ok: [first.ok, again.ok, preview.ok, tonal.ok, fixed.ok, rest.ok],
      kept,
      failure,
      notes,
      error,
      marked: error && bad.slice(error.range.from, error.range.to),
      scale: scaleError && badScale.slice(scaleError.range.from, scaleError.range.to),
    };
  });
  expect(result.ok).toEqual([false, false, false, false, true, true]);
  expect(result.kept).toEqual({ playing: true, bpm: 112, notes: ["a4"], draft: true });
  expect(result.marked).toBe("scaleTranspose");
  expect(result.scale).toBe("C4:notascale");
  expect(result.error?.line).toBe(3);
  expect(result.failure).toEqual({ code: "evaluation", message: result.error?.message });
  expect(result.notes).toBe(2);
});
