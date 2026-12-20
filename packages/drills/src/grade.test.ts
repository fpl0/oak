import { describe, expect, test } from "bun:test";
import type { Answer, FactCardDef, KeySpec, Trial } from "@oak/content-kit";
import { R } from "@oak/content-kit";
import { belowLowIntervalLimit } from "@oak/theory";
import { FAMILIES } from "./catalog/families.ts";
import { bindFamily, DEFAULT_PROFILE, generateTrial, gradeFactCard } from "./engine.ts";
import { gradeAnswer, gradeCodeTrial } from "./grade.ts";
import { mod } from "./kernel.ts";
import { lowIntervalOk } from "./music.ts";

const fam = (id: string) => {
  const f = FAMILIES.find((x) => x.id === id);
  if (!f) throw new Error(`missing family ${id}`);
  return f;
};

const draw = (familyId: string, level: number, category: string, seed: number) => {
  const def = fam(familyId);
  const open = def.categories.map((c) => c.id);
  return generateTrial(
    bindFamily(def),
    { index: seed, family: def.id, level, category, seed },
    DEFAULT_PROFILE,
    open,
  );
};

const gradeText = (
  base: Trial<Answer>,
  expected: string[],
  got: string,
  paramsOverride: Record<string, unknown> = {},
) => {
  const trial: Trial<Answer> = {
    ...base,
    expected: { text: expected },
    params: { ...base.params, ...paramsOverride },
  };
  return gradeAnswer(trial, { answer: { text: [got] }, rtMs: 1000, replays: 0 });
};

