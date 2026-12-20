import { describe, expect, test } from "bun:test";
import type { KeySpec, NEvent } from "@oak/content-kit";
import { rat } from "@oak/content-kit";
import { renderFeedback } from "../feedback/catalog.ts";
import { chordNameSlots, foldRefined, rnSlots, sameRn, spelledNotes, staffSlip } from "./answers.ts";
import { checkConstraints } from "./constraints.ts";
import { refineStaffResult } from "./staff.ts";

const C: KeySpec = { tonic: "C", mode: "major" };
const A: KeySpec = { tonic: "A", mode: "major" };

describe("spelledNotes order partial credit canonicalization", () => {
  test("lowercase and Unicode accidentals in wrong order still earn 0.5 and spell.order", () => {
    const r = spelledNotes(["F#", "C#"], ["c#", "f♯"], {
      strict: true,
      order: "sequence",
      key: C,
      withOctave: false,
    });
    expect(r.score).toBe(0.5);
    expect(r.diagnostics.map((d) => d.id)).toEqual(["spell.order"]);
    expect(r.slots).toEqual([0.5, 0.5]);
  });

  test("lowercase and Unicode accidentals in the right order earn full credit", () => {
    const r = spelledNotes(["F#", "C#"], ["f♯", "c#"], {
      strict: true,
      order: "sequence",
      key: C,
      withOctave: false,
    });
    expect(r.score).toBe(1);
    expect(r.diagnostics).toEqual([]);
  });

  test("withOctave preserves octave during out-of-order canonicalization", () => {
    const r = spelledNotes(["F#4", "Bb4"], ["b♭4", "f♯4"], {
      strict: true,
      order: "sequence",
      key: C,
      withOctave: true,
    });
    expect(r.score).toBe(0.5);
    expect(r.diagnostics.map((d) => d.id)).toEqual(["spell.order"]);
  });
});

describe("chordNameSlots jazz + strict interaction", () => {
  test("jazz: true with strict: true rejects enharmonic root spellings", () => {
    const r = chordNameSlots(["C#m7"], ["Dbm7"], { strict: true, key: A, jazz: true });
    expect(r.score).toBe(0);
    expect(foldRefined(r.diagnostics).map((d) => d.id)).toEqual(["id.chord-spelling"]);
  });

  test("jazz: true with strict: true accepts jazz glyph variants of the same root", () => {
    const r = chordNameSlots(["C#m7"], ["C#-7"], { strict: true, key: A, jazz: true });
    expect(r.score).toBe(1);
    expect(r.diagnostics).toEqual([]);
  });

  test("jazz: true with strict: false still accepts enharmonic root spellings", () => {
    const r = chordNameSlots(["C#m7"], ["Dbm7"], { strict: false, key: A, jazz: true });
    expect(r.score).toBe(1);
    expect(r.diagnostics).toEqual([]);
  });
});

describe("rnSlots harmony.rn-case extension-class restriction", () => {
  test("V7 vs v emits harmony.rn-quality, not misleading harmony.rn-case", () => {
    const r = rnSlots(["V7"], ["v"], C, { inversion: false });
    expect(r.score).toBe(0);
    expect(foldRefined(r.diagnostics).map((d) => d.id)).toEqual(["harmony.rn-quality"]);
  });

  test("v7 vs V emits harmony.rn-quality, not harmony.rn-case", () => {
    const r = rnSlots(["v7"], ["V"], C, { inversion: false });
    expect(r.score).toBe(0);
    expect(foldRefined(r.diagnostics).map((d) => d.id)).toEqual(["harmony.rn-quality"]);
  });

  test("same extension class (triad vs triad, 7th vs 7th) still emits harmony.rn-case", () => {
    const triad = rnSlots(["V"], ["v"], C, { inversion: false });
    expect(foldRefined(triad.diagnostics).map((d) => d.id)).toEqual(["harmony.rn-case"]);

    const seventh = rnSlots(["V7"], ["v7"], C, { inversion: false });
    expect(foldRefined(seventh.diagnostics).map((d) => d.id)).toEqual(["harmony.rn-case"]);
  });
});

describe("chordNameSlots non-jazz camelCase minMaj7", () => {
  test("accepts CminMaj7 in non-jazz chordNameSlots", () => {
    const r = chordNameSlots(["CmMaj7"], ["CminMaj7"], { strict: true, key: C });
    expect(r.score).toBe(1);
    expect(r.diagnostics).toEqual([]);
  });
});

