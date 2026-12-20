// The analysis path against real Strudel 1.2.6 (the grader realm in-process, no lockdown): music facts
// first (which notes, which degrees, which bars), then the links the views rely on.
import { beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { compareCode, evaluateForGrading, initRealm } from "@oak/grader";
import { FULL_LOOP, PLAYGROUND_EXAMPLES } from "./examples.ts";
import { activeAt, buildModel, staffPage, staffPageCount, type WorkbenchModel } from "./model.ts";
import { barChoices, outsideNotes } from "./outside-notes.ts";
import { loopAnchoredWindow } from "./StaffView.tsx";

setDefaultTimeout(30_000);

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

async function model(
  code: string,
  bars: number,
  opts: Partial<Parameters<typeof buildModel>[2]> = {},
): Promise<WorkbenchModel> {
  const result = await evaluateForGrading(code, { mode: "lesson", bars, lint: null });
  const out = buildModel(code, result, { meter: "4/4", key: null, staff: "auto", ...opts });
  if (!out.ok) throw new Error(`${out.error.kind}: ${out.error.message}`);
  return out.model;
}

describe("degrees and spelling", () => {
  test("n('0 2 4 2 0 4 7 ~') in D4 major is D4 F#4 A4 F#4 D4 A4 D5: degrees 1 3 5 3 1 5 1", async () => {
    const ex = PLAYGROUND_EXAMPLES.find((e) => e.id === "degrees-d");
    if (!ex) throw new Error("example missing");
    const m = await model(ex.code, 1, { key: ex.key });
    const pitched = m.events.filter((e) => e.midi !== null);
    expect(pitched.map((e) => e.midi)).toEqual([62, 66, 69, 66, 62, 69, 74]);
    expect(pitched.map((e) => e.label?.name)).toEqual(["D4", "F#4", "A4", "F#4", "D4", "A4", "D5"]);
    expect(pitched.map((e) => e.label?.degree?.label)).toEqual(["1", "3", "5", "3", "1", "5", "1"]);
    expect(pitched.map((e) => e.label?.degree?.syllable)).toEqual([
      "do",
      "mi",
      "sol",
      "mi",
      "do",
      "sol",
      "do",
    ]);
    expect(pitched.map((e) => e.beatLabel)).toEqual(["1", "1&", "2", "2&", "3", "3&", "4"]);
    expect(pitched.every((e) => e.label?.degree?.inKey)).toBe(true);
    expect(m.cps).toBeCloseTo(80 / 4 / 60, 10);
    expect(m.bpm).toBeCloseTo(80, 6);
  });

  test("A minor: the scale's 3rd, 6th and 7th are labelled ♭3 ♭6 ♭7 (major-relative) and are in key", async () => {
    const ex = PLAYGROUND_EXAMPLES.find((e) => e.id === "minor-line");
    if (!ex) throw new Error("example missing");
    const m = await model(ex.code, 1, { key: ex.key });
    expect(m.events.map((e) => e.label?.name)).toEqual(["A3", "B3", "C4", "D4", "E4", "F4", "G4", "A4"]);
    expect(m.events.map((e) => e.label?.degree?.label)).toEqual(["1", "2", "♭3", "4", "5", "♭6", "♭7", "1"]);
    expect(m.events.map((e) => e.label?.degree?.syllable)).toEqual([
      "do",
      "re",
      "me",
      "fa",
      "sol",
      "le",
      "te",
      "do",
    ]);
    expect(m.events.every((e) => e.label?.degree?.inKey)).toBe(true);
  });

  test("without a declared key, the .scale() context is the key", async () => {
    const m = await model('mel: n("0 4").scale("E4:major").s("triangle")', 1);
    expect(m.key).toEqual({ tonic: "E", mode: "major" });
    expect(m.events.map((e) => e.label?.name)).toEqual(["E4", "B4"]);
    expect(m.events.map((e) => e.label?.degree?.label)).toEqual(["1", "5"]);
  });

  test("no key context: note names only", async () => {
    const m = await model('mel: note("c4 eb4").s("triangle")', 1);
    expect(m.key).toBeNull();
    expect(m.events.map((e) => e.label?.name)).toEqual(["C4", "Eb4"]);
    expect(m.events[0]?.label?.degree).toBeUndefined();
  });
});

describe("the full 4-track loop", () => {
  let m: WorkbenchModel;
  beforeAll(async () => {
    m = await model(FULL_LOOP, 4, { key: { tonic: "C", mode: "major" } });
  });

  test("four tracks in source order, 92 BPM, four bars", () => {
    expect(m.tracks).toEqual(["drums", "chords", "bass", "mel"]);
    expect(m.bpm).toBeCloseTo(92, 6);
    expect(m.bars).toBe(4);
  });

  test("bass plays the chord roots in octave 2: D2 G2 C2 A2, one per bar", () => {
    const bass = m.events.filter((e) => e.track === "bass");
    expect(bass.map((e) => e.label?.name)).toEqual(["D2", "G2", "C2", "A2"]);
    expect(bass.map((e) => e.bar)).toEqual([1, 2, 3, 4]);
  });

  test("chord voicings carry their symbol and each note's chord-tone role", () => {
    const chords = m.events.filter((e) => e.track === "chords");
    const bars = [...new Set(chords.map((e) => e.bar))];
    expect(bars).toEqual([1, 2, 3, 4]);
    expect([...new Set(chords.map((e) => e.chordSymbol))]).toEqual(["Dm7", "G7", "C^7", "A7"]);
    // lefthand voicings are rootless: guide tones plus 9ths and 13ths, never a non-chord tone
    const role = (sym: string) =>
      chords
        .filter((e) => e.chordSymbol === sym)
        .map((e) => `${e.label?.name}=${e.chordTone?.label}/${e.chordTone?.kind}`);
    expect(role("Dm7")).toEqual(["C4=7/tone", "E4=9/tension", "F4=3/tone", "A4=5/tone"]);
    expect(role("G7")).toEqual(["B3=3/tone", "E4=13/tension", "F4=7/tone", "A4=9/tension"]);
    expect(role("C^7")).toEqual(["B3=7/tone", "D4=9/tension", "E4=3/tone", "G4=5/tone"]);
    expect(role("A7")).toEqual(["C#4=3/tone", "F#4=13/tension", "G4=7/tone", "B4=9/tension"]);
  });

  test("melody bar 1 outlines Dm7: n 1 3 5 3 = D4 F4 A4 F4, degrees 2 4 6 4 (n is 0-based)", () => {
    const mel = m.events.filter((e) => e.track === "mel" && e.bar === 1);
    expect(mel.map((e) => e.label?.name)).toEqual(["D4", "F4", "A4", "F4"]);
    expect(mel.map((e) => e.label?.degree?.label)).toEqual(["2", "4", "6", "4"]);
  });

  test("drums: bd at beat 1, sd at beat 3, hh on the off-beats; primary range is the drum atom", () => {
    const drums = m.events.filter((e) => e.track === "drums" && e.bar === 1);
    expect(drums.map((e) => [e.s, e.beatLabel])).toEqual([
      ["bd", "1"],
      ["hh", "2&"],
      ["sd", "3"],
      ["hh", "4&"],
    ]);
    for (const e of drums) {
      const p = e.primary[0];
      if (!p) throw new Error("no primary range");
      expect(FULL_LOOP.slice(p.from, p.to)).toBe(e.s as string);
    }
  });

  test('a melody note\'s primary range is its step atom, not .s("triangle") or .scale(...)', () => {
    const first = m.events.find((e) => e.track === "mel");
    if (!first) throw new Error("no melody");
    expect(first.locs.length).toBeGreaterThan(1);
    expect(first.primary.map((r) => FULL_LOOP.slice(r.from, r.to))).toEqual(["1"]);
  });

  test("the staff links every engraved melody note back to its event", () => {
    expect(m.abc).not.toBeNull();
    const mel = m.events.filter((e) => e.track === "mel");
    for (const e of mel) expect(m.abc?.byEvent.has(e.id)).toBe(true);
  });

  test("activeAt wraps the clock into the analysed bars", () => {
    const at = (c: number) =>
      activeAt(m, c)
        .map((id) => m.byId.get(id))
        .filter((e) => e?.track === "mel");
    expect(at(0).map((e) => e?.label?.name)).toEqual(["D4"]);
    expect(at(0.3).map((e) => e?.label?.name)).toEqual(["F4"]);
    expect(at(4.3).map((e) => e?.label?.name)).toEqual(["F4"]);
    expect(activeAt(m, -1)).toEqual([]);
  });
});

describe("duration on the piano roll", () => {
  test("short, silent and joined notes leave their written rhythm intact", async () => {
    const phrase = 'note("e4 e4 f4 g4").s("piano")';
    const plain = await model(phrase, 1);
    const clipped = await model(`${phrase}.clip("0 .5 1 1")`, 1);
    expect(clipped.events.map((e) => e.end)).toEqual([0, 0.375, 0.75, 1]);
    expect(clipped.events.map((e) => e.durRat)).toEqual([
      [0, 1],
      [1, 8],
      [1, 4],
      [1, 4],
    ]);
    expect(activeAt(clipped, 0)).toEqual([]);
    expect(activeAt(clipped, 0.36)).toHaveLength(1);
    expect(activeAt(clipped, 0.38)).toEqual([]);
    expect(clipped.abc?.abc).toBeDefined();
    expect(clipped.abc?.abc).toEqual(plain.abc?.abc);
  });

  test("overlapping notes keep sounding into the next onset without lengthening drum cells", async () => {
    const m = await model('mel: note("c4 d4 e4 f4").legato(1.5)\nkit: s("bd ~ ~ ~").clip(.5)', 1);
    expect(activeAt(m, 0.32)).toHaveLength(2);
    expect(m.events.find((e) => e.track === "kit")?.end).toBe(0.25);
  });
});

describe("failure is data", () => {
  test("a syntax error comes back as ok:false", async () => {
    const code = 'mel: note("c4 e4"';
    const result = await evaluateForGrading(code, { mode: "lesson", bars: 1, lint: null });
    const out = buildModel(code, result, { meter: "4/4", key: null, staff: "auto" });
    expect(out.ok).toBe(false);
  });

  test("staff: false skips notation", async () => {
    const m = await model('note("c4")', 1, { staff: false });
    expect(m.abc).toBeNull();
    expect(m.score).toBeNull();
  });
});

describe("the feedback demo's comparison (the grader's compareCode, melody mode)", () => {
  test("degrees-d against its target: one wrong degree at bar 1 beat 4, the target F#4 as a ghost", async () => {
    const ex = PLAYGROUND_EXAMPLES.find((e) => e.id === "degrees-d");
    if (!ex?.target) throw new Error("example missing");
    const lint = {
      profile: "studio" as const,
      unlocked: new Set<never>(),
      allowPreview: true,
      meter: ex.meter,
      key: ex.key,
    };
    const run = (learnerCode: string) =>
      compareCode({
        learnerCode,
        target: { kind: "code", code: ex.target as string },
        fromBar: 1,
        bars: 1,
        mode: "melody",
        key: ex.key,
        meter: ex.meter,
        lint,
      });
    const r = await run(ex.code);
    expect(r.status).toBe("fail");
    const wrong = r.diagnostics.filter((d) => d.id === "melody.wrong-degree");
    expect(wrong.map((d) => [d.where?.bar, d.where?.beat])).toEqual([[1, 4]]);
    // D5 (degree 1) was played where the target has F#4 (degree 3).
    expect(r.overlay?.missing.map((e) => e.midi) ?? []).toContain(66);
    expect((await run(ex.target)).status).toBe("pass");
  });
});

describe("long loops page the staff (runtime review: 64 bars)", () => {
  test("64 bars engrave as 8 pages of 8; page 3 is bars 17–24 with the real notes and IDs", async () => {
    const ex = PLAYGROUND_EXAMPLES.find((e) => e.id === "long-64");
    if (!ex) throw new Error("example missing");
    const m = await model(ex.code, 64, { key: ex.key });
    expect(m.bars).toBe(64);
    const src = m.staffSource;
    if (!src) throw new Error("no staff source");
    expect(staffPageCount(src)).toBe(8);
    // Page 0 is the model's own engraving.
    expect(staffPage(src, 0).abc?.abc).toBe(m.abc?.abc);
    const p = staffPage(src, 2);
    expect(p.startBar).toBe(16);
    expect(p.bars).toBe(8);
    expect(p.error).toBeNull();
    const ids = p.abc?.idMap.flatMap((e) => e.eventIds) ?? [];
    expect(ids.length).toBeGreaterThan(0);
    // Every engraved event is one of the model's events in bars 17–24.
    for (const id of ids) {
      const e = m.byId.get(id);
      expect(e).toBeDefined();
      expect(e?.bar).toBeGreaterThanOrEqual(17);
      expect(e?.bar).toBeLessThanOrEqual(24);
    }
    // Bar 17's melody is degrees (16 + 2j) mod 8 = 0 2 4 6 0 2 4 6 in C4 major: C4 E4 G4 B4 C4 E4 G4 B4.
    const bar17 = m.events.filter((e) => e.track === "mel" && e.bar === 17).map((e) => e.midi);
    expect(bar17).toEqual([60, 64, 67, 71, 60, 64, 67, 71]);
    const engraved = new Set(ids);
    for (const e of m.events.filter((x) => x.track === "mel" && x.bar === 17))
      expect(engraved.has(e.id)).toBe(true);
    // Past the end clamps to the last page.
    expect(staffPage(src, 99).startBar).toBe(56);
    // Only the page that ends the piece ends with the final barline; the others close with a plain one.
    expect(m.abc?.abc).not.toContain("|]");
    expect(p.abc?.abc).not.toContain("|]");
    expect(staffPage(src, 7).abc?.abc.trimEnd()).toMatch(/\|\]$/m);

    // Unaligned 8-bar loop (e.g. U16.L05 S6 looping bars 37–44 of 64) anchors onto one page instead of slicing across 33–40 / 41–48.
    const anchored = loopAnchoredWindow(36, 8, 8, 64, false);
    expect(anchored).toEqual({ startBar: 36, bars: 8 });
    const loopPage = staffPage(src, 4, anchored ?? undefined);
    expect(loopPage.startBar).toBe(36);
    expect(loopPage.bars).toBe(8);
    expect(loopPage.error).toBeNull();
    const loopIds = loopPage.abc?.idMap.flatMap((e) => e.eventIds) ?? [];
    expect(loopIds.length).toBeGreaterThan(0);
    for (const id of loopIds) {
      const e = m.byId.get(id);
      expect(e?.bar).toBeGreaterThanOrEqual(37);
      expect(e?.bar).toBeLessThanOrEqual(44);
    }
    // Aligned loops, 1-page pieces, or loops wider than pageBars stay on standard pagination.
    expect(loopAnchoredWindow(32, 8, 8, 64, false)).toBeNull();
    expect(loopAnchoredWindow(1, 2, 8, 4, false)).toBeNull();
    expect(loopAnchoredWindow(36, 12, 8, 64, false)).toBeNull();
  });
});

