// Oak 2.0 W3 tempo try (PLAN §4 S6): three tempos of the learner's loop as A, B, C, the BPM named only after the
// pick, and the tempo line written with every other byte unchanged (W3 fidelity rule 2).
import { describe, expect, test } from "bun:test";
import { METER_IDS, type MeterId } from "@oak/content-kit";
import { lintOak } from "@oak/grader";
import { METERS, tempoLine } from "@oak/theory";
import { isDescriptive } from "./descriptive.ts";
import { OAK_DEFAULTS } from "./model.ts";
import {
  bpmOfCode,
  meterTempoChoice,
  shuffledOffsets,
  TEMPO_TRY_STEP,
  TEMPO_TRY_WORDS,
  tempoOfCode,
  tempoTryOptions,
  withTempo,
} from "./tempo-try.ts";
import { barSeconds } from "./variation/sequence.ts";

const SRC = 'setcpm(96/4)\n\ndrums: s("bd")';

describe("reading and writing the tempo", () => {
  test("meter choice leaves the draft intact and offers both tempo edits", () => {
    const code = '  setcpm(96/4); // keep this\nmel: note("f4")';
    const shift = meterTempoChoice(code, "4/4", "7/8");
    expect(shift?.before).toBe(96);
    expect(shift?.now).toBe(168);
    expect(shift?.code).toBe(code);
    expect(shift?.barLine).toBe("setcpm(168/7)");
    expect(shift?.barCode).toBe('  setcpm(168/7); // keep this\nmel: note("f4")');
    expect(shift?.line).toBe("setcpm(96/7)");
    expect(shift?.updated).toBe('  setcpm(96/7); // keep this\nmel: note("f4")');
    expect(meterTempoChoice("setcps(.4)", "4/4", "6/8")?.updated).toBe("setcpm(96/2)");
    expect(meterTempoChoice(SRC, "4/4", "12/8")).toBeNull();
    for (const text of [
      "",
      "setcpm(speed)",
      "setcpm(96/0)",
      "setcpm(96/4); another()",
      "setcpm(96/4)\nsetcps(0.5)",
      "setcpm(96/4)\nsetcpm(96/4)",
      'setcpm(96/4)\ndrums: s("bd"); setCpm(120/4)',
      "const restart = () => setcps(.4)\nsetcpm(96/4)",
    ])
      expect(meterTempoChoice(text, "4/4", "7/8")).toBeNull();
  });

  test("the waltz in 6/8 shows the new pulse, resolves the Studio hint and keeps its two-second bar", () => {
    const code = 'setcpm(90/3)\ndrums: s("bd hh hh")';
    const change = meterTempoChoice(code, "3/4", "6/8");
    if (!change) throw Error("No meter choice");
    expect(change.barLine).toBe("setcpm(60/2)");
    expect(change.line).toBe("setcpm(90/2)");
    expect(tempoIssues(code, "6/8")).toEqual(["code.setcpm-form"]);
    expect(tempoIssues(change.barCode, "6/8")).toEqual([]);
    expect(tempoIssues(change.updated, "6/8")).toEqual([]);
    expect(barSeconds(change.barCode, "6/8")).toBe(2);
    expect(barSeconds(change.updated, "6/8")).toBeCloseTo(4 / 3, 10);
    expect(meterTempoChoice(change.barCode, "6/8", "3/4")?.barCode).toBe(code);
  });

  test("every meter pair preserves the chosen duration even through fractional BPM", () => {
    for (const from of METER_IDS)
      for (const to of METER_IDS) {
        const beats = METERS[to].unitsPerBar;
        const code = `${tempoLine(100.125, from)}\ndrums: s("hh*6")`;
        const choice = meterTempoChoice(code, from, to);
        if (METERS[from].unitsPerBar === beats) {
          expect(choice).toBeNull();
          continue;
        }
        if (!choice) throw Error(`${from} → ${to}`);
        expect(barSeconds(choice.barCode, to)).toBeCloseTo(barSeconds(code, from), 12);
        expect(barSeconds(choice.updated, to)).toBeCloseTo((60 * beats) / 100.125, 12);
        expect(choice.line).toBe(tempoLine(100.125, to));
        expect(tempoIssues(choice.barCode, to)).toEqual([]);
        expect(tempoIssues(choice.updated, to)).toEqual([]);
        expect(meterTempoChoice(choice.barCode, to, from)?.barCode).toBe(code);
      }
  });

  test("handle seconds, returning to a matching divisor and an older mismatched division", () => {
    expect(meterTempoChoice("setCps(.5)", "3/4", "6/8")?.barLine).toBe("setcpm(60/2)");
    expect(meterTempoChoice("setcps(1/2)", "3/4", "6/8")?.barLine).toBe("setcpm(60/2)");
    expect(meterTempoChoice("setcpm(30)", "3/4", "6/8")?.barLine).toBe("setcpm(60/2)");
    const fits = "setCpm(90 / 3); // back to three";
    expect(meterTempoChoice(fits, "6/8", "3/4")?.barCode).toBe(fits);
    expect(meterTempoChoice(fits, "6/8", "2/4")?.barLine).toBe("setcpm(60/2)");
    expect(meterTempoChoice("setcpm(115/7)", "7/8", "4/4")?.line).toBe("setcpm(115/4)");
  });

  test("a matching line in earlier comments or strings survives both edits", () => {
    const prefix = "/*\nsetcpm(90/3)\n*/\nconst first = `\nsetcpm(90/3)\n`\n  ";
    const suffix = ' // as played\r\nmel: note("c4 e4 g4")\r\n';
    const change = meterTempoChoice(`${prefix}setcpm(90/3)${suffix}`, "3/4", "6/8");
    expect(change?.barCode).toBe(`${prefix}setcpm(60/2)${suffix}`);
    expect(change?.updated).toBe(`${prefix}setcpm(90/2)${suffix}`);
  });

  test("bpmOfCode reads the tempo line, else Oak's default", () => {
    expect(bpmOfCode(SRC, "4/4")).toBe(96);
    expect(bpmOfCode('setcpm(108/3)\ndrums: s("bd")', "3/4")).toBe(108);
    expect(bpmOfCode('drums: s("bd")', "4/4")).toBe(OAK_DEFAULTS.bpm);
    expect(tempoOfCode('drums: s("bd")', "4/4")).toBeNull();
    expect(tempoOfCode("setcps(0.4)", "4/4")).toBe(96);
  });

  test("withTempo replaces the first tempo line and nothing else", () => {
    expect(withTempo(SRC, 104, "4/4")).toBe('setcpm(104/4)\n\ndrums: s("bd")');
    const three = 'setcpm(108/3)\n// a waltz\ndrums: s("bd ~ ~")';
    const out = withTempo(three, 104, "3/4");
    expect(out.split("\n")[0]).toBe(tempoLine(104, "3/4"));
    expect(out.slice(out.indexOf("\n"))).toBe(three.slice(three.indexOf("\n")));
  });

  test("a commented tempo is not the tempo line", () => {
    const code = '// setcpm(120/4) was too fast\nsetcpm(96/4)\ndrums: s("bd")';
    expect(withTempo(code, 88, "4/4")).toBe('// setcpm(120/4) was too fast\nsetcpm(88/4)\ndrums: s("bd")');
  });

  test("no tempo line: the tempo line and a blank line go first", () => {
    const code = 'drums: s("bd sd")';
    expect(withTempo(code, 100, "4/4")).toBe(`${tempoLine(100, "4/4")}\n\n${code}`);
  });
});

