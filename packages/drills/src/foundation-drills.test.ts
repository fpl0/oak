// Generated practice for ideas a foundation review found taught and graded once, then never practised again by ear
// (review findings D-01, D-02, C-02): (W1) major pentatonic, minor pentatonic or blues scale by ear (U11.L01–L03);
// (W2) the bass's approach note into the next chord (U08.L03); (W3) the five seventh qualities of U12 voiced as a
// band plays them over the root (U12.L06); (W5) melodic dictation on the staff grades the length of every note; and
// (W6) "Read and tap" reads the first tie (over the bar line, U07.L05) and dotted half (3/4, U07.L09) where U07 meets
// them, ahead of U13.L03's dotted quarter, ties across the beat and pushes.
// Every test runs the real generators, seeded, over many trials, and reads the answer back with @oak/theory.
import { describe, expect, test } from "bun:test";
import type { Answer, ChordQuality, FamilyDef, KeySpec, LessonDef, Trial } from "@oak/content-kit";
import {
  type ApproachKind,
  approachKind,
  chordOf,
  degreeSemitones,
  identifyChord,
  scalePcs,
} from "@oak/theory";
import U08L03 from "../../../content/core/U08/L03/lesson.ts";
import U11L01 from "../../../content/core/U11/L01/lesson.ts";
import U11L02 from "../../../content/core/U11/L02/lesson.ts";
import U11L03 from "../../../content/core/U11/L03/lesson.ts";
import { defaultOrder } from "../../../content/syllabus.ts";
import { FAMILIES } from "./catalog/families.ts";
import { bindFamily, DEFAULT_PROFILE, generateTrial, maxOpenLevel, planSet } from "./engine.ts";
import { COLOUR_TONICS, SCALE_COLOURS } from "./gen/key.ts";
import { SIDE_OF_KIND } from "./gen/nct.ts";
import { gradeCodeTrial } from "./grade.ts";
import { keyAccidentals, mod, parsePc, spellMidi } from "./kernel.ts";
import { trialSeed } from "./rng.ts";

const fam = (id: string): FamilyDef => FAMILIES.find((f) => f.id === id) as FamilyDef;
const allCats = (def: FamilyDef): string[] => def.categories.map((c) => c.id);
const rank = (id: string): number => {
  const i = defaultOrder.indexOf(id as never);
  return i < 0 ? Number.POSITIVE_INFINITY : i;
};
function stateAt(def: FamilyDef, lesson: string) {
  const open = def.categories.filter((c) => rank(c.unlockAt) <= rank(lesson)).map((c) => c.id);
  const completed = defaultOrder.slice(0, rank(lesson) + 1) as string[];
  return { open, maxLevel: maxOpenLevel(def, open, completed) };
}
const trial = (
  def: FamilyDef,
  level: number,
  category: string,
  i: number,
  tag = "foundation",
  open: readonly string[] = allCats(def),
) =>
  generateTrial(
    bindFamily(def),
    { index: i, family: def.id, level, category, seed: trialSeed(def.id, `${tag}-${level}-${category}`, i) },
    DEFAULT_PROFILE,
    open,
  ) as Trial<Answer>;
const events = (t: Trial<Answer>, track: string) =>
  t.events.filter((e) => e.track === track).sort((a, b) => a.onset[0] / a.onset[1] - b.onset[0] / b.onset[1]);
const onsetOf = (e: { onset: readonly [number, number] }) => e.onset[0] / e.onset[1];
/** The share of each answer in a list, for balance checks. */
function shares(answers: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const a of answers) out[a] = (out[a] ?? 0) + 1 / answers.length;
  return out;
}
/** The srs links of a lesson step's exercise. */
const srsOf = (lesson: LessonDef, step: string): string[] =>
  (lesson.steps.find((s) => s.id === step)?.exercise?.srs ?? []).map((l) => `${l.family}:${l.mode}`);

// --- W1: major pentatonic, minor pentatonic or blues scale by ear -------------------------------------

