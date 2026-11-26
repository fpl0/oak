// `walkthrough:check` in a real browser (spec docs/superpowers/specs/2026-11-26-walkthroughs-design.md §7, "nothing
// plays silent"): Oak's sample walkthrough `wt.sample`, written into a temp folder by its fixture, is rendered step by
// step offline inside its scope (8 cycles), and every sound each step plays is rendered alone through the audibility
// harness. Then two broken copies: step 2 plays an undeclared sound, and step 3's bass is at gain 0. Last, a copy with a
// helper and a sample map, so both renderers are seen to play inside the scope.
// The broken copies restate the step's sha256 and facts, so the only failure left is the one the render finds.
//
// Run alone (ports moved with a shift; never the standard ones while other stacks run):
//   OAK_E2E_SHIFT=600 bun x playwright test -c packages/strudel/e2e/playwright.config.ts \
//     packages/strudel/e2e/walkthrough-check.pw.ts --project autoplay
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { WalkthroughDef } from "@oak/content-kit";
import { expect, type Page, test } from "@playwright/test";
import { toolbox } from "../../../content/toolbox.ts";
import { SAMPLE_WALKTHROUGH } from "../../../content/walkthroughs/_sample/def.ts";
import { SAMPLE_STEP_FILES, writeSampleWalkthrough } from "../../../content/walkthroughs/_sample/fixture.ts";
import { pageRenderer, serveWalkthroughFiles } from "../../../scripts/walkthroughs/check-browser.ts";
import { type CheckReport, checkWalkthrough, scopeSpecOf } from "../../../scripts/walkthroughs/check-lib.ts";
import { indexToolbox } from "../../grader/src/lint/toolbox.ts";
import { stepFacts } from "../../grader/src/lint/walkthrough-facts.ts";

test.setTimeout(300_000);

const tb = indexToolbox(toolbox);
let dir = "";
let root = "";

test.beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "oak-wt-check-"));
  root = join(dir, "walkthroughs", SAMPLE_WALKTHROUGH.id);
  await writeSampleWalkthrough(root);
});
test.afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** Writes step `n` as `code` and restates its sha256 and facts in a copy of the def. */
async function withStep(def: WalkthroughDef, n: number, code: string): Promise<WalkthroughDef> {
  const step = def.steps[n - 1];
  if (!step) throw new Error(`no step ${n}`);
  await writeFile(join(root, step.file), code, "utf8");
  const sha256 = createHash("sha256").update(code).digest("hex");
  const facts = stepFacts(code, tb, []);
  return {
    ...def,
    steps: def.steps.map((s) => (s.n === n ? { ...s, sha256, ...facts } : s)),
  };
}

async function check(page: Page, def: WalkthroughDef): Promise<CheckReport> {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  await serveWalkthroughFiles(page, def.id, root);
  const report = await checkWalkthrough(def, root, await pageRenderer(page), tb);
  console.log(report.lines.join("\n"));
  expect(errors).toEqual([]);
  return report;
}

const linesOf = (report: CheckReport, n: number) =>
  report.lines.filter((l) => l.startsWith(`step ${n} `) || l.startsWith(`step ${n}:`));

test("wt.sample: every step renders in its scope and every sound it plays is audible", async ({ page }) => {
  const report = await check(page, SAMPLE_WALKTHROUGH);
  expect(report.lines).toEqual([
    'step 1 "A kick on every beat": ok',
    'step 2 "Hats and a backbeat": ok',
    'step 3 "A bass line over four bars": ok',
  ]);
  expect(report.ok).toBe(true);
});

test("a sound nobody declared is a missing-sound", async ({ page }) => {
  const code = SAMPLE_STEP_FILES["steps/02.strudel"]?.replace("bd*4", "nosuch*4") ?? "";
  expect(code).toContain('s("nosuch*4")');
  const report = await check(page, await withStep(SAMPLE_WALKTHROUGH, 2, code));
  expect(linesOf(report, 2)).toEqual(["step 2: missing-sound nosuch"]);
  expect(linesOf(report, 1)).toEqual(['step 1 "A kick on every beat": ok']);
  expect(report.ok).toBe(false);
});

test("a sound that plays at gain 0 is silent", async ({ page }) => {
  const code =
    SAMPLE_STEP_FILES["steps/03.strudel"]?.replace('s("plainbass")', 's("plainbass").gain(0)') ?? "";
  expect(code).toContain(".gain(0)");
  const report = await check(page, await withStep(SAMPLE_WALKTHROUGH, 3, code));
  expect(linesOf(report, 3)).toEqual(["step 3: silent plainbass"]);
  expect(linesOf(report, 2)).toEqual(['step 2 "Hats and a backbeat": ok']);
  expect(report.ok).toBe(false);
});

test("a bare note() at gain 0 is silent under its default voice while the drums stay audible", async ({
  page,
}) => {
  // No `s`: superdough plays getDefaultValue("s"), `triangle` on Strudel main.
  const code = 'setcpm(120/4)\ndrums: s("bd*4")\nkeys: note("c3 e3").gain(0)\n';
  const report = await check(page, await withStep(SAMPLE_WALKTHROUGH, 3, code));
  expect(linesOf(report, 3)).toEqual(["step 3: silent triangle"]);

  // The same bare note audible: its default voice is checked alone and passes.
  const audible = await check(
    page,
    await withStep(SAMPLE_WALKTHROUGH, 3, 'setcpm(120/4)\ndrums: s("bd*4")\nkeys: note("c3 e3")\n'),
  );
  expect(linesOf(audible, 3)).toEqual(['step 3 "A bass line over four bars": ok']);
});

