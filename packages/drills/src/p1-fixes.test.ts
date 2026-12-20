import { describe, expect, test } from "bun:test";
import {
  type Answer,
  type FamilyDef,
  type KeySpec,
  skillOf,
  type Trial,
  voicingShapeOf,
} from "@oak/content-kit";
import { trialAudio } from "./audio.ts";
import { FAMILIES } from "./catalog/families.ts";
import { bindFamily, DEFAULT_PROFILE, generateTrial, levelUsesMic } from "./engine.ts";
import { fet } from "./gen/degree.ts";
import { stepChainKey } from "./gen/harmony.ts";
import { MODE_VAMPS } from "./gen/key.ts";
import { arpeggioSteps } from "./gen/melody.ts";
import { NCT_PATTERNS } from "./gen/nct.ts";
import { diatonic } from "./gen/progression.ts";
import { gradeAnswer } from "./grade.ts";
import { diatonicChord, formatRn, MODE_STEPS, mod, parsePc, rnRoot, stepToMidi } from "./kernel.ts";
import { lowIntervalOk, resolutionSteps, rn, voiceChord } from "./music.ts";
import { createRng, trialSeed } from "./rng.ts";
import { trialSkills } from "./skill-focus.ts";

const fam = (id: string): FamilyDef => FAMILIES.find((f) => f.id === id) as FamilyDef;
const draw = (
  id: string,
  level: number,
  category: string,
  i: number,
  open?: readonly string[],
): Trial<Answer> => {
  const def = fam(id);
  const cats = open ?? def.categories.map((c) => c.id);
  return generateTrial(
    bindFamily(def),
    { index: i, family: def.id, level, category, seed: trialSeed(def.id, `p1-${level}-${category}`, i) },
    DEFAULT_PROFILE,
    cats,
  ) as Trial<Answer>;
};

