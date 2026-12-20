// Wave 4 review regressions in the Workbench (real Strudel in-process):
// - the lens lines of a piece with a pickup sit under their own notes (the first system holds the pickup bar
//   plus a full system, and the lines followed a plain four-bar grouping: bar 5's degrees printed under bar 6);
// - a chord under a tune on one staff gets its lens lines too; with numerals the first voice is padded with a
//   blank line per later-voice line, so the numerals stay under the staff below every lens line (c5, closer);
// - chord symbols are spelled in the key (C♯m in A major, F♭ in C♭ major), not by pitch class (D♭m, E).
import { beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import type { KeySpec } from "@oak/content-kit";
import { evaluateForGrading, initRealm } from "@oak/grader";
import { checkAbc } from "../../../packages/notation/corpus/harness.ts";
import { NO_ANNOTATIONS } from "./annotate.ts";
import { spelledSymbol } from "./harmony.ts";
import {
  barsPerLineFor,
  buildModel,
  busiestBar,
  type ModelOptions,
  staffPage,
  staffPageCount,
  type WorkbenchModel,
} from "./model.ts";

setDefaultTimeout(60_000);
beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

async function model(code: string, bars: number, opts: Partial<ModelOptions> = {}): Promise<WorkbenchModel> {
  const result = await evaluateForGrading(code, { mode: "lesson", bars, lint: null });
  const out = buildModel(code, result, { meter: "4/4", key: null, staff: "auto", ...opts });
  if (!out.ok) throw new Error(`${out.error.kind}: ${out.error.message}`);
  return out.model;
}

const DEGREES = { degree: true, solfege: false, noteName: false };

/** The `w:` lines of an ABC tune, per system, as written. */
const wLines = (abc: string) => abc.split("\n").filter((l) => l.startsWith("w:"));

describe("lens lines under a pickup", () => {
  test("bar 0 plus four bars on the first system: every degree under its own note", async () => {
    const code =
      'setcpm(90/4)\nmel: n("<[~ ~ ~ -3] [0 2] [4 2] [1 0] [4 4] [5 3] [2 1] 0>").scale("C4:major").s("piano")';
    const m = await model(code, 8, { pickup: { units: [1, 1] }, annotations: DEGREES });
    const page = staffPage({ ...(m.staffSource as NonNullable<typeof m.staffSource>), barsPerLine: 4 }, 0);
    const abc = page.abc?.abc ?? "";
    expect(wLines(abc)).toEqual(["w:5 | 1 3 | 5 3 | 2 1 | 5 5", "w:6 4 | 3 2 | 1"]);
    // abcjs reads one syllable per note: as many syllables as notes.
    expect(checkAbc(abc).lyrics.filter((l) => l !== null)).toHaveLength(14);
  });
});

describe("staff page turns", () => {
  test("the bridge and final A line up with bars 9 and 13, including the note links", async () => {
    const m = await model(
      `const melA=note("g4 e4 g4 ~")
const melB=note("a4 a4 c5 ~")
mel: arrange([4,melA],[4,melA],[4,melB],[4,melA]).s("piano")`,
      16,
      { staff: "lead" },
    );
    if (!m.staffSource) throw new Error("no staff");
    const source = { ...m.staffSource, barsPerLine: 4 };
    expect(checkAbc(staffPage(source, 0).abc?.abc ?? "").barNumbers).toEqual([5]);
    const p = staffPage(source, 1);
    expect(p.score?.startBar).toBe(8);
    expect(p.score?.sections?.map((s) => [s.bar, s.text])).toEqual([
      [8, "B"],
      [12, "A"],
    ]);
    const mid = staffPage({ ...source, pageBars: 3 }, 3);
    expect(mid.score?.sections?.map((s) => [s.bar, s.text, s.doubleBar])).toEqual([[9, "(B)", false]]);
    expect(checkAbc(p.abc?.abc ?? "").barNumbers).toEqual([9, 13]);
    for (const note of p.abc?.idMap ?? [])
      for (const id of note.eventIds) expect(note.bar).toBe(m.byId.get(id)?.bar);
  });

  test("a pickup shares the first system with four bars and shortens only the last measure of the piece", async () => {
    const m = await model('mel: n("<[~ ~ 4] [0 2 ~]!15 [0@2 ~]>").scale("C4:major").s("piano")', 17, {
      meter: "3/4",
      staff: "lead",
      pickup: { units: [1, 1] },
      annotations: DEGREES,
    });
    if (!m.staffSource) throw new Error("no staff");
    const source = { ...m.staffSource, barsPerLine: 4 };
    expect(staffPageCount(source)).toBe(2);
    const first = staffPage(source, 0);
    const last = staffPage(source, 1);
    expect([first.bars, last.startBar, last.bars]).toEqual([9, 9, 8]);
    expect(first.score?.staves[0]?.voices[0]?.bars.map((b) => b.partial)).toEqual([
      true,
      ...Array(8).fill(false),
    ]);
    expect(last.score?.staves[0]?.voices[0]?.bars.map((b) => b.partial)).toEqual([
      ...Array(7).fill(false),
      true,
    ]);
    expect(last.abc?.idMap.at(-1)?.bar).toBe(16);
    const check = checkAbc(last.abc?.abc ?? "");
    expect(check.barNumbers).toEqual([9, 13]);
    expect(check.barTotals[0]?.[0]).toEqual([...Array(7).fill(3 / 4), 1 / 2]);
    expect(check.lyrics.filter((l) => l !== null)).toHaveLength(15);
  });

  test("a tie and its chord cross a page boundary. Neither is copied into a rest", async () => {
    const m = await model('mel: note("c4").slow(2).s("piano")', 4, { staff: "lead", maxStaffBars: 1 });
    if (!m.staffSource) throw new Error("no staff");
    const attack = m.staffSource.events[0];
    if (!attack) throw new Error("no note");
    const source = {
      ...m.staffSource,
      events: [attack],
      chordLabels: [{ bar: 0, beat: 1, symbol: "C", rn: "I", until: 2 }],
      chordSet: { symbols: true, romans: true },
    };
    const held = staffPage(source, 1);
    expect(held.score?.staves[0]?.voices[0]?.bars[0]?.items[0]?.tieFromPrev).toBe(true);
    expect(held.abc?.idMap[0]?.eventIds).toEqual(staffPage(source, 0).abc?.idMap[0]?.eventIds);
    expect(held.abc?.idMap[0]?.bar).toBe(2);
    expect(held.score?.chords?.map((c) => c.bar)).toEqual([1]);
    expect(held.score?.romans?.map((r) => r.bar)).toEqual([1]);
    const rest = staffPage(source, 2);
    expect(rest.abc?.idMap).toHaveLength(0);
    expect(rest.score?.chords ?? []).toHaveLength(0);
    expect(rest.score?.romans ?? []).toHaveLength(0);
  });

  test("a change of key on page two lands at its absolute bar", async () => {
    const m = await model('mel: n("0 2").scale("<C4:major!10 D4:major!6>").s("piano")', 16, {
      staff: "lead",
    });
    if (!m.staffSource) throw new Error("no staff");
    const p = staffPage(m.staffSource, 1);
    expect(p.score?.keyChanges?.map((k) => [k.bar, k.key?.tonic])).toEqual([[10, "D"]]);
    expect(p.abc?.abc).toContain("[K:D]");
  });
});

describe("a chord under a tune on one staff", () => {
  const code =
    'setcpm(90/4)\nchords: n("<[0,2,4] [1,3,5]>").scale("A3:major").s("piano")\nmel: n("<[4 2] [5 3]>").scale("A4:major").s("piano")';

  test("the chord's degrees are written under it", async () => {
    const m = await model(code, 2, { annotations: DEGREES });
    const abc = m.abc?.abc ?? "";
    expect(abc).toContain("V:S1v2");
    // The tune's line, its blank pad (the chord's room under the staff), the chord's line.
    expect(wLines(abc)).toEqual(["w:5 3 | 6 4", "w:~ ~ | ~ ~", "w:1~3~5 | 2~4~6"]);
  });

  test("with numerals, both voices keep their lines and the numerals stay below them (c5)", async () => {
    const m = await model(code, 2, { annotations: DEGREES });
    const src = m.staffSource as NonNullable<typeof m.staffSource>;
    const page = staffPage({ ...src, chordSet: { symbols: true, romans: true } }, 0);
    const abc = page.abc?.abc ?? "";
    // The tune's line, a blank line reserving the chord's room under the staff, then the chord's line: abcjs sets
    // the numerals under the first voice's lines, so with the pad they clear the chord's (closer: above the staff
    // they ran into the chord symbols and the stems, ui-review wave4-notation).
    expect(wLines(abc)).toEqual(["w:5 3 | 6 4", "w:~ ~ | ~ ~", "w:1~3~5 | 2~4~6"]);
    expect(abc).toContain('"_I"');
    expect(abc).not.toContain('"^I"');
    const check = checkAbc(abc);
    expect(check.warnings).toEqual([]);
    expect(check.lyrics.filter((l) => l !== null)).toHaveLength(4);
    expect(check.labels.filter((l) => l.position === "below").map((l) => l.text)).toEqual(["I", "ii"]);
  });

  test("a staff with one voice keeps its numerals below", async () => {
    const m = await model('chords: n("<[0,2,4] [3,5,7]>").scale("A3:major").s("piano")', 2, {
      annotations: DEGREES,
    });
    const src = m.staffSource as NonNullable<typeof m.staffSource>;
    const abc = staffPage({ ...src, chordSet: { symbols: true, romans: true } }, 0).abc?.abc ?? "";
    expect(abc).toContain('"_I"');
  });
});

describe("the busiest bar, per staff (Wave 4 gate)", () => {
  test("a tune over a chord a bar: each staff of a grand staff is counted alone; one staff counts both", async () => {
    const code =
      'setcpm(90/4)\nchords: n("<[0,2,4] [4,6,8]>").scale("C3:major").s("piano")\nmel: n("<[4 2 0 2] [4 3 2 ~]>").scale("C4:major").s("piano")';
    const m = await model(code, 2);
    const events = m.staffSource?.events ?? [];
    // Four tune notes on the treble staff, three chord notes on the bass staff: the treble decides.
    expect(busiestBar(events, { grand: true })).toBe(4);
    // On one staff the chord's names and the tune's share the line: seven.
    expect(busiestBar(events)).toBe(7);
  });

  test("barsPerLineFor drops narrow unannotated containers (<380px) to 2 bars/line while wide stays 4", () => {
    // Narrow CodeMusic hosts (e.g. 260–280px in Dictate steps) drop from 4 smashed bars to 2 bars/line.
    expect(barsPerLineFor(3, NO_ANNOTATIONS, 260)).toBe(2);
    expect(barsPerLineFor(3, NO_ANNOTATIONS, 280)).toBe(2);
    expect(barsPerLineFor(8, NO_ANNOTATIONS, 280)).toBe(2);
    expect(barsPerLineFor(3, NO_ANNOTATIONS, 360)).toBe(2);
    // Wide desktop staves keep 4 bars/line.
    expect(barsPerLineFor(3, NO_ANNOTATIONS, 520)).toBe(4);
    expect(barsPerLineFor(8, NO_ANNOTATIONS, 520)).toBe(4);
    // Annotated staves still enforce wider per-note lyric spacing.
    expect(barsPerLineFor(4, { degree: false, solfege: false, noteName: true }, 520)).toBe(2);
    // Dense chorded / Roman-numeral lead sheets drop to 2–3 bars/line at 520–620px instead of cramming 4.
    expect(barsPerLineFor(8, NO_ANNOTATIONS, 520, { symbols: true })).toBe(3);
    expect(barsPerLineFor(8, NO_ANNOTATIONS, 620, { symbols: true })).toBe(3);
    expect(barsPerLineFor(8, NO_ANNOTATIONS, 520, { symbols: true, romans: true })).toBe(2);
    expect(barsPerLineFor(8, NO_ANNOTATIONS, 620, { symbols: true, romans: true })).toBe(3);
    expect(barsPerLineFor(8, NO_ANNOTATIONS, 760, { symbols: true, romans: true })).toBe(4);
  });
});

describe("chord symbols spelled in the key", () => {
  const slot = (symbol: string, rn: string | null, pcs: number[], bassPc: number, written?: string) => ({
    symbol,
    rn,
    pcs,
    bassPc,
    ...(written ? { written } : {}),
  });
  const k = (tonic: string) => ({ tonic, mode: "major" }) as KeySpec;

  test("iii and vii° of A major, IV of C♭ major, V6 of E major", () => {
    expect(spelledSymbol(slot("D♭m", "iii", [1, 4, 8], 1), k("A"))).toBe("C♯m");
    expect(spelledSymbol(slot("A♭°", "viio", [2, 8, 11], 8), k("A"))).toBe("G♯°");
    expect(spelledSymbol(slot("E", "IV", [4, 8, 11], 4), k("Cb"))).toBe("F♭");
    expect(spelledSymbol(slot("B/E♭", "V6", [3, 6, 11], 3), k("E"))).toBe("B/D♯");
  });

  test("a symbol the learner wrote stays as written; no key, no change; a mismatch keeps the view's", () => {
    expect(spelledSymbol(slot("D♭m", "iii", [1, 4, 8], 1, "Dbm"), k("A"))).toBe("D♭m");
    expect(spelledSymbol(slot("D♭m", "iii", [1, 4, 8], 1), null)).toBe("D♭m");
    // A numeral that names another chord (a seventh read as a triad) is not used to respell.
    expect(spelledSymbol(slot("D♭m7", "iii", [1, 4, 8, 11], 1), k("A"))).toBe("D♭m7");
  });

  test("extended chord inversions keep key-aware bass spelling even when the numeral omits figures", () => {
    // A9/C# in D major (V9 omits inversion figure): bass pc 1 spells C#, not Db.
    expect(spelledSymbol(slot("A9/D♭", "V9", [1, 4, 7, 9, 11], 1), k("D"))).toBe("A9/C♯");
    // E9/G# in A major (V9): bass pc 8 spells G#, not Ab.
    expect(spelledSymbol(slot("E9/A♭", "V9", [2, 4, 6, 8, 11], 8), k("A"))).toBe("E9/G♯");
    // C#6/E# in F# major (Vadd6): bass pc 5 spells E#, not F.
    expect(spelledSymbol(slot("D♭6/F", "Vadd6", [1, 5, 8, 10], 5), k("F#"))).toBe("C♯6/E♯");
    // Learner-written symbols remain untouched.
    expect(spelledSymbol(slot("A9/D♭", "V9", [1, 4, 7, 9, 11], 1, "A9/Db"), k("D"))).toBe("A9/D♭");
  });

  test("on the chord band: the seven triads of A major", async () => {
    const m = await model(
      'chords: n("<[0,2,4] [1,3,5] [2,4,6] [3,5,7] [4,6,8] [5,7,9] [6,8,10]>").scale("A3:major").s("piano")',
      7,
    );
    expect(m.harmony?.regions.map((r) => r.symbol)).toEqual(["A", "Bm", "C♯m", "D", "E", "F♯m", "G♯°"]);
  });
});
