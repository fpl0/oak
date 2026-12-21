import { describe, expect, test } from "bun:test";
import type { LintContext } from "@oak/content-kit";
import { stepFacts } from "@oak/grader";
import { toolbox } from "../../../../content/toolbox.ts";
import { SAMPLE_WALKTHROUGH } from "../../../../content/walkthroughs/_sample/def.ts";
import { SAMPLE_STEP_FILES } from "../../../../content/walkthroughs/_sample/fixture.ts";
import { transpile } from "../runtime/strudel.ts";
import { knownStrudelNames, lintOak, toolsUsed } from "./oak.ts";
import { indexToolbox } from "./toolbox.ts";

const tb = indexToolbox(toolbox);
const code = 'note("c e g").s("sawtooth").lpf(800).acidenv(0.5)';
const ctx: LintContext = {
  profile: "content",
  unlocked: new Set(toolbox.map((entry) => entry.id)),
  allowPreview: false,
  meter: "4/4",
  key: null,
};

describe("walkthrough step facts", () => {
  test("helper-aware facts include note, lpf and sawtooth with no uncatalogued names", () => {
    const facts = stepFacts(code, tb, ["acidenv"]);
    expect(facts.toolsUsed).toContain("tb.note");
    expect(facts.toolsUsed).toContain("tb.lpf");
    const sawtooth = tb.lookup("snd:sawtooth");
    if (!sawtooth) throw new Error("Missing sawtooth toolbox entry");
    expect(facts.toolsUsed).toContain(sawtooth.id);
    expect(facts.uncatalogued).toEqual([]);
  });

  test("an undeclared helper is uncatalogued without helperNames", () => {
    expect(stepFacts(code, tb, []).uncatalogued).toEqual(["acidenv"]);
  });

  for (const step of SAMPLE_WALKTHROUGH.steps) {
    test(`sample step ${step.n} facts equal its committed toolsUsed`, () => {
      const text = SAMPLE_STEP_FILES[step.file];
      if (text === undefined) throw new Error(`Missing sample step ${step.file}`);
      const facts = stepFacts(text, tb, []);
      expect(facts.toolsUsed).toEqual(step.toolsUsed);
      expect(facts.toolsUsed).toEqual([...new Set(toolsUsed(text, toolbox).map(({ id }) => id))]);
    });
  }

  test("a known Strudel function flagged by lint is uncatalogued", () => {
    const text = 'note("c4").pianoroll()';
    expect(knownStrudelNames().has("pianoroll")).toBe(true);
    expect(lintOak(text, ctx, toolbox).diagnostics).toContainEqual(
      expect.objectContaining({
        id: "code.uncatalogued",
        params: expect.objectContaining({ name: "pianoroll" }),
      }),
    );
    expect(stepFacts(text, tb, []).uncatalogued).toEqual(["pianoroll"]);
  });

  test("dict and mode use lint's argument-based catalogue matching", () => {
    for (const dictionary of ["ireal", "triads"]) {
      const text = `chord("<C Am>").dict("${dictionary}").mode("below").voicing()`;
      const facts = stepFacts(text, tb, []);
      expect(lintOak(text, ctx, toolbox).diagnostics.filter((d) => d.id === "code.uncatalogued")).toEqual([]);
      expect(facts.uncatalogued).toEqual([]);
      expect(facts.toolsUsed).toContain("tb.mode.below");
      if (dictionary === "triads") expect(facts.toolsUsed).toContain("tb.dict.triads");
    }
  });

  for (const name of ["every", "filter", "sub", "join", "constructor"]) {
    test(`Strudel .${name} is uncatalogued despite its JavaScript prototype namesake`, () => {
      const text = `const f = x => x; note("c4").${name}(2, f)`;
      expect(knownStrudelNames().has(name)).toBe(true);
      expect(lintOak(text, ctx, toolbox).diagnostics).toContainEqual(
        expect.objectContaining({ id: "code.uncatalogued", params: expect.objectContaining({ name }) }),
      );
      expect(stepFacts(text, tb, []).uncatalogued).toEqual([name]);
      expect(stepFacts(text, tb, [name]).uncatalogued).toEqual([]);
    });
  }

  test("JavaScript literal and builtin receivers still exclude colliding method names", () => {
    const text = `[1, 2].every(x => x); [1, 2].filter(x => x).join(' '); 'c4'.sub(); Array.from([1]).join(' ')`;
    expect(transpile("'c4'.sub()").output).toBe("return 'c4'.sub();");
    expect(stepFacts(text, tb, []).uncatalogued).toEqual([]);
  });

  for (const quote of ['"', "`"]) {
    for (const [pattern, name, args] of [
      ["c e", "every", "2, x => x"],
      ["<0 2>", "sub", "1"],
    ] as const) {
      test(`${quote}-quoted pattern .${name} stays uncatalogued like a note pattern`, () => {
        const text = `${quote}${pattern}${quote}.${name}(${args})`;
        expect(transpile(text).output).toContain(`m('${pattern}', 0).${name}(`);
        expect(lintOak(text, ctx, toolbox).diagnostics).toContainEqual(
          expect.objectContaining({ id: "code.uncatalogued", params: expect.objectContaining({ name }) }),
        );
        expect(stepFacts(text, tb, []).uncatalogued).toEqual([name]);
        expect(stepFacts(`note("${pattern}").${name}(${args})`, tb, []).uncatalogued).toEqual([name]);
      });
    }
  }

  test("a JS prototype method on a double-quoted pattern still needs an explanation", () => {
    expect(transpile('"c4".trim()').output).toContain("m('c4', 0).trim()");
    expect(stepFacts('"c4".trim()', tb, []).uncatalogued).toEqual(["trim"]);
  });

  test("mini-off and mini-on comments follow the installed transpiler's string exception", () => {
    const text =
      '/* mini-off */ "c4".sub(); /* mini-off */ `c4`.sub(); /* mini-on */ "d4".sub(); /* mini-on */ "c e".every(2, x => x)';
    const output = transpile(text).output;
    expect(output).toContain("'c4'.sub()");
    expect(output).toContain("`c4`.sub()");
    expect(output).toContain("'d4'.sub()");
    expect(output).toContain("m('c e',");
    expect(stepFacts(text, tb, []).uncatalogued).toEqual(["every"]);
    expect(stepFacts('/* mini-off */ "c4".sub()', tb, []).uncatalogued).toEqual([]);
    expect(stepFacts('"mini-off".sub(1)', tb, []).uncatalogued).toEqual(["sub"]);
  });

  test("bare Strudel calls remain uncatalogued after evalScope populates globals before facts import", () => {
    const script = `
      import assert from 'node:assert/strict';
      const core = await import('@strudel/core');
      await core.evalScope(core);
      assert.equal(typeof core.palindrome, 'function');
      assert.equal(globalThis.palindrome, core.palindrome);
      const { stepFacts, lintOak } = await import('@oak/grader');
      const { indexToolbox } = await import('./packages/grader/src/lint/toolbox.ts');
      const { toolbox } = await import('./content/toolbox.ts');
      const code = 'palindrome(note("c4"))';
      const ctx = { profile: 'content', meter: '4/4', key: null, allowPreview: false,
        unlocked: new Set(toolbox.map(entry => entry.id)) };
      assert(lintOak(code, ctx, toolbox).diagnostics.some(d =>
        d.id === 'code.uncatalogued' && d.params.name === 'palindrome'));
      assert.deepEqual(stepFacts(code, indexToolbox(toolbox), []).uncatalogued, ['palindrome']);
      console.log('PASS: bare palindrome survives evalScope');
    `;
    const result = Bun.spawnSync([process.execPath, "-e", script], {
      cwd: new URL("../../../../", import.meta.url).pathname,
      stdout: "pipe",
      stderr: "pipe",
    });
    expect({
      exitCode: result.exitCode,
      output: new TextDecoder().decode(result.stdout) + new TextDecoder().decode(result.stderr),
    }).toEqual({
      exitCode: 0,
      output: expect.stringContaining("PASS: bare palindrome survives evalScope"),
    });
  });

  test("fixed JavaScript builtin globals are excluded from bare calls", () => {
    const text =
      "parseInt('1'); parseFloat('1.5'); isNaN(0); isFinite(1); String(1); Number('1'); Object(); setTimeout(() => 1, 0); console.log('ok')";
    expect(stepFacts(text, tb, []).uncatalogued).toEqual([]);
  });

  test("bare and method calls are de-duplicated in first-occurrence source order", () => {
    expect(stepFacts("zeta(alpha()).beta().zeta(); alpha(); gamma()", tb, []).uncatalogued).toEqual([
      "zeta",
      "alpha",
      "beta",
      "gamma",
    ]);
    expect(
      stepFacts("zeta(alpha()).beta().zeta(); alpha(); gamma()", tb, ["zeta", "beta"]).uncatalogued,
    ).toEqual(["alpha", "gamma"]);
  });

  test("local declarations, parameters and JavaScript builtins are excluded", () => {
    const text = `
      const local = x => x;
      let other = local;
      function apply(fn, {nested}, [arrayFn], ...rest) { fn(); nested(); arrayFn(); rest[0](); }
      const named = function recur() { recur(); };
      apply(local, {nested: other}, [local]); local(); other(); named();
      Math.round(1.5); JSON.stringify([]); Array.from([1]); parseInt("1");
      [1, 2].map(x => x).join(' '); 'c4'.trim(); (1).toFixed(2);
    `;
    expect(stepFacts(text, tb, []).uncatalogued).toEqual([]);
  });

  test("toolbox aliases and statically named member calls use the lint lookup", () => {
    expect(tb.lookup("fn:sound")).toEqual(tb.lookup("fn:s"));
    expect(tb.lookup("fn:oct")).toBeUndefined();
    expect(stepFacts('note("c4").sound("sawtooth").oct(1)["acidenv"](0.5)', tb, []).uncatalogued).toEqual([
      "oct",
      "acidenv",
    ]);
  });

  test("invalid syntax yields empty facts like toolsUsed", () => {
    expect(stepFacts('note("c4"', tb, [])).toEqual({ toolsUsed: [], uncatalogued: [] });
  });
});