describe("P1 fixes: kernel, intervals, chords, rhythm, key, degree, melody, sound, harmony", () => {
  test("1. rnRoot spells #1 from tonic letter and b2 from supertonic letter", () => {
    const cases: [string, string, string][] = [
      ["C", "C#", "Db"],
      ["G", "G#", "Ab"],
      ["D", "D#", "Eb"],
      ["A", "A#", "Bb"],
      ["E", "E#", "F"],
      ["F", "F#", "Gb"],
      ["Bb", "B", "Cb"],
      ["Eb", "E", "Fb"],
      ["Ab", "A", "Bbb"], // fallback to spellMidi
    ];
    for (const [tonic, wantSharp1, wantFlat2] of cases) {
      const key: KeySpec = { tonic, mode: "major" };
      expect(rnRoot(rn("#1", "dim7"), key)).toBe(wantSharp1);
      if (tonic !== "Ab") expect(rnRoot(rn("b2", "maj"), key)).toBe(wantFlat2);
      else expect(rnRoot(rn("b2", "maj"), key)).toBe("A");
    }
    // Applied chords respect chord.of letter as well (V7/V in C = D, V7/vi in Eb = G).
    expect(rnRoot({ degree: "5", quality: "7", of: "5" }, { tonic: "C", mode: "major" })).toBe("D");
    expect(rnRoot({ degree: "5", quality: "7", of: "6" }, { tonic: "Eb", mode: "major" })).toBe("G");
    // Double-sharp fallback (F# major #1 -> G, not F##).
    expect(rnRoot(rn("#1", "dim7"), { tonic: "F#", mode: "major" })).toBe("G");
  });

  test("2. fam.int.isolated avoids double accidentals in code and params.notes", () => {
    const def = fam("fam.int.isolated");
    for (let lvl = 1; lvl <= def.levels.length; lvl++) {
      for (const cat of def.levels[lvl - 1]?.categories ?? []) {
        for (let i = 0; i < 30; i++) {
          const t = draw("fam.int.isolated", lvl, cat, i);
          expect(t.code).not.toMatch(/[a-g](?:##|bb)\d/);
          for (const note of t.params.notes as string[]) {
            expect(note).not.toMatch(/[A-G](?:##|bb)/);
          }
        }
      }
    }
  });

  test("3A. voiceChord drop2 produces true drop-2 voicings across all roots and inversions", () => {
    for (const quality of ["maj7", "7", "m7"] as const) {
      for (let root = 0; root < 12; root++) {
        for (let inversion = 0; inversion < 4; inversion++) {
          const close = voiceChord(root, quality, { inversion, kind: "close", bass: [48, 59] });
          const drop2 = voiceChord(root, quality, { inversion, kind: "drop2", bass: [48, 59] });
          expect(drop2.midis).not.toEqual(close.midis);
          expect(drop2.midis[0]).toBe(close.midis[0]);
          const chord = {
            root,
            third: mod(root + (quality === "m7" ? 3 : 4), 12),
            fifth: mod(root + 7, 12),
            seventh: mod(root + (quality === "maj7" ? 11 : 10), 12),
          };
          expect(voicingShapeOf(drop2.midis, chord)).toBe("drop-2");
        }
      }
    }
  });

  test("3B. fam.chd.spell uses readableRoot (never Gb dim7 with 3 double flats or C#7#9)", () => {
    for (const [lvl, cat] of [
      [3, "sevenths"],
      [3, "sevenths-dim"],
      [4, "extended"],
    ] as const) {
      for (let i = 0; i < 120; i++) {
        const t = draw("fam.chd.spell", lvl, cat, i);
        const notes = t.expected.text as string[];
        expect(notes.filter((n) => /[#b]{2}/.test(n)).length).toBeLessThanOrEqual(1);
        expect(`${t.params.root}:${t.params.quality}`).not.toBe("Gb:dim7");
        expect(`${t.params.root}:${t.params.quality}`).not.toBe("C#:7#9");
      }
    }
  });

  test("3C. resolutionSteps resolves minor b6 down to 5 and home to 1", () => {
    const Am: KeySpec = { tonic: "A", mode: "minor" };
    expect(resolutionSteps(5, Am)).toEqual([5, 4, 3, 2, 1, 0]);
    expect(resolutionSteps(-2, Am)).toEqual([-2, -3, -4, -5, -6, -7]);
    // Natural minor 5 still resolves up; harmonic minor b6 also resolves down to 5.
    expect(resolutionSteps(4, Am)).toEqual([4, 5, 6, 7]);
    expect(resolutionSteps(5, { tonic: "A", mode: "harmonic minor" })).toEqual([5, 4, 3, 2, 1, 0]);
  });

  test("4. rhythm fixes: swing bass swings & matches bars; meter never empty options; echo swing has offbeat; clave E7 uses g#3", () => {
    // 4A. fam.rhy.swing L3-L4: bass has swung offbeat and 2-bar vamp matching bars: 2
    for (const lvl of [3, 4]) {
      for (let i = 0; i < 20; i++) {
        const t = draw("fam.rhy.swing", lvl, "swung", i);
        const bass = t.events.filter((e) => e.track === "bass");
        expect(bass.length).toBeGreaterThan(0);
        // At least one bass event is shifted off the straight 1/8 or 1/16 grid by swingBy.
        const sub = t.params.subdivision === 16 ? 16 : 8;
        expect(
          bass.some(
            (e) =>
              Math.abs((e.onset[0] / e.onset[1]) * sub - Math.round((e.onset[0] / e.onset[1]) * sub)) > 0.05,
          ),
        ).toBe(true);
        // Both bars of the 2-bar vamp play distinct roots.
        const bar0 = bass.find((e) => e.onset[0] / e.onset[1] < 1)?.midi;
        const bar1 = bass.find((e) => e.onset[0] / e.onset[1] >= 1)?.midi;
        expect(bar0).not.toBe(bar1);
      }
    }

    // 4B. fam.rhy.meter never produces empty options even when openCategories is []
    const m1 = draw("fam.rhy.meter", 1, "4/4", 0, []);
    expect((m1.params.options as string[]).length).toBeGreaterThan(0);
    expect(m1.params.options as string[]).toContain("4/4");
    const m6 = draw("fam.rhy.meter", 6, "7/8", 0, []);
    expect((m6.params.options as string[]).length).toBeGreaterThan(0);
    expect(m6.params.options as string[]).toContain("7/8");

    // 4C. fam.rhy.echo swing always includes at least one offbeat eighth
    for (let i = 0; i < 40; i++) {
      const t = draw("fam.rhy.echo", 6, "swing", i);
      const perc = t.events.filter((e) => e.track === "perc");
      expect(
        perc.some((e) => {
          const pos = (e.onset[0] / e.onset[1]) % 1;
          return Math.abs(pos * 4 - Math.round(pos * 4)) > 0.05;
        }),
      ).toBe(true);
    }

    // 4D. fam.rhy.clave full:true in A major spells E7 with g#3, never ab3
    let sawAMajor = false;
    for (let i = 0; i < 50; i++) {
      const t = draw("fam.rhy.clave", 4, "son-3-2", i);
      if (t.code.includes("[a3,c#4,e4]")) {
        sawAMajor = true;
        expect(t.code).toContain("g#3");
        expect(t.code).not.toContain("ab3");
      }
    }
    expect(sawAMajor).toBe(true);
  });

  test("5. key fixes: mode has no accidental bar-2 triplet or clashing tonic; scale-spell L3 avoids F##; Unicode accidentals in prompts", () => {
    for (const cat of ["major", "minor", "dorian", "mixolydian", "lydian", "phrygian"]) {
      for (let i = 0; i < 20; i++) {
        const t = draw("fam.key.mode", 5, cat, i);
        const key = t.params.key as KeySpec;
        // Bar 2 (onset in [1, 2)) never uses triplet timing (denom 3).
        const bar2 = t.events.filter(
          (e) => e.track === "mel" && e.onset[0] / e.onset[1] >= 1 && e.onset[0] / e.onset[1] < 2,
        );
        for (const e of bar2) expect(e.onset[1] % 3).not.toBe(0);
        // Bars 3 and 4 never hold tonic 0 against a chord that does not contain the tonic.
        const tonicPc = parsePc(key.tonic).pc;
        for (const b of [2, 3]) {
          const mel = t.events.filter((e) => e.track === "mel" && Math.floor(e.onset[0] / e.onset[1]) === b);
          const chords = t.events.filter(
            (e) => e.track === "chords" && Math.floor(e.onset[0] / e.onset[1]) === b,
          );
          if (mel.length > 0 && chords.length > 0) {
            const chordPcs = new Set(chords.map((e) => mod(e.midi as number, 12)));
            expect(chordPcs.has(tonicPc)).toBe(true);
          }
        }
      }
    }

    for (const cat of ["harmonic-minor", "melodic-minor"]) {
      for (let i = 0; i < 60; i++) {
        const t = draw("fam.key.scale-spell", 3, cat, i);
        expect((t.expected.text as string[]).some((n) => /[#b]{2}/.test(n))).toBe(false);
        const key = t.params.key as KeySpec;
        if (/[#b]/.test(key.tonic)) {
          expect(String(t.params.prompt)).toMatch(/[♯♭]/);
          expect(String(t.params.prompt)).not.toContain(`Spell ${key.tonic} `);
        }
      }
    }

    for (const [lvl, cat] of [
      [1, "dominant"],
      [4, "enharmonic"],
    ] as const) {
      let sawAcc = false;
      for (let i = 0; i < 40; i++) {
        const t = draw("fam.key.circle", lvl, cat, i);
        const prompt = String(t.params.prompt);
        if (/[♯♭]/.test(prompt)) sawAcc = true;
        expect(prompt).not.toMatch(/[A-G][#b] major/);
      }
      expect(sawAcc).toBe(true);
    }
  });

  test("6. degree & audio fixes: loop FET avoids m2/m9 clash; sing/resolve avoid double cue; tonic L1-L2 melody above chords; Unicode exposure; no dead deg.3", () => {
    // 6A. fet-major L7 and fet-minor L6 avoid m2/m9 clash on targetBar
    for (const [id, lvl] of [
      ["fam.deg.fet-major", 7],
      ["fam.deg.fet-minor", 6],
    ] as const) {
      const def = fam(id);
      for (const cat of def.levels[lvl - 1]?.categories ?? []) {
        for (let i = 0; i < 10; i++) {
          const t = draw(id, lvl, cat, i);
          const bar = Number(t.params.targetBar);
          const mel = t.events.filter(
            (e) => e.track === "mel" && Math.floor(e.onset[0] / e.onset[1]) === bar,
          );
          const chords = t.events.filter(
            (e) => e.track === "chords" && Math.floor(e.onset[0] / e.onset[1]) === bar,
          );
          for (const m of mel) {
            for (const c of chords) {
              const d = mod((m.midi as number) - (c.midi as number), 12);
              expect(d).not.toBe(1);
              expect(d).not.toBe(11);
            }
          }
        }
      }
    }

    // 6B. trialAudio with key does not double-cue fam.deg.sing or fam.deg.resolve
    for (const [id, cat] of [
      ["fam.deg.sing", "deg.3"],
      ["fam.deg.resolve", "4-3-2-1"],
    ] as const) {
      const t = draw(id, 1, cat, 0);
      const a = trialAudio(t, t.params.key as KeySpec);
      expect(a.cue).toBeNull();
      expect(a.stimulus.events.length).toBeGreaterThan(0);
    }

    // 6C. fam.deg.tonic L1-L2 keeps melody strictly above chords and strong beats on chord tones
    for (const [lvl, cat] of [
      [1, "phrase-1"],
      [2, "phrase-35"],
    ] as const) {
      for (let i = 0; i < 20; i++) {
        const t = draw("fam.deg.tonic", lvl, cat, i);
        const mel = t.events.filter((e) => e.track === "mel").map((e) => e.midi as number);
        const chords = t.events.filter((e) => e.track === "chords").map((e) => e.midi as number);
        expect(Math.min(...mel)).toBeGreaterThan(Math.max(...chords));
      }
    }

    // 6D. fet.exposure uses Unicode ♭/♯
    const minorDef = fam("fam.deg.fet-minor");
    const minorLevel0 = minorDef.levels[0];
    if (!minorLevel0) throw new Error("missing minor level 0");
    const exposed = fet.exposure?.(createRng(1), minorLevel0, minorDef) ?? [];
    expect(exposed.some((e) => e.caption.includes("♭3"))).toBe(true);
    expect(exposed.every((e) => !/^b\d|^#\d/.test(e.caption))).toBe(true);

    // 6E. fam.deg.fet-minor has no dead deg.3 category
    expect(minorDef.categories.map((c) => c.id)).not.toContain("deg.3");
  });

  test("7. nct, melody, sound, pitch, progression, jazz fixes", () => {
    // 7A. fam.mel.nct keeps melody strictly above chords
    for (const cat of ["passing", "neighbour", "appoggiatura", "suspension"]) {
      for (let i = 0; i < 20; i++) {
        const t = draw("fam.mel.nct", 2, cat, i);
        const mel = t.events.filter((e) => e.track === "mel").map((e) => e.midi as number);
        const chords = t.events.filter((e) => e.track === "chords").map((e) => e.midi as number);
        expect(Math.min(...mel)).toBeGreaterThan(Math.max(...chords));
      }
    }

    // 7B. melody chromatic >= 1 chromatic note; arpeggio no major-10th leaps; L4 >= minLen (4)
    for (let i = 0; i < 30; i++) {
      const ch = draw("fam.mel.dictation", 8, "chromatic", i);
      const key = ch.params.key as KeySpec;
      const tonicPc = parsePc(key.tonic).pc;
      const scale = new Set(MODE_STEPS[key.mode].map((s) => mod(tonicPc + s, 12)));
      const mel = ch.events.filter((e) => e.track === "mel").map((e) => e.midi as number);
      expect(mel.some((m) => !scale.has(mod(m, 12)))).toBe(true);

      const arp = draw("fam.mel.dictation", 9, "jazz", i);
      const arpMidis = arp.events.filter((e) => e.track === "mel").map((e) => e.midi as number);
      for (let j = 1; j < arpMidis.length; j++) {
        expect(Math.abs((arpMidis[j] as number) - (arpMidis[j - 1] as number))).toBeLessThan(12);
      }

      const l4 = draw("fam.mel.dictation", 4, "leaps", i);
      expect((l4.expected.degrees as string[]).length).toBeGreaterThanOrEqual(4);
    }

    // 7C. fam.snd.params two-changes with only cutoff open never throws
    for (let i = 0; i < 20; i++) {
      const t = draw("fam.snd.params", 5, "two-changes", i, ["cutoff", "two-changes"]);
      expect((t.expected.choice as string[]).length).toBe(2);
      for (const c of t.expected.choice as string[]) {
        expect(t.params.options as string[]).toContain(c);
      }
    }

    // 7D. Unicode accidentals in pitch keyboard, progression, jazz voicing
    for (let i = 0; i < 20; i++) {
      const pk = draw("fam.pit.keyboard", 3, "enharmonic", i);
      expect(String(pk.params.prompt)).toMatch(/Click [EBCF][♯♭]\./);
    }
    let sawAccProg = false;
    for (let i = 0; i < 30; i++) {
      const pr = draw("fam.har.progression", 1, "diatonic", i);
      const key = pr.params.key as KeySpec;
      if (/[#b]/.test(key.tonic)) {
        sawAccProg = true;
        expect(String(pr.params.prompt)).toMatch(/[♯♭]/);
        expect(String(pr.params.prompt)).not.toContain(`${key.tonic} `);
      }
    }
    expect(sawAccProg).toBe(true);
    for (const [lvl, cat] of [
      [1, "shell"],
      [2, "rootless"],
      [3, "drop2"],
    ] as const) {
      const jv = draw("fam.jzz.voicing", lvl, cat, 0);
      const labels = jv.params.optionLabels as Record<string, string>;
      expect(Object.keys(labels).sort()).toEqual([...(jv.params.options as string[])].sort());
      for (const label of Object.values(labels)) {
        expect(label).not.toMatch(/[A-G][#b]\d/);
      }
      if (cat === "drop2") expect(String(jv.params.prompt)).not.toMatch(/[A-G][#b]\d/);
    }
  });

  test("8. fam.har.bass L5 has cadence context and avoids major-indistinguishable C-G-Am-F minor rotations", () => {
    const majorLike = new Set(["b3,b7,1,b6", "b7,1,b6,b3", "b3,1,4,b7"]);
    for (let i = 0; i < 120; i++) {
      const t = draw("fam.har.bass", 5, "minor", i);
      expect(t.cue.context).toBe("cadence");
      const degs = t.expected.degrees as string[];
      expect(majorLike.has(degs.join(","))).toBe(false);
    }
  });

  test("9. Locrian diatonicChord & diatonic spell degree 5 as b5 (bV, root F in B Locrian) and Lydian degree 4 as #4", () => {
    const bLoc: KeySpec = { tonic: "B", mode: "locrian" };
    const v5 = diatonicChord(bLoc, 5);
    expect(v5).toEqual({ degree: "b5", quality: "maj" });
    expect(formatRn(v5)).toBe("bV");
    expect(rnRoot(v5, bLoc)).toBe("F");
    expect(diatonic(bLoc, 5).chord.degree).toBe("b5");

    const fLyd: KeySpec = { tonic: "F", mode: "lydian" };
    const iv4 = diatonicChord(fLyd, 4);
    expect(iv4).toEqual({ degree: "#4", quality: "dim" });
    expect(formatRn(iv4)).toBe("#ivo");
    expect(rnRoot(iv4, fLyd)).toBe("B");
    expect(diatonic(fLyd, 4).chord.degree).toBe("#4");
  });

  test("10. arrangement spells borrowed/altered/minor-dominant chords from their chord root (never ab for E7b9 in Am or a# for bVI in D)", () => {
    // Minor ii-V-i in A minor: V7b9 is E7b9 (must contain g#, never ab).
    let sawAm = false;
    for (let i = 0; i < 120; i++) {
      const t = draw("fam.jzz.ii-v", 2, "minor-ii-V", i);
      const key = t.params.key as KeySpec;
      if (key.tonic === "A" && key.mode === "minor") {
        sawAm = true;
        expect(t.code).toContain("g#");
        expect(t.code).not.toMatch(/\bab\d/);
      }
    }
    expect(sawAm).toBe(true);

    // Borrowed bVI (or iv) in D major via fam.har.bass: Bb must spell bb, never a#.
    let sawDMajB6 = false;
    for (let i = 0; i < 300; i++) {
      const t = draw("fam.har.bass", 7, "borrowed", i);
      const key = t.params.key as KeySpec;
      const degs = t.expected.degrees as string[];
      if (key.tonic === "D" && key.mode === "major" && degs.includes("b6")) {
        sawDMajB6 = true;
        expect(t.code).toContain("bb");
        expect(t.code).not.toMatch(/\ba#\d/);
      }
    }
    expect(sawDMajB6).toBe(true);
  });

  test("11. fam.jzz.ii-v chain steps via diatonic letter (-M2, +P4) and simplifies past 6 accidentals", () => {
    expect(stepChainKey({ tonic: "Ab", mode: "major" }, "down-whole-step").tonic).toBe("Gb");
    expect(stepChainKey({ tonic: "Gb", mode: "major" }, "down-whole-step").tonic).toBe("E");
    expect(stepChainKey({ tonic: "Db", mode: "major" }, "up-fourth").tonic).toBe("Gb");
    expect(stepChainKey({ tonic: "Gb", mode: "major" }, "up-fourth").tonic).toBe("B");
    expect(stepChainKey({ tonic: "Db", mode: "major" }, "down-whole-step").tonic).toBe("B");
    expect(stepChainKey({ tonic: "Eb", mode: "major" }, "down-whole-step").tonic).toBe("Db");

    let checked = 0;
    for (let i = 0; i < 120; i++) {
      const t = draw("fam.jzz.ii-v", 4, "chain", i);
      const keys = (t.params.keys as KeySpec[]).map((k) => k.tonic);
      const joined = keys.join("→");
      expect(joined).not.toContain("Ab→F#");
      expect(joined).not.toContain("Db→F#");
      checked++;
    }
    expect(checked).toBe(120);
  });

  test("12. P0-3 cadence generator: clean bass/triad separation, no M7 leap in DC, no A2 in minor-PAC, soprano <= C6", () => {
    const cats = ["PAC", "IAC", "HC", "PC", "DC", "bVII-I", "minor-plagal", "minor-PAC", "minor-HC"];
    for (const cat of cats) {
      for (let i = 0; i < 40; i++) {
        const t = draw("fam.har.cadence", 4, cat, i);
        const byOnset = new Map<string, number[]>();
        for (const e of t.events) {
          if (e.track !== "chords" || e.midi === null) continue;
          const k = `${e.onset[0]}/${e.onset[1]}`;
          const list = byOnset.get(k) ?? [];
          list.push(e.midi);
          byOnset.set(k, list);
        }
        expect(byOnset.size).toBe(4);
        let maxTriad = 0;
        for (const notes of byOnset.values()) {
          const sorted = [...notes].sort((a, b) => a - b);
          const bass = sorted[0] as number;
          const triadLo = sorted[1] as number;
          expect(bass).toBeGreaterThanOrEqual(36);
          expect(bass).toBeLessThanOrEqual(47);
          expect(triadLo).toBeGreaterThanOrEqual(55);
          expect(triadLo - bass).toBeGreaterThanOrEqual(7);
          expect(lowIntervalOk(sorted)).toBe(true);
          maxTriad = Math.max(maxTriad, sorted.at(-1) as number);
        }
        const mel = t.events.filter((e) => e.track === "mel").map((e) => e.midi as number);
        expect(Math.min(...mel)).toBeGreaterThan(maxTriad);
        expect(Math.max(...mel)).toBeLessThanOrEqual(84);
        if (cat === "DC") {
          for (let j = 1; j < mel.length; j++) {
            expect(Math.abs((mel[j] as number) - (mel[j - 1] as number))).toBeLessThan(11);
          }
        }
        if (cat === "minor-PAC") {
          const key = t.params.key as KeySpec;
          const tonicPc = parsePc(key.tonic).pc;
          for (let j = 1; j < mel.length; j++) {
            const prevPc = mod((mel[j - 1] as number) - tonicPc, 12);
            const curPc = mod((mel[j] as number) - tonicPc, 12);
            expect([prevPc, curPc]).not.toEqual([8, 11]);
          }
        }
      }
    }
  });

  test("13. P1-7 lowIntervalOk thresholds, degree/motion/lead-sheet voicing floors, and arpeggioSteps", () => {
    // Acoustic LIL thresholds: 2nds < 52, 3rds < 48, 4ths < 46, tritones < 47, 5ths < 40.
    expect(lowIntervalOk([51, 52])).toBe(false);
    expect(lowIntervalOk([51, 53])).toBe(false);
    expect(lowIntervalOk([52, 53])).toBe(true);
    expect(lowIntervalOk([52, 54])).toBe(true);
    expect(lowIntervalOk([47, 50])).toBe(false);
    expect(lowIntervalOk([47, 51])).toBe(false);
    expect(lowIntervalOk([48, 51])).toBe(true);
    expect(lowIntervalOk([48, 52])).toBe(true);
    expect(lowIntervalOk([45, 50])).toBe(false);
    expect(lowIntervalOk([46, 51])).toBe(true);
    expect(lowIntervalOk([46, 52])).toBe(false);
    expect(lowIntervalOk([47, 53])).toBe(true);
    expect(lowIntervalOk([39, 46])).toBe(false);
    expect(lowIntervalOk([40, 47])).toBe(true);

    // degree.ts tonic phrase L1-L2 chords >= 53 and LIL-clean.
    for (const [lvl, cat] of [
      [1, "phrase-1"],
      [2, "phrase-35"],
    ] as const) {
      for (let i = 0; i < 40; i++) {
        const t = draw("fam.deg.tonic", lvl, cat, i);
        const byOnset = new Map<string, number[]>();
        for (const e of t.events) {
          if (e.track !== "chords" || e.midi === null) continue;
          const k = `${e.onset[0]}/${e.onset[1]}`;
          const list = byOnset.get(k) ?? [];
          list.push(e.midi);
          byOnset.set(k, list);
        }
        for (const notes of byOnset.values()) {
          expect(Math.min(...notes)).toBeGreaterThanOrEqual(53);
          expect(lowIntervalOk(notes)).toBe(true);
        }
      }
    }

    // motion.ts chords >= 48 and LIL-clean.
    for (const [lvl, cat] of [
      [1, "parallel-step"],
      [2, "parallel-leap"],
    ] as const) {
      for (let i = 0; i < 40; i++) {
        const t = draw("fam.har.motion", lvl, cat, i);
        for (let b = 0; b < 4; b++) {
          const notes = t.events
            .filter((e) => e.track === "chords" && Math.floor(e.onset[0] / e.onset[1]) === b)
            .map((e) => e.midi as number);
          expect(Math.min(...notes)).toBeGreaterThanOrEqual(48);
          expect(lowIntervalOk(notes)).toBe(true);
        }
      }
    }

    // lead-sheet chords LIL-clean.
    for (let i = 0; i < 40; i++) {
      const t = draw("fam.not.read", 3, "lead-sheet", i);
      for (let b = 0; b < 4; b++) {
        const notes = t.events
          .filter((e) => e.track === "chords" && Math.floor(e.onset[0] / e.onset[1]) === b)
          .map((e) => e.midi as number);
        expect(Math.min(...notes)).toBeGreaterThanOrEqual(51);
        expect(lowIntervalOk(notes)).toBe(true);
      }
    }

    // arpeggioSteps: endOnTonic checks step % 7 === 0 (0 or 7), no leaps into/out of 6, rising 4->6 resolves to 7.
    const arpIdx = new Map([
      [0, 0],
      [2, 1],
      [4, 2],
      [6, 3],
      [7, 4],
      [9, 5],
    ]);
    let sawOctaveTonic = false;
    for (let i = 0; i < 200; i++) {
      const line = arpeggioSteps(createRng(i + 1), { length: 7, endOnTonic: true });
      const last = line.at(-1) as number;
      expect(last % 7).toBe(0);
      if (last === 7) sawOctaveTonic = true;
      for (let j = 1; j < line.length; j++) {
        const prev = line[j - 1] as number;
        const cur = line[j] as number;
        if (prev === 6 || cur === 6) {
          expect(Math.abs((arpIdx.get(cur) as number) - (arpIdx.get(prev) as number))).toBe(1);
        }
        if (j >= 2 && line[j - 1] === 6 && (line[j - 2] as number) < 6) {
          expect(cur).toBe(7);
        }
      }
    }
    expect(sawOctaveTonic).toBe(true);
  });

  test("14. P1-8 & P1-9: modeId ends vamps on tonic with chord-tone alignment; formBlues iv-arrival starts on tonic", () => {
    for (const [id, m] of Object.entries(MODE_VAMPS)) {
      for (const v of m.vamps) {
        expect([id, v[0]?.degree, v[3]?.degree]).toEqual([id, "1", "1"]);
      }
    }
    for (const cat of ["major", "minor", "dorian", "mixolydian", "lydian", "phrygian"]) {
      for (let i = 0; i < 24; i++) {
        const t = draw("fam.key.mode", 5, cat, i);
        const key = t.params.key as KeySpec;
        const tonicPc = parsePc(key.tonic).pc;
        // Bar 4 always sounds tonic in melody and tonic chord.
        const bar4Mel = t.events.filter(
          (e) => e.track === "mel" && Math.floor(e.onset[0] / e.onset[1]) === 3,
        );
        const bar4Ch = t.events.filter(
          (e) => e.track === "chords" && Math.floor(e.onset[0] / e.onset[1]) === 3,
        );
        expect(bar4Mel.length).toBeGreaterThan(0);
        expect(mod((bar4Mel[0]?.midi as number) - tonicPc, 12)).toBe(0);
        expect(bar4Ch.some((e) => mod((e.midi as number) - tonicPc, 12) === 0)).toBe(true);
        // Strong beats of bars 1 and 2 (onset 0 and 1) are chord tones of bars 1 and 2.
        for (const b of [0, 1]) {
          const melBeat1 = t.events.find((e) => e.track === "mel" && e.onset[0] / e.onset[1] === b);
          const chPcs = new Set(
            t.events
              .filter((e) => e.track === "chords" && Math.floor(e.onset[0] / e.onset[1]) === b)
              .map((e) => mod(e.midi as number, 12)),
          );
          expect(chPcs.has(mod(melBeat1?.midi as number, 12))).toBe(true);
        }
      }
    }

    // formBlues iv-arrival excludes cold bar-9 start.
    const seenStarts = new Set<number>();
    for (let i = 0; i < 80; i++) {
      const t = draw("fam.frm.blues", 2, "iv-arrival", i);
      const start = t.params.startBar as number;
      seenStarts.add(start);
      expect([1, 3, 11]).toContain(start);
      expect(start).not.toBe(9);
    }
    expect([...seenStarts].sort((a, b) => a - b)).toEqual([1, 3, 11]);
  });

  test("15. drill correctness: chord text grading, rev 3 choices, extended spelling, theoretical RN roots, appoggiatura leaps, level mic, new checkpoint categories", () => {
    // 15A. textKind: "chord" accepts equivalent chord spellings while distinguishing enharmonic roots & qualities.
    const chordTrial = (expected: string) =>
      ({
        ...draw("fam.har.rn", 4, "sevenths", 0),
        expected: { text: [expected] },
        params: { ui: "text", textKind: "chord" },
      }) as Trial<Answer>;
    const ok = (expected: string, got: string) =>
      gradeAnswer(chordTrial(expected), { answer: { text: [got] }, rtMs: 1000, replays: 0 }).credit;
    expect(ok("Ab^7", "Abmaj7")).toBe(1);
    expect(ok("Ab^7", "ab^7")).toBe(1);
    expect(ok("Abmaj7", "Ab^7")).toBe(1);
    expect(ok("Dm7b5", "Dø7")).toBe(1);
    expect(ok("Dø7", "dm7b5")).toBe(1);
    expect(ok("Bo", "Bdim")).toBe(1);
    expect(ok("Bo", "B°")).toBe(1);
    expect(ok("Caug", "C+")).toBe(1);
    expect(ok("F#m", "F#min")).toBe(1);
    expect(ok("F#m", "f#m")).toBe(1);
    expect(ok("F#m", "Gbm")).toBe(0);
    expect(ok("Ab^7", "Ab7")).toBe(0);
    expect(ok("Ab^7", "Abm7")).toBe(0);
    expect(ok("Dm7b5", "Dm7")).toBe(0);

    // 15B. fam.code.functions rev always emits 3 distinct choices (including seed 4).
    const fnDef = fam("fam.code.functions");
    for (let seed = 0; seed < 100; seed++) {
      const t = generateTrial(
        bindFamily(fnDef),
        { index: 0, family: fnDef.id, level: 3, category: "rev", seed },
        DEFAULT_PROFILE,
        ["rev"],
      );
      const opts = t.params.options as string[];
      expect(opts).toHaveLength(3);
      expect(new Set(opts).size).toBe(3);
      expect(opts).toContain(t.expected.choice?.[0] as string);
    }

    // 15C. fam.chd.spell extended never forces double accidentals (e.g. F## on 7#9).
    for (let i = 0; i < 120; i++) {
      const t = draw("fam.chd.spell", 4, "extended", i);
      for (const note of t.expected.text ?? []) {
        expect(note).not.toMatch(/bb|##/);
      }
    }

    // 15D. fam.har.rn never asks for "code spelling" on theoretical E#/B#/Fb/Cb chord roots.
    for (const [level, cat] of [
      [2, "major-triads"],
      [3, "minor-triads"],
      [4, "sevenths"],
      [4, "minor-sevenths"],
      [5, "borrowed-flats"],
      [5, "borrowed-bIII"],
    ] as const) {
      for (let i = 0; i < 120; i++) {
        const t = draw("fam.har.rn", level, cat, i);
        if (t.params.ui === "text") {
          expect(t.expected.text?.[0] ?? "").not.toMatch(/^(?:E#|B#|Fb|Cb)(?![#b])|^[A-G](?:##|bb)/);
        }
      }
    }

    // 15E. appoggiatura patterns use musical leaps (never an 11-semitone M7 leap).
    const cMaj: KeySpec = { tonic: "C", mode: "major" };
    for (const p of NCT_PATTERNS.appoggiatura ?? []) {
      const prev = stepToMidi((p.mel[p.marked - 1] as [number, number])[0], cMaj, 4);
      const cur = stepToMidi((p.mel[p.marked] as [number, number])[0], cMaj, 4);
      const leap = Math.abs(cur - prev);
      expect(leap).toBeGreaterThanOrEqual(3);
      expect(leap).toBeLessThanOrEqual(9);
    }

    // 15F. levelUsesMic respects Level 1 mic: false on fam.jzz.guide while keeping Levels 2–4 mic: true.
    const guide = fam("fam.jzz.guide");
    expect(levelUsesMic(guide, 1)).toBe(false);
    expect(levelUsesMic(guide, 2)).toBe(true);
    expect(levelUsesMic(guide, 3)).toBe(true);
    expect(levelUsesMic(guide, 4)).toBe(true);

    // 15G. New ear categories for F05 (lift), R15 (displaced), D09 (density) produce clean audio-backed trials.
    const liftDef = fam("fam.frm.sections");
    const liftAnswers = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const t = draw("fam.frm.sections", 4, "lift", i);
      expect(t.events.length).toBeGreaterThan(0);
      expect(trialSkills(liftDef, t.category, t.params).map(skillOf)).toEqual(["F05"]);
      expect(t.params.options).toEqual(["register", "density", "same"]);
      liftAnswers.add(t.expected.choice?.[0] as string);
    }
    expect([...liftAnswers].sort()).toEqual(["density", "register", "same"]);

    const syncDef = fam("fam.rhy.syncopation");
    const dispAnswers = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const t = draw("fam.rhy.syncopation", 5, "displaced", i);
      expect(t.events.length).toBeGreaterThan(0);
      expect(trialSkills(syncDef, t.category, t.params).map(skillOf)).toEqual(["R15"]);
      expect(t.params.options).toEqual(["straight", "displaced"]);
      dispAnswers.add(t.expected.choice?.[0] as string);
    }
    expect([...dispAnswers].sort()).toEqual(["displaced", "straight"]);

    const rolesDef = fam("fam.snd.roles");
    const densAnswers = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const t = draw("fam.snd.roles", 4, "density", i);
      expect(t.events.length).toBeGreaterThan(0);
      expect(trialSkills(rolesDef, t.category, t.params).map(skillOf)).toEqual(["D09"]);
      expect(t.params.options).toEqual(["thickens", "thins", "steady"]);
      densAnswers.add(t.expected.choice?.[0] as string);
    }
    expect([...densAnswers].sort()).toEqual(["steady", "thickens", "thins"]);
  });
});