describe("gradeAnswer text normalization and fairness", () => {
  test("fam.key.circle dominant & enharmonic accept trailing major/minor/key words", () => {
    const dom = draw("fam.key.circle", 1, "dominant", 0);
    const enh = draw("fam.key.circle", 4, "enharmonic", 0);
    expect(gradeText(enh, ["Gb"], "Gb major").correct).toBe(true);
    expect(gradeText(enh, ["Gb"], "G♭ major").correct).toBe(true);
    expect(gradeText(enh, ["Gb"], "GB major").correct).toBe(true);
    expect(gradeText(enh, ["F#"], "F# major").correct).toBe(true);
    expect(gradeText(dom, ["D"], "D major").correct).toBe(true);
    expect(gradeText(dom, ["Bb"], "B♭ key").correct).toBe(true);
    expect(gradeText(dom, ["B"], "B major").correct).toBe(true);
    expect(gradeText(enh, ["Gb"], "Gb minor").correct).toBe(true);
    // Still rejects wrong enharmonic spelling.
    expect(gradeText(enh, ["Gb"], "F# major").correct).toBe(false);
    // Relative category (textKind: "key") still requires the mode.
    const rel = draw("fam.key.circle", 2, "relative", 0);
    expect(gradeText(rel, ["A minor"], "A").correct).toBe(false);
    expect(gradeText(rel, ["Gb major"], "GB major").correct).toBe(true);
  });

  test("fam.key.circle parallel (textKind: free) normalizes case, whitespace, and unicode accidentals", () => {
    const par = draw("fam.key.circle", 3, "parallel", 0);
    expect(gradeText(par, ["3b"], "3B").correct).toBe(true);
    expect(gradeText(par, ["3b"], "3 b").correct).toBe(true);
    expect(gradeText(par, ["3b"], "3 ♭").correct).toBe(true);
    expect(gradeText(par, ["2#"], "2 #").correct).toBe(true);
    expect(gradeText(par, ["2#"], "2 ♯").correct).toBe(true);
    expect(gradeText(par, ["3b"], "3#").correct).toBe(false);
  });

  test("fam.not.read lead-sheet grades slot 0 as chord and slot 1 as note with octave", () => {
    const ls = draw("fam.not.read", 4, "lead-sheet", 0);
    expect(gradeText(ls, ["Em", "E5"], "Emin E5").correct).toBe(true);
    expect(gradeText(ls, ["Em", "E5"], "E- E5").correct).toBe(true);
    expect(gradeText(ls, ["Bo", "D4"], "Bdim D4").correct).toBe(true);
    expect(gradeText(ls, ["Bbm", "Eb4"], "BBm EB4").correct).toBe(true);
    // Wrong octave in slot 1 still fails slot 1 (partial credit 0.5).
    const wrongOct = gradeText(ls, ["Em", "E5"], "Emin E4");
    expect(wrongOct.correct).toBe(false);
    expect(wrongOct.credit).toBe(0.5);
    // Wrong chord quality in slot 0 fails slot 0.
    expect(gradeText(ls, ["Em", "E5"], "E E5").correct).toBe(false);
  });

  test("pitch-class note families strip octaves and normalize uppercase flat while preserving bare B", () => {
    const chd = draw("fam.chd.spell", 2, "triads", 0);
    expect(gradeText(chd, ["D#", "F#", "A"], "D#4 F#4 A4").correct).toBe(true);
    expect(gradeText(chd, ["Bb", "D", "F"], "BB4 D4 F4").correct).toBe(true);
    expect(gradeText(chd, ["Bb", "D", "F"], "BB D F").correct).toBe(true);
    expect(gradeText(chd, ["B", "D#", "F#"], "B D# F#").correct).toBe(true);
    // Bare B must never become Bb.
    expect(gradeText(chd, ["Bb", "D", "F"], "B D F").correct).toBe(false);
    // Strict spelling preserved across enharmonic pitch classes.
    expect(gradeText(chd, ["D#", "F#", "A"], "Eb4 F#4 A4").correct).toBe(false);
    // Uppercase flat in chord comparator too.
    expect(gradeText(chd, ["Bbm7"], "BBm7", { textKind: "chord" }).correct).toBe(true);
    expect(gradeText(chd, ["F/Bb"], "F/BB", { textKind: "chord" }).correct).toBe(true);
    expect(gradeText(chd, ["Bdim"], "Bdim", { textKind: "chord" }).correct).toBe(true);
    expect(gradeText(chd, ["Bb"], "B", { textKind: "chord" }).correct).toBe(false);
  });

  test("fact-deck grading accepts standard English/acronym case variants while keeping numerals, qualities, and dotted code strict", () => {
    const card = (id: `fact.${string}`, text: string[], accept: string[][] = []): FactCardDef => ({
      id,
      prompt: { text: "q" },
      answer: { text },
      ...(accept.length > 0 ? { accept: accept.map((a) => ({ text: a })) } : {}),
    });
    const ok = (c: FactCardDef, got: string) => gradeFactCard(c, { text: [got] }, 1000).correct;

    // Capitalized/lowercase English words and phrases across decks.
    const majorCard = card("fact.rn.quality-1", ["major"], [["maj"]]);
    expect(ok(majorCard, "Major")).toBe(true);
    expect(ok(majorCard, "Maj")).toBe(true);
    expect(ok(majorCard, "MAJOR")).toBe(true);

    const minorCard = card("fact.rn.quality-2", ["minor"], [["min"], ["m"]]);
    expect(ok(minorCard, "Minor")).toBe(true);
    expect(ok(minorCard, "Min")).toBe(true);
    expect(ok(minorCard, "m")).toBe(true);
    expect(ok(minorCard, "M")).toBe(false);

    const natMinor = card("fact.mode.dorian-parent", ["minor"], [["natural minor"], ["aeolian"]]);
    expect(ok(natMinor, "Natural minor")).toBe(true);
    expect(ok(natMinor, "Aeolian")).toBe(true);

    const parMinor = card("fact.borrowed.source", ["parallel"], [["parallel minor"], ["the parallel minor"]]);
    expect(ok(parMinor, "Parallel minor")).toBe(true);
    expect(ok(parMinor, "Parallel")).toBe(true);

    const maj7Card = card(
      "fact.diatonic7.quality-1",
      ["maj7"],
      [["^7"], ["M7"], ["major seventh"], ["major 7"]],
    );
    expect(ok(maj7Card, "Major seventh")).toBe(true);
    expect(ok(maj7Card, "Major 7")).toBe(true);
    expect(ok(maj7Card, "M7")).toBe(true);
    expect(ok(maj7Card, "m7")).toBe(false);

    const intMaj7 = card("fact.int.semis-11", ["M7"], [["7M"], ["major 7th"], ["major seventh"]]);
    expect(ok(intMaj7, "Major seventh")).toBe(true);
    expect(ok(intMaj7, "M7")).toBe(true);
    expect(ok(intMaj7, "m7")).toBe(false);

    const intMaj3 = card("fact.int.semis-4", ["M3"], [["3M"], ["major 3rd"], ["major third"]]);
    expect(ok(intMaj3, "Major 3rd")).toBe(true);
    expect(ok(intMaj3, "M3")).toBe(true);
    expect(ok(intMaj3, "m3")).toBe(false);

    const countCard = card("fact.minor.flat-count", ["3"], [["three"]]);
    expect(ok(countCard, "Three")).toBe(true);

    // Sound control words accept capitalization while dotted Strudel code remains case-sensitive.
    const lpfCard = card("fact.snd.control.lpf", [".lpf"], [["lpf"], [".lpf()"], ["lpf()"]]);
    expect(ok(lpfCard, "Lpf")).toBe(true);
    expect(ok(lpfCard, "LPF")).toBe(true);
    expect(ok(lpfCard, ".lpf")).toBe(true);
    expect(ok(lpfCard, ".Lpf")).toBe(false);
    expect(ok(lpfCard, ".LPF")).toBe(false);

    const relCard = card("fact.snd.control.release", [".release"], [["release"]]);
    expect(ok(relCard, "Release")).toBe(true);
    expect(ok(relCard, ".Release")).toBe(false);

    const vibCard = card("fact.snd.control.vib", [".vib"], [["vib"]]);
    expect(ok(vibCard, "Vib")).toBe(true);
    expect(ok(vibCard, ".Vib")).toBe(false);

    const roomCard = card("fact.snd.control.room", [".room"], [["room"]]);
    expect(ok(roomCard, "Room")).toBe(true);
    expect(ok(roomCard, ".Room")).toBe(false);

    // Cadence acronyms and spelled-out names.
    for (const [id, acr, full] of [
      ["fact.cadence.pac", "PAC", "perfect authentic"],
      ["fact.cadence.iac", "IAC", "imperfect authentic"],
      ["fact.cadence.hc", "HC", "half"],
      ["fact.cadence.pc", "PC", "plagal"],
      ["fact.cadence.dc", "DC", "deceptive"],
    ] as const) {
      const c = card(id, [acr], [[full], [`${full} cadence`]]);
      expect(ok(c, acr)).toBe(true);
      expect(ok(c, acr.toLowerCase())).toBe(true);
      expect(ok(c, full[0]?.toUpperCase() + full.slice(1))).toBe(true);
    }

    // Roman numerals stay strictly case-sensitive (including flat-prefixed numerals).
    expect(ok(card("fact.rn.C-1", ["I"]), "i")).toBe(false);
    expect(ok(card("fact.pivot.Am-in-A-minor", ["i"]), "I")).toBe(false);
    expect(ok(card("fact.rn.C-4", ["IV"]), "iv")).toBe(false);
    expect(ok(card("fact.pivot.Dm-in-A-minor", ["iv"]), "IV")).toBe(false);
    expect(ok(card("fact.rn.C-7", ["viio"], [["vii°"]]), "VII")).toBe(false);
    expect(ok(card("fact.rn.C-7", ["viio"], [["vii°"]]), "VIIo")).toBe(false);
    expect(ok(card("fact.minor.aeolian-6", ["bVI"]), "bvi")).toBe(false);
    expect(ok(card("fact.minor.aeolian-6", ["bVI"]), "BVI")).toBe(false);

    // Chord symbol quality remains case-sensitive while root letter is free.
    const cmCard = card("fact.chord.Cm", ["Cm"]);
    expect(ok(cmCard, "cm")).toBe(true);
    expect(ok(cmCard, "CM")).toBe(false);
    const fm7Card = card("fact.diatonic7.C-IVmaj7", ["FM7"]);
    expect(ok(fm7Card, "Fm7")).toBe(false);

    // Chord-symbol, Roman-numeral, and key-signature cards never strip trailing digits as octaves.
    expect(ok(card("fact.chord.C", ["C"]), "C7")).toBe(false);
    expect(ok(card("fact.chord.C", ["C"]), "C6")).toBe(false);
    expect(ok(card("fact.chord.Bb", ["Bb"]), "Bb7")).toBe(false);
    expect(ok(card("fact.rn.D-V", ["A"]), "A7")).toBe(false);
    expect(ok(card("fact.keysig.from-5s", ["B"]), "b7")).toBe(false);

    // True note-spelling cards still strip octaves cleanly.
    expect(ok(card("fact.staff.treble.C4", ["C"]), "C4")).toBe(true);
    expect(ok(card("fact.triad.C-maj", ["C", "E", "G"]), "C4 E4 G4")).toBe(true);
    expect(ok(card("fact.dom7.C7", ["C", "E", "G", "Bb"]), "C4 E4 G4 Bb4")).toBe(true);
    expect(ok(card("fact.seventh.Cmaj7", ["C", "E", "G", "B"]), "C4 E4 G4 B4")).toBe(true);
    expect(ok(card("fact.jzz.voicing.shell-G7", ["G", "B", "F"]), "G3 B3 F4")).toBe(true);

    // Caps-Lock flat chord symbols normalize on fact cards while preserving bare B and English words.
    expect(ok(card("fact.chord.Bbm", ["Bbm"]), "BBm")).toBe(true);
    expect(ok(card("fact.chord.Eb7", ["Eb7"]), "EB7")).toBe(true);
    expect(ok(card("fact.chord.Bbmaj7", ["Bb^7"]), "BB^7")).toBe(true);
    expect(ok(card("fact.chord.Abm7", ["Abm7"]), "ABm7")).toBe(true);
    expect(ok(card("fact.chord.Dbdim", ["Dbo"]), "DBo")).toBe(true);
    expect(ok(card("fact.chord.Gbsus", ["Gbsus"]), "GBsus")).toBe(true);
    expect(ok(card("fact.chord.Bbmaj7-word", ["Bbmaj7"]), "BBmaj7")).toBe(true);
    expect(ok(card("fact.chord.Ebdim", ["Ebdim"]), "EBdim")).toBe(true);
    expect(ok(card("fact.chord.Bb", ["Bb"]), "B")).toBe(false);
    expect(ok(card("fact.snd.word", ["bass"]), "BASS")).toBe(true);
  });

  test("gradeCodeTrial penalizes extra trailing notes in answer.midi", () => {
    const trial: Trial<Answer> = {
      seed: 0,
      family: "fam.mel.dictation" as Trial<Answer>["family"],
      level: 1,
      category: "phrase",
      params: { mode: "code", meter: "4/4", answerTrack: "mel", answerBars: 1 },
      code: "",
      events: [
        {
          id: "e1",
          track: "mel",
          onset: [0, 1],
          dur: [1, 4],
          midi: 60,
          gain: 0.8,
          pitchSource: "note-str",
          locs: [],
        },
        {
          id: "e2",
          track: "mel",
          onset: [1, 4],
          dur: [1, 4],
          midi: 62,
          gain: 0.8,
          pitchSource: "note-str",
          locs: [],
        },
        {
          id: "e3",
          track: "mel",
          onset: [1, 2],
          dur: [1, 4],
          midi: 64,
          gain: 0.8,
          pitchSource: "note-str",
          locs: [],
        },
      ],
      cps: 0.5,
      preload: [],
      cue: { context: "none", countInBars: 0, click: false, replays: 2 },
      expected: {},
    };
    const exact = gradeCodeTrial(trial, { answer: { midi: [60, 62, 64] }, rtMs: 1000, replays: 0 });
    expect(exact.correct).toBe(true);
    expect(exact.credit).toBe(1);

    const extra = gradeCodeTrial(trial, { answer: { midi: [60, 62, 64, 67] }, rtMs: 1000, replays: 0 });
    expect(extra.correct).toBe(false);
    expect(extra.credit).toBeCloseTo(6 / 7, 5);
    expect(extra.diagnostics.some((d) => d.id === "melody.extra-note")).toBe(true);
  });

  test("lowIntervalOk enforces tritone floor at B2 (47) while keeping P4 floor at Bb2 (46)", () => {
    expect(lowIntervalOk([46, 51])).toBe(true); // Bb2–Eb3 (P4) allowed
    expect(lowIntervalOk([45, 50])).toBe(false); // A2–D3 (P4) rejected
    expect(lowIntervalOk([46, 52])).toBe(false); // Bb2–E3 (tritone) rejected
    expect(lowIntervalOk([47, 53])).toBe(true); // B2–F3 (tritone) allowed
  });
});