describe("spelledNotes set matching and accidental normalization", () => {
  test("partial sets earn proportional credit instead of 0", () => {
    const r = spelledNotes(["C", "E", "G"], ["E", "G"], {
      strict: true,
      order: "set",
      key: C,
      withOctave: false,
    });
    expect(r.score).toBeCloseTo(2 / 3);
    expect(r.slots).toEqual([0, 1, 1]);
    expect(r.diagnostics.map((d) => d.id)).toEqual(["spell.wrong"]);
  });

  test("set mode runs exact spelling pass before enharmonic sound pass, and penalizes extras", () => {
    const enh = spelledNotes(["C", "F#"], ["Gb", "C"], {
      strict: true,
      order: "set",
      key: C,
      withOctave: false,
    });
    expect(enh.score).toBe(0.75);
    expect(enh.slots).toEqual([1, 0.5]);
    expect(enh.diagnostics.map((d) => d.id)).toEqual(["spell.enharmonic"]);

    const extra = spelledNotes(["C", "E"], ["E", "C", "G"], {
      strict: true,
      order: "set",
      key: C,
      withOctave: false,
    });
    expect(extra.score).toBeCloseTo(2 / 3);
    expect(extra.slots).toEqual([1, 1, 0]);
  });

  test("parseSpelled normalizes Unicode double accidentals, natural signs, spelled words, and octaves", () => {
    const pcs = spelledNotes(
      ["Bbb", "Bbb", "F##", "F##", "C", "F#"],
      ["B♭♭", "B𝄫", "F♯♯", "F𝄪", "C♮", "F sharp"],
      {
        strict: true,
        order: "sequence",
        key: C,
        withOctave: false,
      },
    );
    expect(pcs.score).toBe(1);
    expect(pcs.diagnostics).toEqual([]);

    const oct = spelledNotes(["F#4", "Bbb3", "C4"], ["f♯4", "B𝄫3", "C♮4"], {
      strict: true,
      order: "sequence",
      key: C,
      withOctave: true,
    });
    expect(oct.score).toBe(1);
    expect(oct.diagnostics).toEqual([]);
  });
});

describe("sameRn secondary target quality/case", () => {
  test("rejects wrong target quality/case such as V7/v for V7/V in major", () => {
    expect(sameRn("V7/V", "V7/v", C)).toBe(false);
    expect(sameRn("V7/ii", "V7/II", C)).toBe(false);
    expect(sameRn("V7/V", "V7/V", C)).toBe(true);
    expect(sameRn("V7/vi", "V7/vi", C)).toBe(true);
    const r = rnSlots(["V7/V"], ["V7/v"], C, { inversion: false });
    expect(r.score).toBe(0);
  });
});

describe("refineStaffResult letter-case normalization", () => {
  const ev = (id: string, midi: number, written: string): NEvent => ({
    id,
    track: "staff",
    onset: rat(0),
    dur: rat(1),
    midi,
    written,
    pitchSource: "note-str",
    gain: 0.8,
    locs: [],
  });

  test("lowercase written note f#4 matches F#4 without enharmonic penalty", () => {
    const ref = [ev("r1", 66, "F#4")];
    const ans = [ev("a1", 66, "f#4")];
    const base = {
      score: 1,
      dims: { pitch: { score: 1, weight: 1, n: 1 } },
      diagnostics: [],
      overlay: { answer: [{ id: "a1", ok: true }], missing: [] },
    };
    const res = refineStaffResult(base, ref, ans, { tonic: "G", mode: "major" }, { meter: "4/4" });
    expect(res.score).toBe(1);
    expect(res.diagnostics).toEqual([]);
  });

  test("lowercase enharmonic misspelling gb4 still emits staff.enharmonic", () => {
    const ref = [ev("r1", 66, "F#4")];
    const ans = [ev("a1", 66, "gb4")];
    const base = {
      score: 1,
      dims: { pitch: { score: 1, weight: 1, n: 1 } },
      diagnostics: [],
      overlay: { answer: [{ id: "a1", ok: true }], missing: [] },
    };
    const res = refineStaffResult(base, ref, ans, { tonic: "G", mode: "major" }, { meter: "4/4" });
    expect(res.score).toBe(0.5);
    expect(res.diagnostics.map((d) => d.id)).toEqual(["staff.enharmonic"]);
  });
});

describe("constraints single-quoted string literals", () => {
  test("no-note-names and no-randomness catch single-quoted arguments", () => {
    const base = { starter: "", params: {}, meter: "4/4" as const };
    const [noteRes] = checkConstraints([{ c: "no-note-names" }], {
      ...base,
      code: "mel: note('c4 e4 g4')",
    });
    expect(noteRes?.ok).toBe(false);
    expect(noteRes?.diag?.id).toBe("code.no-note-names");

    const [randRes] = checkConstraints([{ c: "no-randomness" }], {
      ...base,
      code: "drums: s('bd? sd|cp')",
    });
    expect(randRes?.ok).toBe(false);
    expect(randRes?.diag?.id).toBe("code.no-randomness");
  });
});

describe("staffSlip accidental names and unkeyed staff-write", () => {
  test("double sharp and double flat name the actual accidental, never 'flat' for '##'", () => {
    const ds = staffSlip("accidental", "F4", "F##4", 0, C);
    expect(renderFeedback(ds)).toContain("C major has no double sharp on F");
    expect(renderFeedback(ds)).not.toContain("has no flat on F");

    const df = staffSlip("accidental", "B4", "Bbb4", 0, C);
    expect(renderFeedback(df)).toContain("C major has no double flat on B");
  });

  test("key === null omits key-signature rationale and never defaults to C major", () => {
    const acc = staffSlip("accidental", "F4", "F#4", 0, null);
    expect(renderFeedback(acc)).toBe("Note 1: F#4 should be F4: same line or space, different accidental.");
    expect(renderFeedback(acc)).not.toContain("C major");

    const enh = staffSlip("enharmonic", "F#4", "Gb4", 0, null);
    expect(renderFeedback(enh)).not.toContain("C major");
    expect(renderFeedback(enh)).toContain("written F#4 (on the F line or space)");
  });
});