function tempoIssues(code: string, meter: MeterId) {
  const ctx = {
    profile: "studio" as const,
    meter,
    unlocked: new Set<never>(),
    key: null,
    allowPreview: false,
  };
  return lintOak(code, ctx, [])
    .diagnostics.map((d) => d.id)
    .filter((id) => id.startsWith("code.setcpm"));
}

describe("the options", () => {
  test("a waltz with no tempo statement stays centred on the sketch's pulse", () => {
    const code = 'mel: note("f4 a4 c5").s("piano")';
    const options = tempoTryOptions(code, "3/4", [-8, 0, 8], 108);
    expect(options.map((o) => o.bpm)).toEqual([100, 108, 116]);
    expect(options[1]?.code).toBe(`setcpm(108/3)\n\n${code}`);
    expect(bpmOfCode(code, "3/4", 108)).toBe(108);
  });

  test("A, B, C follow the order; each differs from the source only in its tempo line", () => {
    const opts = tempoTryOptions(SRC, "4/4", [8, -8, 0]);
    expect(opts.map((o) => [o.name, o.bpm])).toEqual([
      ["A", 104],
      ["B", 88],
      ["C", 96],
    ]);
    const rest = (code: string) => code.split("\n").slice(1).join("\n");
    for (const o of opts) {
      expect(rest(o.code)).toBe(rest(SRC));
      expect(o.code.split("\n")[0]).toBe(tempoLine(o.bpm, "4/4"));
    }
    expect(opts.find((o) => o.bpm === 96)?.code).toBe(SRC);
    expect(TEMPO_TRY_STEP).toBe(8);
  });

  test("a variant below 40 BPM is left out", () => {
    const opts = tempoTryOptions('setcpm(44/4)\ndrums: s("bd")', "4/4", [-8, 0, 8]);
    expect(opts.map((o) => [o.name, o.bpm])).toEqual([
      ["A", 44],
      ["B", 52],
    ]);
  });

  test("only two tempos remain at the upper limit", () => {
    const opts = tempoTryOptions('setcpm(240/4)\ndrums: s("bd")', "4/4", [8, 0, -8]);
    expect(opts.map((o) => [o.name, o.bpm])).toEqual([
      ["A", 240],
      ["B", 232],
    ]);
  });

  test("shuffledOffsets is a permutation of −8, 0, +8", () => {
    for (const r of [0, 0.3, 0.6, 0.99])
      expect([...shuffledOffsets(() => r)].sort((a, b) => a - b)).toEqual([-8, 0, 8]);
  });
});

describe("the BPM is named only after the pick", () => {
  test("the option labels before a pick contain no digit; the reveal names it", () => {
    for (const name of ["A", "B", "C"] as const) {
      expect(TEMPO_TRY_WORDS.option(name)).not.toMatch(/\d/);
      expect(TEMPO_TRY_WORDS.pick(name)).not.toMatch(/\d/);
    }
    for (const n of [2, 3])
      for (const s of [TEMPO_TRY_WORDS.button, TEMPO_TRY_WORDS.intro(n), TEMPO_TRY_WORDS.play(n)])
        expect(s).not.toMatch(/\d/);
    expect(TEMPO_TRY_WORDS.intro(2)).toContain("two tempos");
    expect(TEMPO_TRY_WORDS.play(2)).toBe("Play A and B");
    expect(TEMPO_TRY_WORDS.play(3)).toBe("Play A, B and C");
    expect(TEMPO_TRY_WORDS.reveal("B", 104)).toBe("B was 104 BPM.");
  });

  test("every string only describes", () => {
    for (const [k, v] of Object.entries(TEMPO_TRY_WORDS)) {
      const text = typeof v === "function" ? (v as (a: "A", b: number) => string)("A", 96) : v;
      expect({ k, ok: isDescriptive(text) }).toEqual({ k, ok: true });
      expect(text).not.toMatch(/\b(recommend|better|best)\b/i);
    }
  });
});
