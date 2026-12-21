// walkthrough:check without a browser (check-lib.ts): the hash and facts checks, how the renders are asked for, and
// how each failure reads. The renders themselves are checked in a real browser by
// packages/strudel/e2e/walkthrough-check.pw.ts.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm, unlink, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type { WalkthroughDef } from "@oak/content-kit";
import { SAMPLE_WALKTHROUGH } from "../../content/walkthroughs/_sample/def.ts";
import { writeSampleWalkthrough } from "../../content/walkthroughs/_sample/fixture.ts";
import {
  CHECK_CYCLES,
  checkWalkthrough,
  filesRoot,
  isolateSound,
  type ScopeSpec,
  type SoundCheck,
  type StepRender,
  type StepRenderer,
  scopeSpecOf,
  stubName,
  walkthroughRoot,
} from "./check-lib.ts";

let dir = "";
let root = "";
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "oak-wt-checklib-"));
  root = join(dir, "walkthroughs", SAMPLE_WALKTHROUGH.id);
  await writeSampleWalkthrough(root);
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** Plays each step's `s("…")` names; `renders`/`sounds` override a step's render or a sound's result. */
function fakeRenderer(
  options: { renders?: Record<string, StepRender>; silent?: string[] } = {},
): StepRenderer & { calls: { kind: string; args: unknown[] }[] } {
  const calls: { kind: string; args: unknown[] }[] = [];
  return {
    calls,
    async render(code: string, spec: ScopeSpec, cycles: number) {
      calls.push({ kind: "render", args: [code, spec, cycles] });
      for (const [needle, result] of Object.entries(options.renders ?? {}))
        if (code.includes(needle)) return result;
      const sounds = [...code.matchAll(/s\("([^"]+)"/g)].flatMap((m) =>
        (m[1] as string).split(/[\s*~<>[\]0-9]+/).filter((t) => /^[a-z]+$/.test(t)),
      );
      return { ok: true, sounds: [...new Set(sounds)], defaultSound: "triangle", cps: 0.5, cycles };
    },
    async soundAudible(sound: string, code: string, spec: ScopeSpec, at: { cycles: number; cps: number }) {
      calls.push({ kind: "sound", args: [sound, code, spec, at] });
      const silent = options.silent?.includes(sound);
      return (silent ? { audible: false, levelDb: null } : { audible: true, levelDb: -20 }) as SoundCheck;
    },
  };
}