describe("walkthrough lint names", () => {
  test("acidenv method has no diagnostic with or without extraNames", () => {
    for (const extraNames of [[], ["acidenv"]]) {
      expect(
        lintOak(code, { ...ctx, extraNames }, toolbox).diagnostics.filter((d) =>
          d.message.includes("acidenv"),
        ),
      ).toEqual([]);
    }
  });

  test("extraNames permits a bare helper in the strict profile without changing later calls", () => {
    const text = 'acidenv(note("c4"))';
    const before = lintOak(text, ctx, toolbox);
    expect(before.diagnostics.some((d) => d.message.includes("acidenv"))).toBe(true);
    expect(
      lintOak(text, { ...ctx, extraNames: ["acidenv"] }, toolbox).diagnostics.filter((d) =>
        d.message.includes("acidenv"),
      ),
    ).toEqual([]);
    expect(lintOak(text, ctx, toolbox)).toEqual(before);
  });

  test("extraNames suppresses uncatalogued helper diagnostics while preserving other findings", () => {
    const text = 'note("c4").pianoroll().palindrome().leslie(1)';
    const before = lintOak(text, ctx, toolbox);
    expect(
      before.diagnostics.some((d) => d.id === "code.uncatalogued" && d.params.name === "palindrome"),
    ).toBe(true);
    expect(lintOak(text, { ...ctx, extraNames: ["pianoroll", "palindrome"] }, toolbox).diagnostics).toEqual(
      before.diagnostics.filter((d) => d.params.name !== "pianoroll" && d.params.name !== "palindrome"),
    );
    expect(lintOak(text, ctx, toolbox)).toEqual(before);
  });

  test("extraNames preserves base and strict safety rules", () => {
    const text = 'fetch("/local"); register("helper", x => x); samples("https://example.com/pack.json")';
    const ids = lintOak(
      text,
      { ...ctx, extraNames: ["fetch", "register", "samples"] },
      toolbox,
    ).diagnostics.map((d) => d.id);
    expect(ids).toContain("lint.base.identifier");
    expect(ids).toContain("lint.strict.construct");
    expect(ids).toContain("lint.base.remote-samples");
    const gadget = 'parseFractional("1/2")';
    expect(lintOak(gadget, { ...ctx, extraNames: ["parseFractional"] }, toolbox).diagnostics).toEqual(
      lintOak(gadget, ctx, toolbox).diagnostics.filter(
        (d) => d.id !== "code.uncatalogued" || d.params.name !== "parseFractional",
      ),
    );
  });
});