const COLOURS = ["major scale", "major pentatonic", "minor pentatonic", "blues"] as const;
/** The scale an answer names, as @oak/theory knows it. */
const MODE_OF: Record<string, KeySpec["mode"]> = {
  "major scale": "major",
  "major pentatonic": "major pentatonic",
  "minor pentatonic": "minor pentatonic",
  blues: "blues",
};
/** Semitones above home of the riff (the `mel` track), from what sounds. */
const riffSemis = (t: Trial<Answer>) => {
  const home = parsePc((t.params.key as KeySpec).tonic).pc;
  return events(t, "mel").map((e) => mod((e.midi as number) - home, 12));
};
/**
 * The answer as @oak/theory reads the riff: among the offered scales on the trial's home, those that hold every note
 * heard; of those, the one with the fewest notes (a riff with no 4 and no 7 is the major pentatonic, though the major
 * scale holds it too; a riff with no ♭5 is the minor pentatonic, though the blues scale holds it too). `null` when
 * two scales of the same size fit.
 */
function colourByTheory(t: Trial<Answer>): string | null {
  const tonic = (t.params.key as KeySpec).tonic;
  const heard = new Set(events(t, "mel").map((e) => mod(e.midi as number, 12)));
  const fits = (t.params.options as string[])
    .map((o) => ({ o, pcs: new Set<number>(scalePcs({ tonic, mode: MODE_OF[o] as KeySpec["mode"] })) }))
    .filter(({ pcs }) => [...heard].every((pc) => pcs.has(pc)))
    .sort((a, b) => a.pcs.size - b.pcs.size);
  if (fits.length === 0) return null;
  if (fits.length > 1 && fits[0]?.pcs.size === fits[1]?.pcs.size) return null;
  return fits[0]?.o ?? null;
}

