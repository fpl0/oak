// Regression tests of three teaching defects an independent pedagogy review found in the generated drills:
// (D1) interval spelling asked for double and triple accidentals, which the core never teaches; (D2) "Read it"
// graded onsets and pitches only, so a held note and the same note followed by a rest were one answer (U01.L05
// teaches that they differ); (D3) the form drill gave verse–chorus a louder B than AABA, so the answer could be
// heard in the drums instead of in the order of the sections.
import { describe, expect, test } from "bun:test";
import type { Answer, FamilyDef, Trial } from "@oak/content-kit";
import { buildPiece } from "./build.ts";
import { FAMILIES } from "./catalog/families.ts";
import { bindFamily, DEFAULT_PROFILE, generateTrial } from "./engine.ts";
import { spellInterval } from "./gen/interval.ts";
import { gradeCodeTrial } from "./grade.ts";
import { spellAs, tonicMidi } from "./kernel.ts";
import { atom, seq } from "./pat.ts";
import { trialSeed } from "./rng.ts";

const fam = (id: string): FamilyDef => FAMILIES.find((f) => f.id === id) as FamilyDef;
const allCats = (def: FamilyDef): string[] => def.categories.map((c) => c.id);
const trial = (def: FamilyDef, level: number, category: string, i: number, tag = "defects") =>
  generateTrial(
    bindFamily(def),
    { index: i, family: def.id, level, category, seed: trialSeed(def.id, `${tag}-${level}-${category}`, i) },
    DEFAULT_PROFILE,
    allCats(def),
  ) as Trial<Answer>;
/** The level's own categories that the generator plays (the context categories `ctx.*` are not trials). */
const levelCats = (def: FamilyDef, level: number): string[] =>
  (def.levels[level - 1]?.categories ?? []).filter((c) => !c.startsWith("ctx."));

