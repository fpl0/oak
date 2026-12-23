import { expect, test } from "@playwright/test";
import type {} from "./offline-test.ts";

test.beforeEach(async ({ page }) => {
  await page.goto("/offline-test.html");
  await page.waitForFunction(() => window.__offline !== undefined);
});
test.afterEach(async ({ page }) => {
  await page.evaluate(() => window.__offline?.dispose());
});

test("Tab completes a pattern, dot opens methods, and Return preserves existing arguments", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 650 });
  await page.evaluate(async () => {
    const e = await window.__offline.seed("mel: ");
    e.focusRanges([{ from: 5, to: 5 }]);
    e.view.focus();
  });
  const doc = page.locator(".cm-content");
  await page.keyboard.type("no");
  const selected = page.getByRole("option", { selected: true });
  await expect(selected).toContainText("note");
  await expect(page.locator(".cm-completionInfo")).toContainText("pitch");
  await page.keyboard.press("Tab");
  await page.keyboard.type("c4 e4");
  await expect(doc).toHaveText('mel: note("c4 e4")');
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type(".");
  await expect(selected.locator(".cm-completionLabel")).toHaveText("s");
  const info = page.locator(".cm-completionInfo");
  await expect
    .poll(async () => {
      const a = await page.getByRole("listbox").boundingBox(),
        b = await info.boundingBox();
      return !!a && !!b && b.y >= a.y + a.height - 1 && b.x + b.width <= 390;
    })
    .toBe(true);
  await page.keyboard.type("gai");
  await expect(selected).toContainText("gain");
  await page.keyboard.press("Enter");
  await page.keyboard.type("0.4");
  await expect(doc).toHaveText('mel: note("c4 e4").gain(0.4)');
  await page.evaluate(() => {
    const e = window.__offline.editor;
    e?.setCode('mel: notee("c4")');
    e?.focusRanges([{ from: 7, to: 7 }]);
    e?.view.focus();
  });
  await page.keyboard.press("Control+Space");
  await expect(selected).toContainText("note");
  await page.keyboard.press("Enter");
  await expect(doc).toHaveText('mel: note("c4")');
});

test("pitch commands work on one note, a bracketed phrase and editable ranges with single-step undo", async ({
  page,
}) => {
  const code = 'mel: note("c4 [e4 g4]*2 ~ bb4").s("piano")';
  await page.evaluate(async (code) => {
    const e = await window.__offline.seed(code);
    e.focusRanges([{ from: 12, to: 12 }]);
    e.view.focus();
  }, code);
  const doc = page.locator(".cm-content");
  await page.keyboard.press("Alt+ArrowUp");
  await expect(doc).toHaveText(code.replace("c4", "c#4"));
  await page.keyboard.press("ControlOrMeta+z");
  await expect(doc).toHaveText(code);
  await page.evaluate(() => window.__offline.editor?.focusRanges([{ from: 11, to: 21 }]));
  await page.keyboard.press("Alt+Shift+ArrowDown");
  await expect(doc).toHaveText(code.replace("c4 [e4 g4]", "c3 [e3 g3]"));
  await page.keyboard.press("Alt+ArrowUp");
  await expect(doc).toHaveText(code.replace("c4 [e4 g4]", "c#3 [f3 g#3]"));
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(doc).toHaveText(code);
  await page.evaluate(() => {
    const e = window.__offline.editor;
    e?.setEditable({ editable: [{ from: 11, to: 13 }] });
    e?.focusRanges([{ from: 11, to: 21 }]);
  });
  await page.keyboard.press("Alt+ArrowUp");
  await expect(doc).toHaveText(code);
  await expect(page.locator(".oak-locked-edit")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.__offline.editor?.focusRanges([{ from: 11, to: 13 }]));
  await page.keyboard.press("Alt+ArrowUp");
  await expect(doc).toHaveText(code.replace("c4", "c#4"));
});