describe("W1: which scale, by ear (fam.key.mode level 2, U11.L01–L03)", () => {
  const def = fam("fam.key.mode");

  test("each colour opens with its lesson, in level 2 only, and is offered only once open", () => {
    expect(stateAt(def, "U10.L08").open.filter((c) => c in SCALE_COLOURS)).toEqual([]);
    expect(stateAt(def, "U11.L01").open.filter((c) => c in SCALE_COLOURS)).toEqual([
      "major scale",
      "major pentatonic",
    ]);
    expect(stateAt(def, "U11.L02").open.filter((c) => c in SCALE_COLOURS)).toEqual([
      "major scale",
      "major pentatonic",
      "minor pentatonic",
    ]);
    expect(stateAt(def, "U11.L03").open.filter((c) => c in SCALE_COLOURS)).toEqual([...COLOURS]);
    def.levels.forEach((l, i) => {
      const has = COLOURS.filter((c) => l.categories.includes(c));
      expect([i + 1, has]).toEqual([i + 1, i === 1 ? [...COLOURS] : []]);
    });
    // Level 2 still opens with harmonic minor (U10.L06) and level 3 still waits for U14.L03.
    expect(stateAt(def, "U10.L06").maxLevel).toBe(2);
    expect(stateAt(def, "U14.L02").maxLevel).toBe(2);
    expect(stateAt(def, "U14.L03").maxLevel).toBe(4);
    for (const [lesson, want] of [
      ["U11.L01", ["major scale", "major pentatonic"]],
      ["U11.L02", ["major scale", "major pentatonic", "minor pentatonic"]],
      ["U11.L03", [...COLOURS]],
    ] as const) {
      const { open } = stateAt(def, lesson);
      for (const cat of want)
        for (let i = 0; i < 50; i++) {
          const t = trial(def, 2, cat, i, `open-${lesson}`, open);
          expect([lesson, cat, i, t.params.options]).toEqual([lesson, cat, i, [...want]]);
        }
    }
  });

  for (const colour of COLOURS)
    test(`${colour}: 2,000 riffs sound the note that tells it, and @oak/theory reads the answer from them`, () => {
      const third = degreeSemitones(colour.startsWith("major") ? "3" : "b3");
      const other = degreeSemitones(colour.startsWith("major") ? "b3" : "3");
      const four = degreeSemitones("4");
      const flatFive = degreeSemitones("b5");
      const five = degreeSemitones("5");
      const seven = degreeSemitones("7");
      for (let i = 0; i < 2000; i++) {
        const t = trial(def, 2, colour, i);
        const semis = riffSemis(t);
        const where: unknown[] = [colour, i, semis.join(" ")];
        expect([...where, t.expected.choice]).toEqual([...where, [colour]]);
        expect([...where, colourByTheory(t)]).toEqual([...where, colour]);
        // 3 or ♭3 within the first four notes, and never the other one.
        expect([...where, semis.slice(0, 4).includes(third), semis.includes(other)]).toEqual([
          ...where,
          true,
          false,
        ]);
        const pairs = semis.slice(1).map((s, k) => [semis[k] as number, s].sort((a, b) => a - b).join("-"));
        if (colour === "major scale")
          expect([...where, semis.includes(four) && semis.includes(seven)]).toEqual([...where, true]);
        if (colour === "major pentatonic")
          // No 4 and no 7, and a jump the major scale would fill: 3 to 5, or 6 to the octave (or 1 down to 6).
          expect([
            ...where,
            semis.includes(four) || semis.includes(seven),
            pairs.some((p) => ["4-7", "0-9"].includes(p) || p === "9-12"),
          ]).toEqual([...where, false, true]);
        if (colour === "minor pentatonic")
          // No ♭5, and 4 straight to 5 (or back), where the blues scale would squeeze ♭5 in.
          expect([...where, semis.includes(flatFive), pairs.includes(`${four}-${five}`)]).toEqual([
            ...where,
            false,
            true,
          ]);
        if (colour === "blues")
          // The ♭5, next to 4 or 5 as a blue note sits.
          expect([
            ...where,
            pairs.includes(`${four}-${flatFive}`) || pairs.includes(`${flatFive}-${five}`),
          ]).toEqual([...where, true]);
        // Over home: the bass holds the tonic.
        for (const e of events(t, "bass"))
          expect([
            ...where,
            mod((e.midi as number) - parsePc((t.params.key as KeySpec).tonic).pc, 12),
          ]).toEqual([...where, 0]);
      }
    });

  test("only the notes differ: one seed gives every colour the same key, register, tempo, sound and rhythm", () => {
    for (let i = 0; i < 300; i++) {
      const ts = COLOURS.map((c) =>
        generateTrial(
          bindFamily(def),
          { index: i, family: def.id, level: 2, category: c, seed: trialSeed(def.id, "matched", i) },
          DEFAULT_PROFILE,
          allCats(def),
        ),
      );
      const shape = (t: Trial<unknown>) => ({
        tonic: (t.params.key as KeySpec).tonic,
        bpm: t.params.bpm,
        bass: events(t as Trial<Answer>, "bass").map((e) => [e.midi, e.onset, e.dur, e.s]),
        rhythm: events(t as Trial<Answer>, "mel").map((e) => [e.onset, e.dur, e.s]),
        // The register: the riff's home note (its first note less its distance above home).
        home:
          (events(t as Trial<Answer>, "mel")[0]?.midi as number) -
          ((t.params.semis as number[])[0] as number),
      });
      const first = shape(ts[0] as Trial<unknown>);
      for (const [k, t] of ts.entries()) {
        expect([i, COLOURS[k], shape(t)]).toEqual([i, COLOURS[k], first]);
        const mel = events(t as Trial<Answer>, "mel").map((e) => e.midi as number);
        const lo = Math.min(...mel);
        expect([i, COLOURS[k], Math.max(...mel) - lo <= 12]).toEqual([i, COLOURS[k], true]);
      }
      // And the notes do differ between the colours.
      expect(new Set(ts.map((t) => riffSemis(t as Trial<Answer>).join(" "))).size).toBeGreaterThan(1);
    }
  });

  test("balanced: in review sets every open colour comes up about equally, in sharp and flat keys", () => {
    const runtime = bindFamily(def);
    const answers: string[] = [];
    const tonics = new Set<string>();
    for (let s = 0; s < 600; s++) {
      const plan = planSet(runtime, {
        family: def.id,
        setId: `balance-${s}`,
        level: 2,
        openCategories: stateAt(def, "U11.L03").open,
        categoryStats: {},
        blockedRemaining: 0,
        quiet: false,
      });
      for (const spec of plan.trials.filter((x) => x.level === 2 && x.category in SCALE_COLOURS)) {
        const t = generateTrial(runtime, spec, DEFAULT_PROFILE, stateAt(def, "U11.L03").open);
        answers.push(String(t.expected.choice?.[0]));
        tonics.add((t.params.key as KeySpec).tonic);
      }
    }
    const share = shares(answers);
    for (const c of COLOURS) expect([c, (share[c] ?? 0) > 0.18 && (share[c] ?? 0) < 0.32]).toEqual([c, true]);
    expect([...tonics].sort()).toEqual([...COLOUR_TONICS].sort());
    const signs = [...tonics].map((x) => Math.sign(keyAccidentals({ tonic: x, mode: "major" })));
    expect(signs).toContain(1);
    expect(signs).toContain(-1);
  });

  test("U11.L01–L03's ear steps review it (the spelling family stays on U11.L03 beside it)", () => {
    expect(srsOf(U11L01 as LessonDef, "S5")).toEqual(["fam.key.mode:review-if-due"]);
    expect(srsOf(U11L02 as LessonDef, "S5")).toContain("fam.key.mode:review-if-due");
    expect(srsOf(U11L03 as LessonDef, "S5")).toEqual([
      "fam.key.mode:review-if-due",
      "fam.key.scale-spell:review-if-due",
    ]);
  });
});