/** A note name with two or more accidentals: "A##", "Bbb", "Bbbb", "Fx" (a lone "Bb" is one flat). */
const MULTI = /^[A-Ga-g](?:#{2,}|b{2,}|x)/;

// --- D1: interval spelling ------------------------------------------------------------------------

describe("D1: interval drills never ask for a double or triple accidental", () => {
  test("the pattern itself: Bb and F# are one accidental, Bbb, A## and Bbbb are not", () => {
    for (const ok of ["Bb", "bb4", "F#", "E#", "Cb4", "C"]) expect([ok, MULTI.test(ok)]).toEqual([ok, false]);
    for (const no of ["Bbb", "ebb4", "A##", "Bbbb", "C###", "Fx"])
      expect([no, MULTI.test(no)]).toEqual([no, true]);
  });

  const spell = fam("fam.int.spell");
  for (let level = 1; level <= spell.levels.length; level++)
    for (const cat of allCats(spell))
      test(`fam.int.spell level ${level}, ${cat}: 2,000 trials`, () => {
        for (let i = 0; i < 2000; i++) {
          const t = trial(spell, level, cat, i);
          const answer = String(t.expected.text?.[0]);
          const root = String(t.params.root);
          const shown = /note\("([^"]+)"\)/.exec(t.code)?.[1]?.split(" ") ?? [];
          const where = [level, cat, i, root, t.params.interval, answer];
          for (const n of [answer, root, ...shown])
            expect([...where, n, MULTI.test(n)]).toEqual([...where, n, false]);
          // Strict spelling of what remains: the answer is the interval asked, by its letters.
          const r = spellAs(tonicMidi(root, 4), root);
          const down = t.params.direction === "below";
          expect([...where, spellInterval(r, String(t.params.interval), down).pc]).toEqual([
            ...where,
            answer,
          ]);
        }
      });

  const iso = fam("fam.int.isolated");
  for (let level = 1; level <= iso.levels.length; level++)
    test(`fam.int.isolated level ${level}: 2,000 trials per category, the notes shown`, () => {
      for (const cat of allCats(iso))
        for (let i = 0; i < 2000; i++) {
          const t = trial(iso, level, cat, i);
          const notes = t.params.notes as string[];
          const where = [level, cat, i, notes.join("–")];
          for (const n of notes) expect([...where, n, MULTI.test(n)]).toEqual([...where, n, false]);
        }
    });

  test("AC2: accidental-roots still asks A2, d7, A5 and d4, each answer with one accidental at most", () => {
    const def = fam("fam.int.spell");
    const seen = new Map<string, string[]>();
    for (let i = 0; i < 2000; i++) {
      const t = trial(def, 4, "accidental-roots", i);
      const iv = String(t.params.interval);
      if (!["A2", "d7", "A5", "d4"].includes(iv)) continue;
      seen.set(iv, [...(seen.get(iv) ?? []), `${t.params.root}+${iv}=${t.expected.text?.[0]}`]);
    }
    for (const iv of ["A2", "d7", "A5", "d4"])
      expect([iv, (seen.get(iv) ?? []).length > 50]).toEqual([iv, true]);
    // Pinned spellings (re-derived by letters and semitones): C + A2 = D# (C→D, 3 semitones); E + d7 = Db (E→D,
    // 9 semitones); Bb + A2 = C# (B→C, 3 semitones); C# + d7 = Bb (C→B, 9 semitones); Db + A5 = A (D→A, 8
    // semitones); G# + d4 = C (G→C, 4 semitones). The last four are accidental-roots questions.
    const up = (root: string, iv: string) => spellInterval(spellAs(tonicMidi(root, 4), root), iv).pc;
    expect(up("C", "A2")).toBe("D#");
    expect(up("E", "d7")).toBe("Db");
    expect(up("Bb", "A2")).toBe("C#");
    expect(up("C#", "d7")).toBe("Bb");
    expect(up("Db", "A5")).toBe("A");
    expect(up("G#", "d4")).toBe("C");
    const all = [...seen.values()].flat();
    for (const q of ["Bb+A2=C#", "C#+d7=Bb", "Db+A5=A", "G#+d4=C"])
      expect([q, all.includes(q)]).toEqual([q, true]);
    // And never the old answers: G# + A2 = A##, Cb + d7 = Bbbb, B# + A2 = C###.
    for (const q of ["G#+A2=A##", "Cb+d7=Bbbb", "B#+A2=C###"])
      expect([q, all.includes(q)]).toEqual([q, false]);
  });
});

// --- D2: "Read it" grades lengths ----------------------------------------------------------------

