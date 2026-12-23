// The editor's tempo inside a walkthrough (spec docs/superpowers/specs/2026-11-26-walkthroughs-design.md §5.4, "sound
// like the video"; Task 14a review I1): an editor whose sketch says 90 BPM plays a step at her helper's
// `setCpm(140 / 4)` while the walkthrough's scope is active, a step's own `setcpm` wins and stays, and after leaving
// the same editor is back at the sketch's 90 BPM. The scope is entered on the page as the walkthrough page enters it
// (`enterWalkthroughScope`, after Oak's prebake), with an Oak-written helper shaped like a creator's prebake.
//
// Run alone (ports moved with a shift; never the standard ones while other stacks run):
//   OAK_E2E_SHIFT=800 bun x playwright test -c packages/strudel/e2e/playwright.config.ts \
//     packages/strudel/e2e/walkthrough-tempo.pw.ts --project autoplay
import { expect, test } from "@playwright/test";
import { openPage } from "./helpers.ts";

type W = Window & {
  // biome-ignore lint/suspicious/noExplicitAny: the test API is driven untyped from page.evaluate
  __oak: any;
  __leave?: () => void;
};

const HELPER = "samples('http://localhost:5432')\nsetCpm(140 / 4)\n$: s(\"white\").clip(0).gain(0)\n";
const STEP = '$: n("0 2 4").scale("g:minor").s("sawtooth")';

test("inside a walkthrough an editor runs at her tempo, a step's setcpm wins, and leaving gives the sketch's back", async ({
  page,
}) => {
  const errors = await openPage(page);
  const result = await page.evaluate(
    async ([helper, step]) => {
      const w = window as unknown as W;
      const e = w.__oak.mountImperative("oak_wttempo_0_", step, {
        lessonCtx: { key: null, meter: "4/4", defaultBpm: 90, loopBars: 1 },
      });
      const run = async (code: string) => {
        e.setCode(code);
        const o = await e.evaluate({ autostart: false });
        if (!o.ok) throw new Error(JSON.stringify(o.diagnostics));
        return o.cps as number;
      };
      const before = await run(step);
      w.__leave = await w.__oak.enterWalkthroughScope({
        publicRoot: "/api/walkthroughs/wt.tempo/files/",
        sampleMaps: [],
        helperSource: helper,
        helperStubs: ["samples('http://localhost:5432')"],
      });
      const inside = await run(step);
      const ownLine = await run(`setcpm(120/4)\n${step}`);
      const afterOwnLine = await run(step);
      w.__leave?.();
      const after = await run(step);
      e.dispose();
      return { before, inside, ownLine, afterOwnLine, after };
    },
    [HELPER, STEP] as const,
  );
  console.log(`cps: ${JSON.stringify(result)}`);
  // 90 BPM in 4/4 is 90 / 4 / 60 cycles per second; hers is 140 / 4 / 60.
  expect(result.before).toBeCloseTo(90 / 4 / 60, 9);
  expect(result.inside).toBeCloseTo(140 / 4 / 60, 9);
  expect(result.ownLine).toBeCloseTo(120 / 4 / 60, 9);
  // As strudel.cc's scheduler keeps it: the step's last tempo stays until something sets another.
  expect(result.afterOwnLine).toBeCloseTo(120 / 4 / 60, 9);
  expect(result.after).toBeCloseTo(90 / 4 / 60, 9);
  expect(errors).toEqual([]);
});

test("practice rate never compounds across editor runs, hidden loops, or failed tempo changes", async ({
  page,
}) => {
  await openPage(page);
  const result = await page.evaluate(
    async ([helper, step]) => {
      const { oak, mountImperative, enterWalkthroughScope } = (window as unknown as W).__oak;
      const lessonCtx = { key: null, meter: "4/4", defaultBpm: 90, loopBars: 1 };
      const editor = mountImperative("oak_repeat_0_", step, { lessonCtx });
      const leave = await enterWalkthroughScope({
        publicRoot: "/api/walkthroughs/wt.tempo/files/",
        sampleMaps: [],
        helperSource: helper,
        helperStubs: ["samples('http://localhost:5432')"],
      });
      editor.setCpsScale(0.5);
      const rates = [];
      for (let i = 0; i < 3; i++) {
        const outcome = await editor.play();
        rates.push([Math.round(outcome.cps * 240), oak.transport.get().bpm]);
        editor.stop();
      }
      editor.setCode('setcpm(60/4)\nnote("h4")');
      const invalid = await editor.play();
      const player = oak.createPatternPlayer();
      player.setRate(0.5);
      const loop = await player.load(step, { bars: 1, cps: 0, lessonCtx, loop: { fromBar: 0, bars: 1 } });
      editor.setCode(step);
      editor.setCpsScale(1);
      const normal = await editor.play();
      editor.stop();
      leave();
      const after = await editor.evaluate({ autostart: false });
      player.dispose();
      editor.dispose();
      return {
        rates,
        invalid: invalid.ok,
        loop: Math.round(loop.cps * 240),
        normal: Math.round(normal.cps * 240),
        after: Math.round(after.cps * 240),
      };
    },
    [HELPER, STEP] as const,
  );
  expect(result).toEqual({
    rates: [
      [140, 70],
      [140, 70],
      [140, 70],
    ],
    invalid: false,
    loop: 70,
    normal: 140,
    after: 90,
  });
});