// --- W2: the bass's approach note -----------------------------------------------------------------

describe("W2: which side does the approach note come from (fam.mel.nct, U08.L03)", () => {
  const def = fam("fam.mel.nct");

  test("the approach category opens at U08.L03, and the non-chord-tone trials never offer it", () => {
    expect(stateAt(def, "U08.L02").open).not.toContain("approach");
    expect(stateAt(def, "U08.L03").open).toContain("approach");
    expect(def.levels.map((l) => l.categories.includes("approach"))).toEqual([false, true, true, true]);
    for (const cat of ["passing", "neighbour", "appoggiatura", "suspension"])
      for (let i = 0; i < 40; i++)
        expect([cat, i, (trial(def, 2, cat, i).params.options as string[]).includes("approach")]).toEqual([
          cat,
          i,
          false,
        ]);
    expect(srsOf(U08L03 as LessonDef, "S5")).toEqual(["fam.mel.nct:review-if-due"]);
  });

  test("3,000 trials: the answer is what @oak/theory's approachKind reads in the notes; balanced; sharp and flat keys; in-key half steps", () => {
    const answers: string[] = [];
    let diatonic = 0;
    let diatonicHalf = 0;
    const signs = new Set<number>();
    for (let i = 0; i < 3000; i++) {
      const t = trial(def, 2, "approach", i);
      const key = t.params.key as KeySpec;
      const bass = events(t, "bass");
      // Beat 4 of bar 2 is the approach, bar 3's downbeat the new root; bar 2's own root plays on beats 1 and 3.
      const tone = bass.find((e) => Math.abs(onsetOf(e) - 1.75) < 1e-9);
      const root2 = bass.find((e) => Math.abs(onsetOf(e) - 1) < 1e-9);
      const target = bass.find((e) => Math.abs(onsetOf(e) - 2) < 1e-9);
      const where: unknown[] = [i, key.tonic, tone?.midi, target?.midi];
      expect([...where, Boolean(tone && root2 && target)]).toEqual([...where, true]);
      const tm = target?.midi as number;
      const am = tone?.midi as number;
      expect([...where, mod(am - (root2?.midi as number), 12) !== 0]).toEqual([...where, true]);
      // The target chord as theory reads the bar-3 chord over its bass.
      const bar3 = events(t, "chords")
        .filter((e) => onsetOf(e) >= 2)
        .map((e) => e.midi as number);
      const chord = identifyChord([tm, ...bar3])[0];
      expect([...where, chord?.rootPc]).toEqual([...where, mod(tm, 12)]);
      const target3 = chordOf(spellMidi(tm, key).pc, chord?.quality as ChordQuality);
      const kind = approachKind(am, target3, key) as ApproachKind;
      const side = SIDE_OF_KIND[kind];
      expect([...where, t.expected.choice]).toEqual([...where, [side]]);
      expect([...where, t.params.options]).toEqual([...where, ["above", "below", "outside"]]);
      const step = Math.abs(am - tm);
      const inKey = scalePcs(key).includes(mod(am, 12) as never);
      if (side === "outside") expect([...where, step, inKey]).toEqual([...where, 1, false]);
      else {
        diatonic++;
        expect([...where, step >= 1 && step <= 2, inKey]).toEqual([...where, true, true]);
        if (step === 1) diatonicHalf++;
      }
      answers.push(side as string);
      signs.add(Math.sign(keyAccidentals(key)));
    }
    const share = shares(answers);
    for (const s of ["above", "below", "outside"])
      expect([s, (share[s] ?? 0) > 0.27 && (share[s] ?? 0) < 0.4]).toEqual([s, true]);
    // A half step is not the answer by itself: about a quarter of the steps in the key are half steps (E into F).
    expect(diatonicHalf / diatonic).toBeGreaterThan(0.15);
    expect([...signs].sort()).toEqual([-1, 0, 1]);
  });

  test("pinned: E into F in C major is a step below in the key, F♯ into G is the half step from outside", () => {
    const C: KeySpec = { tonic: "C", mode: "major" };
    expect(SIDE_OF_KIND[approachKind(40, chordOf("F", "maj"), C) as ApproachKind]).toBe("below");
    expect(SIDE_OF_KIND[approachKind(42, chordOf("G", "maj"), C) as ApproachKind]).toBe("outside");
    expect(SIDE_OF_KIND[approachKind(47, chordOf("A", "min"), C) as ApproachKind]).toBe("above");
  });
});