describe("drill generator theory & sonic fixes", () => {
  test("A1: fam.chd.quality-7th L5-L6 rootCue anchors at or below chord lowest note with exact root pc", () => {
    for (const level of [5, 6]) {
      for (const cat of ["maj7", "7", "m7", "6", "m6", "mMaj7"]) {
        for (let seed = 0; seed < 25; seed++) {
          const t = draw("fam.chd.quality-7th", level, cat, seed);
          const cue = t.events.find((e) => R.toNum(e.onset) === 0);
          const chord = t.events.filter((e) => R.toNum(e.onset) > 0);
          const minChord = Math.min(...chord.map((e) => e.midi as number));
          expect(cue?.midi).toBeDefined();
          expect(cue?.midi as number).toBeLessThanOrEqual(minChord);
          expect(mod(cue?.midi as number, 12)).toBe(t.params.rootPc as number);
        }
      }
    }
  });

  test("A2: fam.mel.dictation L5-L6 keeps chords above LIL floor and melody strictly above chords", () => {
    for (const [level, cat] of [
      [5, "over-chords"],
      [6, "nct"],
    ] as const) {
      for (let seed = 0; seed < 40; seed++) {
        const t = draw("fam.mel.dictation", level, cat, seed);
        const answerChords = t.events.filter((e) => e.track === "chords" && R.toNum(e.onset) >= 1);
        const mel = t.events.filter((e) => e.track === "mel" && R.toNum(e.onset) >= 1);
        const byOnset = new Map<string, number[]>();
        for (const e of answerChords) {
          const k = R.str(e.onset);
          byOnset.set(k, [...(byOnset.get(k) ?? []), e.midi as number]);
        }
        for (const midis of byOnset.values()) {
          expect(lowIntervalOk(midis)).toBe(true);
        }
        const maxChord = Math.max(...answerChords.map((e) => e.midi as number));
        const minMel = Math.min(...mel.map((e) => e.midi as number));
        expect(minMel).toBeGreaterThan(maxChord);
      }
    }
  });

  test("A3: fam.frm.sections L4 lift stays <= C6 (84) and keeps 'same' in the same register as verse", () => {
    for (let seed = 0; seed < 60; seed++) {
      const t = draw("fam.frm.sections", 4, "lift", seed);
      const verse = t.events
        .filter((e) => e.track === "mel" && R.toNum(e.onset) < 4)
        .map((e) => e.midi as number);
      const chorus = t.events
        .filter((e) => e.track === "mel" && R.toNum(e.onset) >= 4)
        .map((e) => e.midi as number);
      expect(Math.max(...verse, ...chorus)).toBeLessThanOrEqual(84);
      if (t.params.lift === "same") {
        expect(Math.min(...chorus)).toBeGreaterThanOrEqual(Math.min(...verse));
        expect(Math.max(...chorus)).toBeLessThanOrEqual(Math.max(...verse));
      } else if (t.params.lift === "register") {
        expect(Math.min(...chorus)).toBe(Math.min(...verse) + 12);
        expect(Math.max(...chorus)).toBe(Math.max(...verse) + 12);
      }
    }
  });

  test("A4: fam.deg.tonic removes chord/bass octave-2 doubling on loops and caps L1-L2 melody ceiling", () => {
    for (const [level, cat] of [
      [3, "pop-loop"],
      [4, "aeolian-loop"],
      [5, "dorian-loop"],
      [5, "mixolydian-loop"],
    ] as const) {
      for (let seed = 0; seed < 20; seed++) {
        const t = draw("fam.deg.tonic", level, cat, seed);
        const bassMin = Math.min(...t.events.filter((e) => e.track === "bass").map((e) => e.midi as number));
        const chordMin = Math.min(
          ...t.events.filter((e) => e.track === "chords").map((e) => e.midi as number),
        );
        // Chords only carry upper voices (slice(1)), well above octave-2 bass roots.
        expect(chordMin).toBeGreaterThan(bassMin);
        expect(chordMin).toBeGreaterThanOrEqual(48);
      }
    }
    for (const [level, cat] of [
      [1, "phrase-1"],
      [2, "phrase-open"],
    ] as const) {
      for (let seed = 0; seed < 30; seed++) {
        const t = draw("fam.deg.tonic", level, cat, seed);
        const maxMel = Math.max(...t.events.filter((e) => e.track === "mel").map((e) => e.midi as number));
        // Lowering initial melOctave to [60, 71] prevents hitting F6 (89).
        expect(maxMel).toBeLessThan(89);
      }
    }
  });

  test("A5: fam.mel.nct keeps Eb major on the treble staff without hitting Eb6 (87)", () => {
    let sawEb = false;
    for (let seed = 0; seed < 120; seed++) {
      const t = draw("fam.mel.nct", 3, "passing", seed);
      if ((t.params.key as KeySpec).tonic === "Eb") {
        sawEb = true;
        const maxMel = Math.max(...t.events.filter((e) => e.track === "mel").map((e) => e.midi as number));
        // Eb major stays below Eb6 (87 / 3 ledger lines), maxing at Bb5 (82) even when bumped above chords.
        expect(maxMel).toBeLessThanOrEqual(82);
      }
    }
    expect(sawEb).toBe(true);
  });

  test("A6: fam.snd.params wave emits a single .s(...) and grit saturated compensates bar-2 gain", () => {
    for (let seed = 0; seed < 20; seed++) {
      const w = draw("fam.snd.params", 6, "wave", seed);
      const sCalls = w.code.match(/\.s\(/g) ?? [];
      expect(sCalls).toHaveLength(1);
      expect(w.code).toMatch(/\.s\("<sine (triangle|square|sawtooth)>"\)/);
    }
    let sawSaturated = false;
    for (let seed = 0; seed < 40; seed++) {
      const g = draw("fam.snd.params", 7, "grit", seed);
      if (g.expected.choice?.[0] === "saturated") {
        sawSaturated = true;
        const bar1Gain = g.events.find((e) => R.toNum(e.onset) < 1)?.gain as number;
        const bar2Gain = g.events.find((e) => R.toNum(e.onset) >= 1)?.gain as number;
        expect(bar2Gain).toBeLessThan(bar1Gain);
        expect(g.code).toMatch(/\.gain\("<[^"]+ [^"]+>"\)/);
      }
    }
    expect(sawSaturated).toBe(true);
  });

  test("A8: fam.deg.index title reads 'Degrees and n()'", () => {
    expect(fam("fam.deg.index").title).toBe("Degrees and n()");
  });

  test("Part B new drill categories generate clean, valid trials", () => {
    for (const [familyId, level, category] of [
      ["fam.chd.spell", 2, "slash-triads"],
      ["fam.chd.spell", 3, "sus-add"],
      ["fam.code.functions", 2, "add-seventh"],
      ["fam.mel.nct", 1, "chord-tone"],
      ["fam.frm.sections", 1, "question-answer"],
      ["fam.frm.sections", 1, "call-response"],
      ["fam.frm.sections", 1, "pickup"],
      ["fam.rhy.read", 5, "compound"],
      ["fam.rhy.read", 5, "triplets"],
      ["fam.jzz.voicing", 1, "jazz-symbols"],
      ["fam.snd.roles", 5, "chopping"],
    ] as const) {
      for (let seed = 0; seed < 12; seed++) {
        const t = draw(familyId, level, category, seed);
        expect(t.category).toBe(category);
        if (t.params.options) {
          const opts = t.params.options as string[];
          expect(opts.length).toBeGreaterThanOrEqual(2);
          expect(new Set(opts).size).toBe(opts.length);
          expect(opts).toContain(t.expected.choice?.[0] as string);
        }
      }
    }
  });

  test("fam.int.isolated L5 harmonic intervals stay at or above LOW_INTERVAL_LIMITS", () => {
    const cats = ["m2", "M2", "m3", "M3", "P4", "TT", "P5", "m6", "M6", "m7", "M7", "P8"];
    for (const cat of cats) {
      for (let seed = 0; seed < 40; seed++) {
        const t = draw("fam.int.isolated", 5, cat, seed);
        const midis = t.events.map((e) => e.midi as number).sort((a, b) => a - b);
        expect(midis).toHaveLength(2);
        expect(belowLowIntervalLimit(midis[0] as number, midis[1] as number)).toBe(false);
      }
    }
  });

  test("fam.snd.roles L3 frontTrial keeps bass, pad, and lead free of LIL mud across keys and seeds", () => {
    for (let seed = 0; seed < 60; seed++) {
      const t = draw("fam.snd.roles", 3, "front", seed);
      for (let bar = 0; bar < 4; bar++) {
        const barEvs = t.events.filter((e) => Math.floor(R.toNum(e.onset)) === bar && e.midi !== undefined);
        for (let i = 0; i < barEvs.length; i++) {
          for (let j = i + 1; j < barEvs.length; j++) {
            const a = barEvs[i] as (typeof barEvs)[number];
            const b = barEvs[j] as (typeof barEvs)[number];
            const a0 = R.toNum(a.onset);
            const a1 = a0 + R.toNum(a.dur);
            const b0 = R.toNum(b.onset);
            const b1 = b0 + R.toNum(b.dur);
            if (a0 < b1 && b0 < a1) {
              expect(belowLowIntervalLimit(a.midi as number, b.midi as number)).toBe(false);
            }
          }
        }
      }
    }
  });
});