test("one scheduler plays matching bars at practice speed, with no extra attack between sides", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { seed, oak, capture, ctx } = window.__offline;
    const a = 'setcpm(240/4)\nmel: note("<[c4*4] [d4*4]>").s("triangle").clip(0.32).release(0.04)';
    const b = a.replace("c4", "g4").replace("d4", "a4").replace("240", "110");
    const e = await seed(a);
    e.setCpsScale(0.5);
    const draft = await e.evaluate({ autostart: false, audition: true });
    const p = oak.createPatternPlayer();
    p.setRate(0.5);
    const out = await p.load(b, {
      bars: 2,
      cps: draft.cps ?? 0,
      alternateWith: e,
      lint: e.recordingSource().lint,
    });
    if (!out.ok) throw new Error(JSON.stringify(out.diagnostics));
    await p.play();
    const bpm = oak.transport.get().bpm;
    const notes = oak.transport
      .haps(0, 5)
      .filter((h) => Number.isInteger(h.begin))
      .map((h) => h.value.note);
    const { left } = await capture(0, 4);
    p.stop();
    p.dispose();
    const hits: number[] = [];
    let last = -Infinity;
    for (let i = 0; i < left.length; i++) {
      if (Math.abs(left[i] ?? 0) <= 0.02) continue;
      if (i - last > ctx.sampleRate * 0.055) hits.push(i / ctx.sampleRate);
      last = i;
    }
    return {
      hits,
      bpm,
      notes,
      unchanged: e.getCode() === a,
      editor: e.queryHaps(0, 2).map((h) => h.value.note),
      stopped: !oak.transport.get().playing,
    };
  });
  expect(result.notes).toEqual(["c4", "g4", "d4", "a4", "c4"]);
  expect(result.bpm).toBe(120);
  expect(result.unchanged).toBe(true);
  expect(new Set(result.editor)).toEqual(new Set(["c4", "d4"]));
  expect(result.stopped).toBe(true);
  expect(result.hits).toHaveLength(16);
  for (const [i, t] of result.hits.entries())
    expect(Math.abs(t - (result.hits[0] ?? 0) - i / 2)).toBeLessThan(0.035);
});

test("rapid Tab completes a call, pairs mini groups, and exits only its generated punctuation", async ({
  page,
}) => {
  await page.evaluate(async () => {
    const e = await window.__offline.seed("mel: ");
    e.focusRanges([{ from: 5, to: 5 }]);
    e.view.focus();
  });
  const doc = page.locator(".cm-content");
  await page.keyboard.type("no");
  await page.keyboard.press("Tab");
  await expect(doc).toHaveText('mel: note("")');
  await page.keyboard.type("c4 [");
  await expect(doc).toHaveText('mel: note("c4 []")');
  await expect(doc.locator(".oak-mini-pair")).toHaveCount(2);
  await page.keyboard.type("e4 g4]*2 ~ a4");
  await expect(doc.locator(".oak-mini-op")).toHaveText("*2");
  await expect(doc.locator(".oak-mini-rest")).toHaveText("~");
  await page.keyboard.press("Tab");
  await expect(doc).toBeFocused();
  await page.keyboard.type(".gai");
  await page.keyboard.press("Tab");
  await page.keyboard.type(".45)");
  await expect(doc).toHaveText('mel: note("c4 [e4 g4]*2 ~ a4").gain(.45)');
  await page.keyboard.press("Tab");
  await expect(doc).not.toBeFocused();
});

test("typing the closing quote and parenthesis after a suggestion never doubles them", async ({ page }) => {
  await page.evaluate(async () => {
    const e = await window.__offline.seed("mel: ");
    e.focusRanges([{ from: 5, to: 5 }]);
    e.view.focus();
  });
  const doc = page.locator(".cm-content");
  await page.keyboard.type("no");
  await expect(page.getByRole("option", { selected: true })).toContainText("note");
  await page.keyboard.press("Enter");
  await page.keyboard.type('c4 <e4 g4>")');
  await expect(doc).toHaveText('mel: note("c4 <e4 g4>")');
  await page.keyboard.type('.s("piano") // [~]*2');
  await expect(doc.locator(".oak-mini-bracket")).toHaveCount(2);
  await expect(doc.locator(".oak-mini-op, .oak-mini-rest")).toHaveCount(0);
  await expect(doc).toHaveText('mel: note("c4 <e4 g4>").s("piano") // [~]*2');
});

test("undo separates accepting a completion from typing its argument", async ({ page }) => {
  await page.evaluate(async () => {
    const e = await window.__offline.seed('s("bd").');
    e.focusRanges([{ from: 8, to: 8 }]);
    e.view.focus();
  });
  const doc = page.locator(".cm-content");
  await page.keyboard.type("gai");
  await page.keyboard.press("Tab");
  await page.keyboard.type(".45");
  await expect(doc).toHaveText('s("bd").gain(.45)');
  await page.keyboard.press("ControlOrMeta+z");
  await expect(doc).toHaveText('s("bd").gain()');
  await page.keyboard.press("ControlOrMeta+z");
  await expect(doc).toHaveText('s("bd").gai');
});