/** A 50 ms 440 Hz mono WAV (16-bit PCM): the walkthrough pack's one sound. */
function wav(): Buffer {
  const rate = 22050;
  const n = Math.round(rate / 20);
  const out = Buffer.alloc(44 + n * 2);
  out.write("RIFF", 0);
  out.writeUInt32LE(36 + n * 2, 4);
  out.write("WAVEfmt ", 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36);
  out.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++)
    out.writeInt16LE(Math.round(8000 * Math.sin((2 * Math.PI * 440 * i) / rate)), 44 + i * 2);
  return out;
}

test("both renders play inside the scope: the walkthrough's pack sound and her helper's method", async ({
  page,
}) => {
  await mkdir(join(root, "deps/pack/kick"), { recursive: true });
  await writeFile(join(root, "deps/pack/strudel.json"), JSON.stringify({ wtkick: ["kick/0.wav"] }));
  await writeFile(join(root, "deps/pack/kick/0.wav"), wav());
  await writeFile(
    join(root, "deps/prebake.strudel"),
    "register('wtgain', (x, pat) => pat.gain(x));\nmidi('IAC Driver');\n",
  );
  const scoped: WalkthroughDef = {
    ...SAMPLE_WALKTHROUGH,
    helper: {
      file: "deps/prebake.strudel",
      repo: "https://example.com/helper.git",
      commit: "0123456789abcdef0123456789abcdef01234567",
      names: ["wtgain"],
      stubs: [{ call: "midi(...)", why: "no MIDI in Oak" }],
    },
    sampleMaps: [{ json: "deps/pack/strudel.json", base: "deps/pack/" }],
  };
  const code = 'setcpm(120/4)\ndrums: s("wtkick*4").wtgain(0.9)\nhats: s("hh*8")\n';
  const report = await check(page, await withStep(scoped, 1, code));
  expect(report.lines).toEqual([
    'step 1 "A kick on every beat": ok',
    'step 2 "Hats and a backbeat": ok',
    'step 3 "A bass line over four bars": ok',
  ]);

  // Outside the scope her method does not evaluate and her pack sound is missing: the check is not passing by accident.
  const bare = await check(page, await withStep(SAMPLE_WALKTHROUGH, 1, code));
  expect(linesOf(bare, 1)).toEqual([
    "step 1: evaluation: Line 2: `wtgain` isn't a Strudel function. Check its spelling, or remove it.",
  ]);
  const kickOnly = await check(
    page,
    await withStep(SAMPLE_WALKTHROUGH, 1, 'setcpm(120/4)\ndrums: s("wtkick*4")\n'),
  );
  expect(linesOf(kickOnly, 1)).toEqual(["step 1: missing-sound wtkick"]);
});

test("a prebake as strudel.cc runs one: her tempo, a `$:` line, a slider; a banked sound is checked under its own key", async ({
  page,
}) => {
  // Oak-written, shaped like a creator's prebake: a call to her own sample server (stubbed as the def writes it), a
  // top-level tempo and a silent labelled line.
  await mkdir(join(root, "deps"), { recursive: true });
  await writeFile(
    join(root, "deps/prebake.strudel"),
    "samples('http://localhost:5432')\nsetCpm(140 / 4)\nregister('wtgain', (x, pat) => pat.gain(x))\n$: s(\"white\").clip(0).gain(0)\n",
  );
  const scoped: WalkthroughDef = {
    ...SAMPLE_WALKTHROUGH,
    helper: {
      file: "deps/prebake.strudel",
      repo: "https://example.com/helper.git",
      commit: "0123456789abcdef0123456789abcdef01234567",
      names: ["wtgain"],
      stubs: [{ call: "samples('http://localhost:5432')", why: "her own sample server" }],
    },
  };
  const code = '$: s("bd:2!4").bank("oak909").wtgain(slider(0.9))\n_$: s("hh*8")\n';
  const report = await check(page, await withStep(scoped, 1, code));
  expect(linesOf(report, 1)).toEqual(['step 1 "A kick on every beat": ok']);

  // What the render saw: her tempo (140 BPM in 4/4), only the step's own unmuted line, under superdough's key.
  const renderer = await pageRenderer(page);
  const spec = scopeSpecOf(scoped, await readFile(join(root, "deps/prebake.strudel"), "utf8"));
  const rendered = await renderer.render(code, spec, 4);
  expect(rendered.ok && rendered.sounds).toEqual(["oak909_bd"]);
  expect(rendered.ok && rendered.cps).toBeCloseTo(140 / 4 / 60, 9);

  // The banked kick at gain 0 is reported silent under that key, not under a doubled one.
  const silent = await check(
    page,
    await withStep(scoped, 1, '$: s("bd:2!4").bank("oak909").wtgain(slider(0))\n$: s("hh*8")\n'),
  );
  expect(linesOf(silent, 1)).toEqual(["step 1: silent oak909_bd"]);
});