test("chord-tone guidance follows the chosen grouping, including the other uses of a shared pitch", async () => {
  const song = `const call = note("d5 d5 d5 d5 d5 d5 d5")
melody: arrange([2, call]).s("piano")
chords: chord("<C Dm>").voicing().s("rhodes")`;
  const regular = await model(song, 2, { meter: "7/8", key: { tonic: "C", mode: "major" } });
  const first = outsideNotes(regular);
  expect(first.map((p) => p.note.beat)).toEqual([1, 3, 5]);
  expect(first.map((p) => p.note.beatLabel)).toEqual([
    "1 in group 1 (eighth 1)",
    "1 in group 2 (eighth 3)",
    "1 in group 3 (eighth 5)",
  ]);
  if (!first[1]) throw Error("missing second accent");
  const uses = barChoices(regular, first[1].note);
  expect(uses.count).toBe(2);
  expect(uses.bars.map((b) => b.label)).toEqual(["Bar 1 · C/E", "Bar 2 · Dm"]);
  const changed = await model(song, 2, {
    meter: { ...regular.meter, grouping: [3, 2, 2] },
    key: regular.key,
  });
  expect(outsideNotes(changed).map((p) => p.note.beat)).toEqual([1, 4, 6]);
  expect(changed.harmony?.strong).toEqual({ total: 6, chordTones: 3 });

  const sharpSong = `melody: note("f#4 g4").s("piano")\nchords: chord("C").voicing().s("rhodes")`;
  const sharpModel = await model(sharpSong, 1, { meter: "4/4", key: { tonic: "G", mode: "major" } });
  const sharpOutside = outsideNotes(sharpModel);
  expect(sharpOutside[0]?.name).toBe("F♯4");
  expect(sharpOutside[0]?.label).toContain("F♯4");
});

