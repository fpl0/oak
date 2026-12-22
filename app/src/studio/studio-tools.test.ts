import { describe, expect, test } from "bun:test";
import { evalHeadless } from "@oak/grader/testing";
import { METERS } from "@oak/theory";
import { ONBOARDING_LOOP, withEdit } from "../onboarding/loop.ts";
import {
  addLine,
  addPianoScale,
  compareStarter,
  describeEnding,
  emptyScore,
  FIRST_BEAT,
  FIRST_NOTES,
  firstLine,
  pianoEnding,
  rhythmChange,
  rhythmStart,
  showSlot,
  starterPhrase,
  starterPlan,
  studioStage,
} from "./studio-tools.ts";

test("compare one changed beat at the actual tempo, including rests and octave changes", async () => {
  for (const [pitch, cue, end] of [
    ["c4", "C4 now repeats", 60],
    ["c5", "higher than G4", 72],
    ["a3", "rise to C4", 57],
    ["~", "last beat silent", null],
  ] as const) {
    const source = addLine("setcpm(111/4)\n\n// g4", FIRST_NOTES);
    const mine = source.replace('g4")', `${pitch}")`);
    const comparison = compareStarter(mine, "4/4");
    if (!comparison) throw Error(mine);
    expect(comparison.original).toBe(source);
    expect(comparison.effect).toContain(cue);
    const play = await evalHeadless(mine, 1);
    expect(play.events.map((e) => e.midi)).toEqual([60, 62, 64, ...(end === null ? [] : [end])]);
  }
  expect(compareStarter(FIRST_NOTES, "4/4")).toBeNull();
  expect(compareStarter(FIRST_NOTES.replace("e4", "f4"), "4/4")).toBeNull();
});