describe("D2: fam.not.read grades the length of every note", () => {
  const def = fam("fam.not.read");
  const answer = (t: Trial<Answer>, text: string) =>
    gradeCodeTrial(t, { answer: { text: [text] }, rtMs: 1, replays: 0 });

  test("AC3: a half note then two quarters (c4@2 d4 e4)", () => {
    // A real "Read it" trial with its answer track replaced by one bar of the target line.
    const real = trial(def, 1, "treble", 0);
    const piece = buildPiece({
      bpm: 90,
      bars: 1,
      tracks: [
        { label: "mel", src: "note", pat: seq([atom("c4"), atom("d4"), atom("e4")], [2, 1, 1]), s: "piano" },
      ],
    });
    expect(piece.code).toContain('note("c4@2 d4 e4")');
    const t: Trial<Answer> = { ...real, events: piece.events, params: { ...real.params, answerBars: 1 } };
    for (const ok of ['note("c4@2 d4 e4")', 'note("c4 _ d4 e4")', 'note("[c4@2 d4 e4]")']) {
      const r = answer(t, ok);
      expect([ok, r.correct, r.credit]).toEqual([ok, true, 1]);
    }
    for (const bad of ['note("c4 ~ d4 e4")', 'note("c4 d4 e4 ~")', 'note("c4 d4 e4")']) {
      const r = answer(t, bad);
      expect([bad, r.correct]).toEqual([bad, false]);
    }
    // The held note written short reads as a wrong length, not as a wrong note.
    const short = answer(t, 'note("c4 ~ d4 e4")');
    expect(short.diagnostics.map((d) => d.id)).toEqual(["rhythm.duration"]);
    expect(short.diagnostics[0]?.params).toEqual({ got: "a quarter note", expected: "a half note" });
    expect(short.credit).toBeCloseTo(1 * (0.5 + 0.5 * (2 / 3)), 6);
  });

  test("generated trials: the shown code passes; each half note written as a quarter and a rest fails", () => {
    let checked = 0;
    for (let i = 0; i < 300; i++) {
      const t = trial(def, 3, ["treble", "accidentals", "bass"][i % 3] as string, i, "read");
      const code = /note\("([^"]+)"\)/.exec(t.code)?.[1] as string;
      expect([i, answer(t, `note("${code}")`).credit]).toEqual([i, 1]);
      const held = /([a-g][#b]?-?\d)@2/.exec(code);
      if (!held) continue;
      checked++;
      const tied = code.replace(held[0], `${held[1]} _`);
      const short = code.replace(held[0], `${held[1]} ~`);
      expect([i, tied, answer(t, `note("${tied}")`).correct]).toEqual([i, tied, true]);
      expect([i, short, answer(t, `note("${short}")`).correct]).toEqual([i, short, false]);
    }
    expect(checked).toBeGreaterThan(50);
  });

  test("other code drills keep grading onsets only (the switch is the trial's)", () => {
    const real = trial(def, 1, "treble", 0);
    const piece = buildPiece({
      bpm: 90,
      bars: 1,
      tracks: [
        { label: "mel", src: "note", pat: seq([atom("c4"), atom("d4"), atom("e4")], [2, 1, 1]), s: "piano" },
      ],
    });
    const { gradeDurations: _, ...params } = real.params;
    const t: Trial<Answer> = { ...real, events: piece.events, params: { ...params, answerBars: 1 } };
    expect(answer(t, 'note("c4 ~ d4 e4")').correct).toBe(true);
  });

  for (let level = 1; level <= def.levels.length; level++)
    test(`AC4: level ${level}: held notes on the staff in 500 trials per category`, () => {
      for (const cat of levelCats(def, level).filter((c) => c !== "lead-sheet")) {
        let held = 0;
        for (let i = 0; i < 500; i++) {
          const t = trial(def, level, cat, i, "held");
          expect(t.params.gradeDurations).toBe(true);
          const lens = t.events.map((e) => e.dur[0] / e.dur[1]);
          // A note longer than a beat (a half note: half a bar of 4/4) beside notes of a beat or less.
          if (lens.some((d) => d >= 0.5) && lens.some((d) => d <= 0.25)) held++;
        }
        // Level 1 treble (U02.L08, C major) uses plain quarters/eighths/rests without half notes.
        if (level === 1 && cat === "treble") {
          expect([level, cat, held]).toEqual([level, cat, 0]);
        } else {
          expect([level, cat, held > 100]).toEqual([level, cat, true]);
        }
      }
    });
});

// --- D3: the form drill ----------------------------------------------------------------------------

describe("D3: fam.frm.sections: B's arrangement does not give the form away", () => {
  const def = fam("fam.frm.sections");
  test("AC5: AABA and verse–chorus each come with a full and a light B, 30–70% full", () => {
    const full: Record<string, number> = { AABA: 0, "verse-chorus": 0 };
    const all: Record<string, number> = { AABA: 0, "verse-chorus": 0 };
    for (const cat of ["AABA", "verse-chorus"])
      for (let i = 0; i < 400; i++) {
        const t = trial(def, 1, cat, i);
        const form = String(t.expected.choice?.[0]);
        expect(t.params.options).toEqual(["AABA", "verse-chorus"]);
        all[form] = (all[form] ?? 0) + 1;
        // A full B is the only place hats play (`sectionB(true)`); a light B has none.
        const hats = t.events.some((e) => e.track === "hats");
        if (hats) full[form] = (full[form] ?? 0) + 1;
      }
    for (const form of ["AABA", "verse-chorus"]) {
      const share = (full[form] as number) / (all[form] as number);
      expect([form, all[form], share >= 0.3 && share <= 0.7]).toEqual([form, 400, true]);
    }
  });
});