describe("walkthrough:check", () => {
  test("the sample walkthrough: one ok line per step, every step rendered in its scope for 8 cycles", async () => {
    const renderer = fakeRenderer();
    const report = await checkWalkthrough(SAMPLE_WALKTHROUGH, root, renderer);
    expect(report.lines).toEqual([
      'step 1 "A kick on every beat": ok',
      'step 2 "Hats and a backbeat": ok',
      'step 3 "A bass line over four bars": ok',
    ]);
    expect(report.ok).toBe(true);
    const renders = renderer.calls.filter((c) => c.kind === "render");
    expect(renders).toHaveLength(3);
    for (const r of renders) {
      expect(r.args[1]).toEqual({
        publicRoot: "/api/walkthroughs/wt.sample/files/",
        sampleMaps: [],
        helperSource: null,
        helperStubs: [],
      });
      expect(r.args[2]).toBe(CHECK_CYCLES);
    }
    expect(CHECK_CYCLES).toBe(8);
    // One audibility render per distinct sound per step, at the step's tempo, with only that sound playing.
    const sounds = renderer.calls.filter((c) => c.kind === "sound");
    expect(sounds.map((c) => c.args[0])).toEqual(["bd", "bd", "hh", "sd", "bd", "hh", "sd", "plainbass"]);
    const last = sounds.at(-1)?.args ?? [];
    expect(last[1]).toBe(
      isolateSound(
        'setcpm(120/4)\ndrums: s("bd*4")\nhats: s("hh*8")\nsnare: s("~ sd ~ sd")\nbass: note("<c2 a1 f1 g1>").s("plainbass")\n',
        "plainbass",
        "triangle",
      ),
    );
    expect(last[3]).toEqual({ cycles: 8, cps: 0.5 });
  });

  test("a changed step file fails its hash and its facts, and still renders", async () => {
    await writeFile(join(root, "steps/01.strudel"), 'setcpm(120/4)\ndrums: s("bd*4").lpf(800)\n');
    const report = await checkWalkthrough(SAMPLE_WALKTHROUGH, root, fakeRenderer());
    const step1 = report.lines.filter((l) => l.startsWith("step 1"));
    expect(step1).toHaveLength(2);
    expect(step1[0]).toMatch(/^step 1: changed: steps\/01\.strudel has sha256 [0-9a-f]{12}…, not the def's$/);
    expect(step1[1]).toBe("step 1: toolsUsed differ from the def: now also tb.lpf");
    expect(report.ok).toBe(false);
  });

  test("a missing step file is named and not rendered", async () => {
    await unlink(join(root, "steps/03.strudel"));
    const renderer = fakeRenderer();
    const report = await checkWalkthrough(SAMPLE_WALKTHROUGH, root, renderer);
    expect(report.lines.at(-1)).toBe("step 3: missing file steps/03.strudel");
    expect(renderer.calls.filter((c) => c.kind === "render")).toHaveLength(2);
  });

  test("the render's failures: each missing sound by name, any other refusal by its code, each silent sound", async () => {
    const renderer = fakeRenderer({
      renders: {
        plainbass: { ok: false, code: "evaluation", message: "acidenv is not a function", missing: [] },
        'hats: s("hh*8")\nsnare: s("~ sd ~ sd")\n': {
          ok: false,
          code: "missing-sound",
          message: "These sounds could not load: hh, sd.",
          missing: ["hh", "sd"],
        },
      },
      silent: ["bd"],
    });
    const report = await checkWalkthrough(SAMPLE_WALKTHROUGH, root, renderer);
    expect(report.lines).toEqual([
      "step 1: silent bd",
      "step 2: missing-sound hh",
      "step 2: missing-sound sd",
      "step 3: evaluation: acidenv is not a function",
    ]);
    expect(report.ok).toBe(false);
  });

  test("a walkthrough with a helper enters it with its stubs; a missing helper file stops the renders", async () => {
    const def: WalkthroughDef = {
      ...SAMPLE_WALKTHROUGH,
      helper: {
        file: "deps/prebake.strudel",
        repo: "https://example.com/helper.git",
        commit: "0123456789abcdef0123456789abcdef01234567",
        names: ["acidenv"],
        stubs: [
          { call: "midi(...)", why: "no MIDI here" },
          { call: "audioin()", why: "no microphone" },
        ],
      },
      sampleMaps: [{ json: "deps/pack/strudel.json", base: "deps/pack/" }],
    };
    let report = await checkWalkthrough(def, root, fakeRenderer());
    expect(report.lines[0]).toBe("wt.sample: helper: missing file deps/prebake.strudel");
    expect(report.lines).toContain("step 1: not rendered: the walkthrough's helper file is missing");
    expect(report.ok).toBe(false);

    await Bun.write(join(root, "deps/prebake.strudel"), "register('acidenv', (x, pat) => pat.lpf(x))\n");
    const renderer = fakeRenderer();
    report = await checkWalkthrough(def, root, renderer);
    expect(report.ok).toBe(true);
    expect(renderer.calls[0]?.args[1]).toEqual({
      publicRoot: "/api/walkthroughs/wt.sample/files/",
      sampleMaps: [{ json: "deps/pack/strudel.json", base: "deps/pack/" }],
      helperSource: "register('acidenv', (x, pat) => pat.lpf(x))\n",
      helperStubs: ["midi", "audioin"],
    });
    expect(scopeSpecOf(def, null).helperStubs).toEqual(["midi", "audioin"]);
  });

  test("helpers: the files route, stub names, the local root and the isolated sound", () => {
    expect(filesRoot("wt.sample")).toBe("/api/walkthroughs/wt.sample/files/");
    expect(stubName("midi('IAC Driver')")).toBe("midi");
    expect(() => stubName("(x)")).toThrow();
    expect(walkthroughRoot("wt.sample", { OAK_DATA_DIR: "/tmp/oak-x" })).toBe(
      "/tmp/oak-x/walkthroughs/wt.sample",
    );
    expect(walkthroughRoot("wt.sample", { OAK_DATA_DIR: "  " })).toBe(
      join(homedir(), ".oak/walkthroughs/wt.sample"),
    );
    expect(walkthroughRoot("wt.sample", {})).toBe(join(homedir(), ".oak/walkthroughs/wt.sample"));
    // Single quotes (a double-quoted string is mini-notation) and `all()` first, so the code's last expression stays.
    // A value with no `s` is keyed by the scope's default voice, as superdough plays it.
    const s = "(v.s === undefined ? 'tri\\'angle' : v.s)";
    expect(isolateSound('s("bd")', "it's", "tri'angle")).toBe(
      `all((x) => x.filterValues((v) => v != null && typeof v === 'object' && (typeof v.bank === 'string' && v.bank.length > 0 ? v.bank + '_' + ${s} : ${s}) === 'it\\'s'));\ns("bd")`,
    );
  });
});
