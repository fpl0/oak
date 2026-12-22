import { describe, expect, test } from "bun:test";
import { toolbox } from "../../../content/toolbox.ts";
import { drumGrid } from "./BeatGrid.tsx";
import { patternTokens } from "./PatternGuide.tsx";

describe("Read the code", () => {
  const example = [
    "setcpm(112/4)",
    "// .gain(.4)",
    'beat: s("bd ~ hh*2 bd")',
    'mel: note("a3 b3").s("piano")',
    'top: s("hh")',
  ].join("\n");
  const unlocked = new Set(toolbox.map((t) => t.id));
  test("one chip per spelling points at exactly its occurrences, even for calls that share a name", () => {
    const tokens = patternTokens(example, toolbox, unlocked);
    const matches = (name: string) =>
      tokens.find((t) => t.name === name)?.ranges.map((r) => example.slice(r.from, r.to));
    expect(matches("beat:")).toEqual(["beat"]);
    expect(matches("mel:")).toEqual(["mel"]);
    expect(matches("bd")).toEqual(["bd", "bd"]);
    expect(matches("s")).toEqual(["s", "s"]);
    expect(matches(".s")).toEqual(["s"]);
    expect(tokens.find((t) => t.name === ".s")?.entry.id).toBe("tb.s.pitched");
    expect(matches("~")).toEqual(["~"]);
    expect(matches(".gain")).toBeUndefined();
  });
  test("hidden and commented tools never become help entries, even mid-edit", () => {
    const known = new Set(toolbox.filter((t) => ["tb.s", "tb.gain"].includes(t.id)).map((t) => t.id));
    expect(patternTokens(example, toolbox, known).map((t) => t.name)).toEqual(["s"]);
    expect(patternTokens('s("bd', toolbox, unlocked)).toEqual([]);
  });
  test("the opening listening preview explains the loop without unlocking other syntax", () => {
    const known = new Set(toolbox.filter((t) => t.id === "tb.label").map((t) => t.id));
    const code = 'mel: n("<[0 ~ 7] [7 4 0]>").scale("C4:major").rev().s("piano")';
    const names = patternTokens(code, toolbox, known, true).map((t) => t.name);
    expect(names).toEqual(expect.arrayContaining(["mel:", "n", "< >", "[ ]", "~", ".scale", "piano"]));
    expect(names).not.toContain(".rev");
    expect(patternTokens(code, toolbox, known).map((t) => t.name)).toEqual(["mel:"]);
  });
});

describe("Beat by beat", () => {
  const hit = { id: "one", drum: "kick", band: false, onset: 0 } as const;
  test("subdivides only where needed, excludes the band, and links simultaneous hits across bars", () => {
    const grid = drumGrid(
      [
        hit,
        { ...hit, id: "double" },
        { id: "backing", onset: 0.23, band: true },
        { ...hit, onset: 1.125, id: "later" },
      ],
      4,
    );
    expect(grid?.size).toBe(8);
    expect(grid?.hits.get(0)?.get("kick")).toEqual(["one", "double"]);
    expect(grid?.hits.get(9)?.get("kick")).toEqual(["later"]);
  });
  test("does not round off-grid events onto the beat or omit a pitched part", () => {
    expect(drumGrid([hit, { ...hit, onset: 0.23 }], 4)).toBeNull();
    expect(drumGrid([hit, { id: "bass", onset: 0.5, band: false }], 4)).toBeNull();
  });
});