test("staffPage preserves explicit authored lead-sheet chart symbols and title on page 0 (U07.L09)", async () => {
  const { chordLabelTexts } = await import("@oak/notation");
  const hook = `setcpm(80/3)
chords: n("<~ [-7,-3,2] [-7,-3,2] [-2,0,3] [-7,-3,2] [-7,-3,2] [-7,-3,2] [-3,-1,1]>").scale("F3:major").s("piano").gain(.6)
mel: n("<[~ ~ -3] [0@2 [2 0]] [2@2 1] [0@2 -2] [-3@2 -3] [0@2 [2 0]] [2@2 1] [4@2 ~]>").scale("F4:major").s("piano")`;
  const m = await model(hook, 8, {
    meter: "3/4",
    key: { tonic: "F", mode: "major" },
    pickup: { units: [1, 1] },
  });
  const base = m.staffSource;
  expect(base).not.toBeNull();
  if (!base) return;
  const chart = [
    { bar: 1, beat: 1, symbol: "F" },
    { bar: 2, beat: 1, symbol: "F" },
    { bar: 3, beat: 1, symbol: "Bb" },
    { bar: 4, beat: 1, symbol: "F" },
    { bar: 5, beat: 1, symbol: "F" },
    { bar: 6, beat: 1, symbol: "F" },
    { bar: 7, beat: 1, symbol: "C" },
  ];
  const page0 = staffPage(
    {
      ...base,
      staff: "lead",
      split: "register",
      chordLabels: chart,
      chordSet: { symbols: true, romans: false },
      title: "Amazing Grace",
    },
    0,
  );
  expect(page0.error).toBeNull();
  expect(page0.abc?.abc).toContain("T:Amazing Grace");
  expect(page0.score ? chordLabelTexts(page0.score).symbols : []).toEqual([
    "F",
    "F",
    "Bb",
    "F",
    "F",
    "F",
    "C",
  ]);
});