describe("The Studio grows with the musician", () => {
  test("initial tools follow the course even when Oak supplied a fully arranged backing", () => {
    const old = ONBOARDING_LOOP;
    const versions: [string, string][] = [
      ["U00.L01", "notes"],
      ["U00.L02", "notes"],
      ["U01.L04", "layers"],
      ["U01.L10", "layers"],
      ["U02.L02", "layers"],
      ["U05.L01", "harmony"],
      ["U09.L01", "arrangement"],
      ["U12.L03", "arrangement"],
      ["U13.L02", "production"],
      ["J1.L01", "production"],
      ["R2.L02", "production"],
    ];
    for (const [lesson, expected] of versions) {
      expect(studioStage(new Set([lesson]), withEdit(old, 0), false, old)).toBe(expected);
    }
    expect(studioStage(new Set(), old, true, old)).toBe("layers");
    expect(showSlot("notes", "matched-compare")).toBe(true);
    expect(showSlot("notes", "sound-tools")).toBe(false);
    expect(showSlot("harmony", "variation")).toBe(true);
    expect(showSlot("arrangement", "cards")).toBe(true);
    expect(showSlot("notes", "cards")).toBe(false);
    expect(showSlot("notes", "cards", true)).toBe(true);
    expect(showSlot("notes", "catalog-lines")).toBe(true);
  });

  test("new music can bring in tools before their lesson", () => {
    const stage = (code: string) => studioStage(new Set(), code, false);
    expect(stage(FIRST_NOTES)).toBe("notes");
    expect(stage(addLine(FIRST_NOTES, FIRST_BEAT))).toBe("layers");
    expect(stage(addLine(FIRST_NOTES, 'chords: chord("<Am D>").voicing()'))).toBe("harmony");
    expect(stage('mel: arrange([2, note("c3")],[2,note("e3")])')).toBe("arrangement");
    expect(stage(`${FIRST_NOTES}.delay(.3)`)).toBe("production");
    expect(stage(`// arrange() .delay(.2)\n${FIRST_NOTES}`)).toBe("notes");
  });

  test("a note edit in the opening loop never selects the octave, a rest or an effect", () => {
    for (let i = 0; i < 8; i++) {
      const code = withEdit(ONBOARDING_LOOP, i);
      const end = pianoEnding(code);
      expect(end).not.toBeNull();
      if (end) {
        expect(code.slice(end.from, end.to)).toBe(String(i));
        expect(code.slice(0, end.from) + end.next + code.slice(end.to)).toBe(withEdit(code, i === 0 ? 7 : 0));
      }
    }
    for (const other of ["~", "4 3", "11", "-2", ""]) {
      expect(pianoEnding(withEdit(ONBOARDING_LOOP, other))).toBeNull();
    }
    expect(pianoEnding(ONBOARDING_LOOP.replace("C4:major", "C4:minor"))).toBeNull();
    expect(pianoEnding(FIRST_NOTES)).toBeNull();
  });

  test("the return to the opening note follows both pitches, including two Cs an octave apart", () => {
    const low = pianoEnding(withEdit(ONBOARDING_LOOP, 0));
    const high = pianoEnding(withEdit(ONBOARDING_LOOP, 7));
    const start = pianoEnding(ONBOARDING_LOOP);
    const changed = pianoEnding(withEdit(ONBOARDING_LOOP, 7).replace("[4 ~ 2 4 5", "[~ ~ 7 4 5"));
    if (!low || !high || !start || !changed) throw Error("missing the opening line");
    expect(describeEnding(low, high)).toContain("one octave above the C at 0");
    expect(describeEnding(low, high)).toContain("the original rises and yours falls");
    expect(describeEnding(high, low)).toContain("one octave below the C at 7");
    expect(describeEnding(start, low)).toContain("the original repeats the note and yours rises");
    expect(describeEnding(high, changed)).toContain("yours repeats the note");
  });

  test("move the note compares the actual pitch and beat in bar four without changing the band", async () => {
    const source = withEdit(ONBOARDING_LOOP, 0).replace("[0 ~ ~ 2]", "[0 ~ 2 ~]");
    const start = rhythmStart(source);
    if (!start) throw Error("missing the opening rhythm");
    const edit = (value: string) => source.slice(0, start.from) + value + source.slice(start.to);
    expect(source.slice(start.from, start.to)).toBe("0 ~ ~ ~");
    expect(rhythmChange(start, source)?.moved).toBe(false);
    expect(rhythmChange(start, edit("~ ~ ~ ~"))?.text).toContain("no notes");
    expect(rhythmChange(start, edit("~ ~ 7 ~"))?.text).toContain("pitch changed");
    expect(rhythmChange(start, edit("0 ~ 0 ~"))?.text).toContain("2 notes");
    expect(rhythmChange(start, edit("~ ~ 0"))?.text).toContain("four beats");
    expect(rhythmChange(start, edit("~ [~ 0] ~ ~"))).toBeNull();
    expect(rhythmChange(start, source.replace("hh*8", "hh*4"))).toBeNull();
    expect(rhythmStart(edit("0 ~ 0 ~"))).toBeNull();
    expect(rhythmStart(`${source}.slow(2)`)).toBeNull();
    for (const [i, cell] of ["~ 0 ~ ~", "~ ~ 0 ~", "~ ~ ~ 0"].entries()) {
      const code = edit(cell);
      const result = rhythmChange(start, code);
      expect(result?.moved).toBe(true);
      expect(result?.text).toContain(`beat 1 to beat ${i + 2}`);
      expect(rhythmStart(code)?.beat).toBe(i + 2);
      const last = (await evalHeadless(code, 4)).events.filter((e) => e.track === "mel" && e.onset >= 3);
      expect(last.map((e) => [e.onset, e.midi])).toEqual([[3 + (i + 1) / 4, 60]]);
    }
  });

  test("the opening numbers become pitches only after a scale, without changing any timing", async () => {
    const bare = 'setcpm(90/4)\n\nmel: n("<[0 2 3 ~] [3 2 ~ 0]>").s("piano")';
    const fixed = addPianoScale(bare);
    if (!fixed) throw Error("missing suggestion");
    const a = (await evalHeadless(bare, 2)).events;
    const b = (await evalHeadless(fixed, 2)).events;
    expect(a.map((e) => e.midi)).toEqual(Array(6).fill(null));
    expect(b.map((e) => e.midi)).toEqual([60, 64, 65, 65, 64, 60]);
    expect(a.map((e) => e.onset)).toEqual(b.map((e) => e.onset));
    for (const skip of [
      fixed,
      bare.replace("mel:", "// mel:"),
      bare.replace("piano", "hh"),
      `${bare}\n.scale("D4:minor")`,
      `${bare}.note("g4")`,
    ])
      expect(addPianoScale(skip)).toBeNull();
  });

  test("adding the four notes preserves tempo, comments and handwritten music", () => {
    const start = "// this is mine\nsetcpm(101/4)\n";
    expect(emptyScore(start)).toBe(true);
    const song = addLine(start, FIRST_NOTES);
    expect(song.startsWith(start)).toBe(true);
    expect(emptyScore(song)).toBe(false);
    const r = firstLine(song);
    expect(r && song.slice(r.from, r.to)).toBe("g4");
    expect(firstLine(addLine(song, FIRST_BEAT))).toBeNull();
    expect(emptyScore('mel: note("c4") // hi')).toBe(false);
    expect(firstLine(`// ${FIRST_NOTES}`)).toBeNull();
  });
});

test("an improvised two-note pickup to the new bar still has a safe last note", () => {
  const varied = ONBOARDING_LOOP.replace("[4 ~ ~ ~]", "[2 ~ 0 ~]");
  const end = pianoEnding(varied);
  expect(end?.note).toBe("C");
  expect(end && varied.slice(end.from, end.to)).toBe("0");
});
test("the guided starter puts one pitched note on each tempo pulse across all meters", async () => {
  for (const spec of Object.values(METERS)) {
    const id = spec.id;
    const { melody, beat, gap, kicks } = starterPlan(id);
    const score = addLine(`setcpm(105/${spec.unitsPerBar})`, melody);
    const r = firstLine(score, id);
    expect(r && score.slice(r.from, r.to)).toBe("g4");
    const both = addLine(score, beat);
    expect(starterPhrase(both, id)?.beat).toBe("gap");
    expect(starterPhrase(both.replace("~", "bd"), id)?.beat).toBe("filled");
    const { events } = await evalHeadless(both, 1);
    const mel = events.filter((e) => e.track === "mel");
    const drums = events.filter((e) => e.track === "drums");
    expect(mel).toHaveLength(spec.unitsPerBar);
    expect(drums).toHaveLength(spec.unitsPerBar - 1);
    for (const [i, n] of mel.entries()) expect(n.onset).toBeCloseTo(i / spec.unitsPerBar, 5);
    expect(drums.filter((e) => e.s === "bd")).toHaveLength(kicks - 1);
    expect(drums.some((e) => Math.round(e.onset * spec.unitsPerBar) === gap - 1)).toBe(false);
  }
});