// --- W3: seventh qualities over the root, voiced any way -----------------------------------------------

describe("W3: the five sevenths of U12 over the root in the bass (fam.chd.quality-7th level 5, U12.L06)", () => {
  const def = fam("fam.chd.quality-7th");
  const FIVE = ["maj7", "7", "m7", "m7b5", "dim7"];

  test("level 5 is the core's: the five qualities from U12.L06, before the jazz qualities of level 6", () => {
    expect(def.levels[4]?.categories).toEqual(FIVE);
    expect(def.levels[4]?.rootBass).toBe(true);
    expect(def.levels[5]?.categories).toEqual([...FIVE, "mMaj7", "6", "m6"]);
    expect(def.unlock.levelGates).toEqual({ 3: "U12.L03", 5: "U12.L06", 6: "J1.L02" });
    expect(stateAt(def, "U12.L05").maxLevel).toBe(4);
    expect(stateAt(def, "U12.L06").maxLevel).toBe(5);
    expect(stateAt(def, "U17.L04").maxLevel).toBe(5);
  });

  test("2,000 chords per quality: the root lowest and alone in the bass, @oak/theory names the quality, voicings vary", () => {
    const upper = new Set<number>();
    const kinds = new Set<string>();
    const sounds = new Set<string>();
    for (const q of FIVE) {
      const seen = new Set<number>();
      for (let i = 0; i < 2000; i++) {
        const t = trial(def, 5, q, i);
        const midis = [...(t.params.midis as number[])].sort((a, b) => a - b);
        const where: unknown[] = [q, i, midis.join(" ")];
        const root = midis[0] as number;
        expect([...where, mod(root, 12), root >= 36 && root <= 47]).toEqual([
          ...where,
          t.params.rootPc,
          true,
        ]);
        // At least a fourth between the bass and the chord above it: the root is heard on its own.
        expect([...where, (midis[1] as number) - root >= 5]).toEqual([...where, true]);
        const named = identifyChord(midis)[0];
        expect([...where, named?.quality, named?.rootPc]).toEqual([...where, q, mod(root, 12)]);
        expect([...where, t.expected.qualities]).toEqual([...where, [q]]);
        seen.add(t.params.upperInversion as number);
        upper.add(t.params.upperInversion as number);
        kinds.add(String(t.params.voicing));
        for (const e of t.events) sounds.add(String(e.s));
      }
      expect([q, [...seen].sort()]).toEqual([q, [0, 1, 2, 3]]);
    }
    expect([...kinds].sort()).toEqual(["close", "drop2", "open"]);
    expect(sounds.size).toBeGreaterThanOrEqual(5);
  });

  test("balanced: review sets at level 5 deal the five qualities about equally", () => {
    const runtime = bindFamily(def);
    const answers: string[] = [];
    for (let s = 0; s < 400; s++) {
      const plan = planSet(runtime, {
        family: def.id,
        setId: `seventh-${s}`,
        level: 5,
        openCategories: stateAt(def, "U12.L06").open,
        categoryStats: {},
        blockedRemaining: 0,
        quiet: false,
      });
      for (const spec of plan.trials.filter((x) => x.level === 5)) answers.push(spec.category);
    }
    const share = shares(answers);
    for (const q of FIVE) expect([q, (share[q] ?? 0) > 0.15 && (share[q] ?? 0) < 0.25]).toEqual([q, true]);
  });
});

// --- W5: melodic dictation on the staff grades lengths --------------------------------------------

/** The answer track of a dictation trial written as code, an eighth note to a step (`c4@2` a quarter). */
function answerCode(t: Trial<Answer>): string {
  const key = (t.params.answerKey as { key: KeySpec }).key;
  const from = Number(t.params.answerFromBar);
  const bars = Number(t.params.answerBars);
  const evs = events(t, "mel").filter((e) => onsetOf(e) >= from - 1e-9);
  const out: string[] = [];
  for (let b = 0; b < bars; b++) {
    const inBar = evs.filter((e) => Math.floor(onsetOf(e) - from + 1e-9) === b);
    const parts: string[] = [];
    let at = 0;
    for (const e of inBar) {
      const on = Math.round((onsetOf(e) - from - b) * 8);
      const len = Math.round((e.dur[0] / e.dur[1]) * 8);
      if (on > at) parts.push(on - at === 1 ? "~" : `~@${on - at}`);
      const name = spellMidi(e.midi as number, key).code;
      parts.push(len === 1 ? name : `${name}@${len}`);
      at = on + len;
    }
    if (at < 8) parts.push(8 - at === 1 ? "~" : `~@${8 - at}`);
    out.push(`[${parts.join(" ")}]`);
  }
  return bars === 1 ? `note("${out[0]}")` : `note("<${out.join(" ")}>")`;
}

describe("W5: melodic dictation on the staff (levels 7–9) grades the length of every note", () => {
  const def = fam("fam.mel.dictation");
  const grade = (t: Trial<Answer>, text: string) =>
    gradeCodeTrial(t, { answer: { text: [text] }, rtMs: 1, replays: 0 });

  test("the staff levels grade lengths; the code levels and rhythm dictation keep onsets", () => {
    for (let level = 1; level <= def.levels.length; level++) {
      const staff = def.levels[level - 1]?.ui === "staff-input";
      for (const cat of def.levels[level - 1]?.categories ?? [])
        for (let i = 0; i < 20; i++)
          expect([level, cat, i, trial(def, level, cat, i).params.gradeDurations === true]).toEqual([
            level,
            cat,
            i,
            staff,
          ]);
    }
    const rhythm = fam("fam.rhy.dictation");
    for (let level = 1; level <= rhythm.levels.length; level++)
      for (const cat of rhythm.levels[level - 1]?.categories ?? [])
        expect([level, cat, trial(rhythm, level, cat, 0).params.gradeDurations]).toEqual([
          level,
          cat,
          undefined,
        ]);
  });

  for (const level of [7, 8, 9])
    test(`level ${level}, 300 trials: the right lengths pass, written either way; a half note cut short fails`, () => {
      const cat = def.levels[level - 1]?.categories[0] as string;
      let held = 0;
      for (let i = 0; i < 300; i++) {
        const t = trial(def, level, cat, i, "lengths");
        const code = answerCode(t);
        expect([i, code, grade(t, code).credit]).toEqual([i, code, 1]);
        const half = /([a-g][#b]?-?\d)@4/.exec(code);
        if (!half) continue;
        held++;
        // The same half note written with `_` (an equivalent encoding) passes.
        const tied = code.replace(half[0], `${half[1]} _ _ _`);
        expect([i, tied, grade(t, tied).correct]).toEqual([i, tied, true]);
        // Written as a quarter and a rest: the right onsets and pitches, the wrong length.
        const short = code.replace(half[0], `${half[1]}@2 ~@2`);
        const r = grade(t, short);
        expect([i, short, r.correct, r.diagnostics.map((d) => d.id)]).toEqual([
          i,
          short,
          false,
          ["rhythm.duration"],
        ]);
      }
      expect(held).toBeGreaterThan(60);
    });
});

// --- W6: the first tie and dot, read and tapped ---------------------------------------------------

describe("W6: fam.rhy.read reads a tie over the bar line from U07.L05 and the dotted half in 3/4 from U07.L09", () => {
  const def = fam("fam.rhy.read");
  const num = (f: readonly [number, number] | number[]) => (f[0] as number) / (f[1] as number);
  const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;

  test("each opens with its lesson, in level 3; U13.L03's categories and the level numbers stay as they were", () => {
    expect(stateAt(def, "U07.L04").open).not.toContain("tied-bar");
    expect(stateAt(def, "U07.L05").open).toContain("tied-bar");
    expect(stateAt(def, "U07.L08").open).not.toContain("dotted-half");
    expect(stateAt(def, "U07.L09").open).toContain("dotted-half");
    expect(stateAt(def, "U13.L02").open).not.toEqual(expect.arrayContaining(["dotted"]));
    expect(stateAt(def, "U13.L02").open).not.toContain("tied");
    expect(
      def.levels.map((l) => l.categories.filter((c) => ["tied-bar", "dotted-half"].includes(c))),
    ).toEqual([
      [],
      [],
      ["tied-bar", "dotted-half"],
      ["tied-bar", "dotted-half"],
      ["tied-bar", "dotted-half"],
    ]);
    expect(def.levels[3]?.categories).toEqual(expect.arrayContaining(["dotted", "tied"]));
    expect(stateAt(def, "U07.L09").maxLevel).toBe(3);
    expect(stateAt(def, "U13.L02").maxLevel).toBe(3);
    expect(stateAt(def, "U13.L03").maxLevel).toBe(4);
  });

  test("1,000 trials: one note tied over the bar line on the beat, held into bar 2 for a beat or two; nothing else held over a beat", () => {
    let fromThree = 0;
    let intoTwo = 0;
    for (let i = 0; i < 1000; i++) {
      const t = trial(def, 3, "tied-bar", i, "w6", stateAt(def, "U07.L05").open);
      const where: unknown[] = [i, t.code.split("\n").pop()];
      expect([...where, t.params.meter, t.params.staffNeeds]).toEqual([
        ...where,
        "4/4",
        { dots: false, ties: true, triplets: false },
      ]);
      // In beats from the start (4 to a bar).
      const notes = events(t, "perc").map((e) => ({ on: onsetOf(e) * 4, len: num(e.dur) * 4 }));
      expect([...where, notes[0]?.on]).toEqual([...where, 0]);
      const over = notes.filter((n) => n.on < 4 && n.on + n.len > 4 + 1e-9);
      expect([...where, over.length]).toEqual([...where, 1]);
      const tie = over[0] as { on: number; len: number };
      expect([...where, [2, 3].includes(tie.on), [1, 2].some((b) => close(tie.on + tie.len - 4, b))]).toEqual(
        [...where, true, true],
      );
      if (tie.on === 2) fromThree++;
      if (close(tie.on + tie.len - 4, 2)) intoTwo++;
      for (const n of notes) {
        // On the eighth grid; every other note stays inside its beat or starts on one and lasts whole beats.
        expect([...where, close((n.on * 2) % 1, 0)]).toEqual([...where, true]);
        if (n === tie) continue;
        const inBeat = Math.floor(n.on + 1e-9) === Math.floor(n.on + n.len - 1e-9);
        const wholeBeats =
          close(n.on % 1, 0) &&
          close(n.len % 1, 0) &&
          Math.floor(n.on / 2) === Math.floor((n.on + n.len - 1e-9) / 2);
        expect([...where, n.on, n.len, inBeat || wholeBeats]).toEqual([...where, n.on, n.len, true]);
      }
      // The tap targets skip the tied-into beat: a tap there is an extra tap.
      expect([...where, (t.params.tapTargets as number[]).length]).toEqual([...where, notes.length]);
    }
    expect(fromThree).toBeGreaterThan(350);
    expect(fromThree).toBeLessThan(650);
    expect(intoTwo).toBeGreaterThan(350);
    expect(intoTwo).toBeLessThan(650);
  });

  test("1,000 trials: a bar of 3/4 is one dotted half note; the other bar is quarters, eighths and halves, never a dotted quarter", () => {
    for (let i = 0; i < 1000; i++) {
      const t = trial(def, 3, "dotted-half", i, "w6", stateAt(def, "U07.L09").open);
      const where: unknown[] = [i, t.code.split("\n").pop()];
      expect([...where, t.params.meter, t.params.staffNeeds]).toEqual([
        ...where,
        "3/4",
        { dots: true, ties: false, triplets: false },
      ]);
      // In beats from the start (3 to a bar).
      const notes = events(t, "perc").map((e) => ({ on: onsetOf(e) * 3, len: num(e.dur) * 3 }));
      expect([...where, notes[0]?.on]).toEqual([...where, 0]);
      const dotted = notes.filter((n) => close(n.len, 3));
      expect([...where, dotted.length, close((dotted[0]?.on ?? 1) % 3, 0)]).toEqual([...where, 1, true]);
      for (const n of notes.filter((x) => x !== dotted[0]))
        expect([...where, n.len, [0.5, 1, 2].some((l) => close(n.len, l))]).toEqual([...where, n.len, true]);
      // Nothing crosses a bar line.
      for (const n of notes)
        expect([...where, Math.floor(n.on / 3) === Math.floor((n.on + n.len - 1e-9) / 3)]).toEqual([
          ...where,
          true,
        ]);
    }
  });

  test("balanced: review sets at level 3 deal each open category about equally", () => {
    const runtime = bindFamily(def);
    const cats: string[] = [];
    for (let s = 0; s < 400; s++) {
      const plan = planSet(runtime, {
        family: def.id,
        setId: `read-${s}`,
        level: 3,
        openCategories: stateAt(def, "U07.L09").open,
        categoryStats: {},
        blockedRemaining: 0,
        quiet: false,
      });
      for (const spec of plan.trials.filter((x) => x.level === 3)) cats.push(spec.category);
    }
    const share = shares(cats);
    expect(Object.keys(share).sort()).toEqual(["dotted-half", "quarters", "rests", "sixteenths", "tied-bar"]);
    for (const c of Object.keys(share))
      expect([c, (share[c] ?? 0) > 0.12 && (share[c] ?? 0) < 0.3]).toEqual([c, true]);
  });
});
