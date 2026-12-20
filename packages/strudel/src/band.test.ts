// The Band's register in every key (contracts §5.10): Band code is written in C, so `{{key}}` from F♯ to B
// must not lift the whole Band up to a fifth. Checked on the real Band code of every band, flavour and stage
// in all twelve major keys, evaluated in headless Strudel, the way an app hands a Band to the adapter.
import { describe, expect, test } from "bun:test";
import { evalHeadless } from "@oak/grader/testing";
import { belowLowIntervalLimit } from "@oak/theory";
import { BAND_STAGES, bandCodeAt, bands } from "../../../content/bands/index.ts";
import {
  bandCodeFor,
  bandOctave,
  chordBandOctave,
  firstScaleOf,
  foldBandRegister,
  keyPlanAt,
  learnerKeyPlanOf,
  straightenBandCode,
  tonicOffset,
} from "./band.ts";
import type { BandSetup } from "./types.ts";

const TONICS = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"] as const;

/** What every app does with a Band before the adapter sees it: `{{key}}` → `<tonic>4:<mode>`. */
function setupOf(code: string, tonic: string, followsLearnerKey = false): BandSetup {
  return {
    band: "band.two-chord-vamp" as never,
    flavour: "flavour.pop" as never,
    code: code.replaceAll("{{key}}", `${tonic}4:major`),
    followsLearnerKey,
    tracks: ["drums", "bass", "chords"],
  };
}

async function rangeOf(code: string, bars: number): Promise<Record<string, [number, number]>> {
  const r = await evalHeadless(`setcpm(90/4)\n${code}`, bars);
  const out: Record<string, [number, number]> = {};
  for (const e of r.events) {
    if (e.midi === null) continue;
    const m = Math.round(e.midi);
    const cur = out[e.track];
    out[e.track] = cur ? [Math.min(cur[0], m), Math.max(cur[1], m)] : [m, m];
  }
  return out;
}

describe("register fold", () => {
  test("tonic offsets and folded octaves", () => {
    expect(TONICS.map(tonicOffset)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(["Cb", "B#", "E#", "Fb"].map(tonicOffset)).toEqual([-1, 12, 5, 4]);
    // C to F stay, F♯/G♭ to B go down an octave; Cb4 is already B3, B#3 is C4.
    expect(TONICS.map((t) => bandOctave(t, 4))).toEqual([4, 4, 4, 4, 4, 4, 3, 3, 3, 3, 3, 3]);
    expect([bandOctave("Cb", 4), bandOctave("B#", 4), bandOctave("Gb", 2)]).toEqual([4, 3, 1]);
    // Chord tracks keep C through B at the authored octave so close voicings never drop into octave-2 LIL mud.
    expect(TONICS.map((t) => chordBandOctave(t, 4))).toEqual([4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]);
    expect([chordBandOctave("Cb", 4), chordBandOctave("B#", 4)]).toEqual([5, 3]);
  });
  test("only scale names inside .scale() strings move; chords: stays above the LIL floor while bass: folds", () => {
    expect(foldBandRegister('n("0").scale("A4:minor").s("piano") // A4:minor')).toBe(
      'n("0").scale("A3:minor").s("piano") // A4:minor',
    );
    expect(foldBandRegister('n("0").scale("<C4:major G4:major F#2:harmonic:minor>")')).toBe(
      'n("0").scale("<C4:major G3:major F#1:harmonic:minor>")',
    );
    expect(
      foldBandRegister(
        'bass: n("-14").scale("A4:major").s("ebass")\nchords: n("[-7,-5,-3]").scale("A4:major").s("piano")',
      ),
    ).toBe(
      'bass: n("-14").scale("A3:major").s("ebass")\nchords: n("[-7,-5,-3]").scale("A4:major").s("piano")',
    );
  });
});

describe("every band, flavour and stage keeps its register in all twelve keys", () => {
  const cases: { id: string; flavour: string; staged: boolean; code: string; bars: number }[] = [];
  for (const b of bands)
    for (const flavour of Object.keys(b.code))
      for (const staged of [false, true]) {
        if (staged && !BAND_STAGES[b.id]?.[flavour as keyof (typeof BAND_STAGES)[string]]?.length) continue;
        cases.push({ id: b.id, flavour, staged, code: bandCodeAt(b, flavour, () => staged), bars: b.bars });
      }
  test("there is something to check", () => {
    expect(cases.length).toBeGreaterThan(10);
    expect(cases.some((c) => c.staged)).toBe(true);
  });
  for (const c of cases)
    test(`${c.id} × ${c.flavour}${c.staged ? " (latest stage)" : ""}`, async () => {
      // Each range renders the whole arrangement. C is also the first test
      // case, and the unfolded and folded scores are identical through F.
      const reference = bandCodeFor(setupOf(c.code, "C"), ctx("C", ""));
      const inC = await rangeOf(reference, c.bars);
      expect(Object.keys(inC).length).toBeGreaterThan(0);
      const wrong: string[] = [];
      let unfoldedTooHigh = false;
      for (const tonic of TONICS) {
        const setup = setupOf(c.code, tonic);
        const folded = bandCodeFor(setup, ctx(tonic, ""));
        const r = folded === reference ? inC : await rangeOf(folded, c.bars);
        for (const [track, [lo, hi]] of Object.entries(r)) {
          const [cLo, cHi] = inC[track] as [number, number];
          // Bass folds within a tritone below to a fourth above C; chords stay at or above C (up to a
          // major seventh above) so F♯–B close voicings never drop into octave-2 low-interval mud.
          const ok = track === "chords" ? lo >= cLo && hi <= cHi + 11 : lo >= cLo - 6 && hi <= cHi + 5;
          if (!ok) wrong.push(`${tonic} ${track} ${lo}..${hi} (C: ${cLo}..${cHi})`);
        }
        // The negative control needs one actual out-of-range rendering.
        // Check the playable score in every key even after finding it.
        if (!unfoldedTooHigh && setup.code !== folded) {
          const raw = await rangeOf(setup.code, c.bars);
          unfoldedTooHigh = Object.entries(raw).some(([t, [, hi]]) => hi > (inC[t]?.[1] ?? 0) + 5);
        }
      }
      expect(wrong).toEqual([]);
      // The fold is what keeps it there: read literally, some key rises more than a fourth.
      expect(unfoldedTooHigh).toBe(true);
    });
});

function ctx(tonic: string, learnerCode: string) {
  return { key: { tonic, mode: "major" } as never, defaultBpm: 90, learnerCode };
}

describe("a Band that follows the learner's key", () => {
  const vamp = bands.find((b) => b.id === "band.two-chord-vamp");
  const code = vamp ? bandCodeAt(vamp, "flavour.pop", () => false) : "";
  test("a tune in B folds the bass below C while keeping chords above octave-2 LIL mud", async () => {
    const inC = await rangeOf(bandCodeFor(setupOf(code, "C", true), ctx("C", 'n("0").scale("C4:major")')), 2);
    const inB = await rangeOf(bandCodeFor(setupOf(code, "C", true), ctx("C", 'n("0").scale("B4:major")')), 2);
    expect((inB.bass?.[0] as number) - (inC.bass?.[0] as number)).toBe(-1);
    expect((inB.chords?.[0] as number) - (inC.chords?.[0] as number)).toBe(11);
  });
  test("a patterned key plan moves the Band bar by bar, each key in its register", async () => {
    const learner = 'mel: n("0 2 4 2").scale("<C4:major G4:major D4:major>")';
    const band = bandCodeFor(setupOf(code, "C", true), ctx("C", learner));
    expect(band).toContain('.scale("<C4:major G3:major D4:major>")');
    expect(band).toContain('.scale("<C4:major G4:major D4:major>")');
    const r = await evalHeadless(`setcpm(90/4)\n${learner}\n${band}`, 3);
    const keysOf = (track: string) =>
      [0, 1, 2].map((cycle) => [
        ...new Set(
          r.events.filter((e) => e.track === track && Math.floor(e.onset) === cycle).map((e) => e.scale),
        ),
      ]);
    expect(keysOf("chords")).toEqual([["C4 major"], ["G4 major"], ["D4 major"]]);
    expect(keysOf("bass")).toEqual([["C4 major"], ["G3 major"], ["D4 major"]]);
    // The learner's line is untouched.
    expect(keysOf("mel")).toEqual([["C4 major"], ["G4 major"], ["D4 major"]]);
  });
  // Wave 6 (U17, C7, CF-A): the lift. Contracts §6.8 item 4 writes a key change after arrange() or as a lifted
  // section const; the Band follows both, and a key a step up is played a step up.
  test("the lift after arrange(): the Band rises a whole step with the last chorus, on every track", async () => {
    const learner = [
      'const melVerse = n("<[0 2 4 2] [4 2 1 ~]>")',
      'const melChorus = n("<[7 6 4 2] [4 ~ 2 ~]>")',
      'const bassVerse = n("<0 3>")',
      'kick: s("bd*4")',
      'bass: arrange([2, bassVerse], [2, bassVerse], [2, bassVerse]).scale("<F2:major!4 G2:major!2>").s("ebass")',
      'mel: arrange([2, melVerse], [2, melChorus], [2, melChorus]).scale("<F4:major!4 G4:major!2>").s("piano")',
    ].join("\n");
    expect(learnerKeyPlanOf(learner)).toBe("<F2:major!4 G2:major!2>");
    const band = bandCodeFor(setupOf(code, "F", true), ctx("F", learner));
    // F is the top of the register (octave 4); G alone would fold to octave 3, a seventh down. It is a lift: up.
    expect(band).toContain('.scale("<F4:major!4 G4:major!2>")');
    const r = await evalHeadless(`setcpm(90/4)\n${learner}\n${band}`, 6);
    const lowest = (track: string, from: number, to: number) =>
      Math.min(
        ...r.events
          .filter((e) => e.track === track && e.onset >= from && e.onset < to && e.midi !== null)
          .map((e) => e.midi as number),
      );
    for (const track of ["bass", "chords"]) {
      // The vamp is two bars: bars 3–4 (in F) and bars 5–6 (in G) play the same degrees, a whole step apart.
      expect([track, lowest(track, 4, 6) - lowest(track, 2, 4)]).toEqual([track, 2]);
      const keys = [...new Set(r.events.filter((e) => e.track === track).map((e) => e.scale))];
      expect(keys).toEqual(["F4 major", "G4 major"]);
    }
  });
  test("a half-step lift and a lift out of B: up a step, never down a seventh", () => {
    const plan = (arg: string) => keyPlanAt(arg, 4);
    expect(plan("<F4:major!16 F#4:major!8>")).toBe("<F4:major!16 F#4:major!8>");
    expect(plan("<C4:major!16 D4:major!8>")).toBe("<C4:major!16 D4:major!8>");
    expect(plan("<B4:major!16 C4:major!8>")).toBe("<B3:major!16 C4:major!8>");
    expect(plan("<A4:major!8 B4:major!8 C#4:major!8>")).toBe("<A3:major!8 B3:major!8 C#4:major!8>");
    // Two lifts in a row keep rising; the Band is then a step above its register for the last section.
    expect(plan("<E4:major!8 F4:major!8 G4:major!8>")).toBe("<E4:major!8 F4:major!8 G4:major!8>");
    // A step down is a step down.
    expect(plan("<G4:major!8 F4:major!8>")).toBe("<G3:major!8 F3:major!8>");
  });
  test("a wider move goes back to the register: to the dominant and round the fifths without drifting", () => {
    expect(keyPlanAt("<C4:major!8 G4:major!8 C4:major!8>", 4)).toBe("<C4:major!8 G3:major!8 C4:major!8>");
    expect(keyPlanAt("<C4:major G4:major D4:major A4:major E4:major B4:major>", 4)).toBe(
      "<C4:major G3:major D4:major A3:major E4:major B3:major>",
    );
    // The relative minor and back (U17.L01's neighbours): each in its own register.
    expect(keyPlanAt("<C4:major!8 A4:minor!8>", 4)).toBe("<C4:major!8 A3:minor!8>");
    // The Band line's own octave is kept (a bass line written at octave 2).
    expect(keyPlanAt("<F4:major!4 G4:major!2>", 2)).toBe("<F2:major!4 G2:major!2>");
  });
  test("the plan is found on whichever track carries it, behind a part in one key", () => {
    const learner = [
      'pad: n("[0,2,4]").scale("C3:major").s("pad")',
      'mel: arrange([8, melVerse], [8, melChorus]).scale("<C4:major!8 D4:major!8>").s("piano")',
    ].join("\n");
    expect(learnerKeyPlanOf(learner)).toBe("<C4:major!8 D4:major!8>");
    expect(bandCodeFor(setupOf(code, "C", true), ctx("C", learner))).toContain(
      '.scale("<C4:major!8 D4:major!8>")',
    );
  });
  test("a lifted section const (the other form of §6.8) is read as a plan, bar counts from arrange()", async () => {
    const learner = [
      'const melVerse = n("<[0 2 4 2] [4 2 1 ~]>").scale("C4:major")',
      'const melChorus = n("<[7 6 4 2] [4 ~ 2 ~]>").scale("C4:major")',
      'const melChorus2 = n("<[7 6 4 2] [4 ~ 2 ~]>").scale("D4:major")',
      "",
      'mel: arrange([8, melVerse], [8, melChorus], [4, silence], [8, melChorus2]).s("piano")',
    ].join("\n");
    // The rest stays in the key before it; the lift starts where the lifted section does.
    expect(learnerKeyPlanOf(learner)).toBe("<C4:major!20 D4:major!8>");
    const band = bandCodeFor(setupOf(code, "C", true), ctx("C", learner));
    expect(band).toContain('.scale("<C4:major!20 D4:major!8>")');
    const r = await evalHeadless(`setcpm(90/4)\n${learner}\n${band}`, 28);
    const keyAt = (bar: number) => [
      ...new Set(
        r.events.filter((e) => e.track === "bass" && Math.floor(e.onset) === bar).map((e) => e.scale),
      ),
    ];
    expect([keyAt(0), keyAt(19), keyAt(20), keyAt(27)]).toEqual([
      ["C4 major"],
      ["C4 major"],
      ["D4 major"],
      ["D4 major"],
    ]);
  });
  test("sections in one key, and code with chord names only, are no plan", () => {
    expect(
      learnerKeyPlanOf(
        'const melVerse = n("0").scale("C4:major")\nconst melChorus = n("4").scale("C4:major")\nmel: arrange([4, melVerse], [4, melChorus])',
      ),
    ).toBeNull();
    expect(learnerKeyPlanOf('chords: chord("<C F G C>").voicing()')).toBeNull();
    expect(learnerKeyPlanOf('// .scale("<C4:major D4:major>")\nmel: n("0").scale("C4:major")')).toBeNull();
  });
  test("a Band in sections follows the form and the key plan at once", async () => {
    const sectioned = bands.find((b) => b.id === "band.sections");
    if (!sectioned) throw new Error("band.sections is missing");
    const learner = [
      'const melVerse = n("<[0 2 4 2] [4 2 1 ~]>")',
      'const melChorus = n("<[7 6 4 2] [4 ~ 2 ~]>")',
      'const melChorus2 = n("<[7 6 4 2] [4 ~ 2 ~]>")',
      'mel: arrange([4, melVerse], [4, melChorus], [4, melChorus2]).scale("<C4:major!8 D4:major!4>").s("piano")',
    ].join("\n");
    const band = bandCodeFor(
      setupOf(
        bandCodeAt(sectioned, "flavour.pop", () => true),
        "C",
        true,
      ),
      ctx("C", learner),
    );
    expect(band).toContain("arrange([4, bassVerse], [4, bassChorus], [4, bassChorus])");
    expect(band).toContain('.scale("<C4:major!8 D4:major!4>")');
    const r = await evalHeadless(`setcpm(90/4)\n${learner}\n${band}`, 12);
    const pcsOf = (track: string, bar: number) =>
      r.events
        .filter((e) => e.track === track && Math.floor(e.onset) === bar && e.midi !== null)
        .map((e) => (e.midi as number) % 12);
    // The second chorus plays the first chorus's bars a whole step up, bar for bar.
    for (let bar = 0; bar < 4; bar++)
      for (const track of ["bass", "chords"])
        expect([track, bar, pcsOf(track, 8 + bar)]).toEqual([
          track,
          bar,
          pcsOf(track, 4 + bar).map((pc) => (pc + 2) % 12),
        ]);
  });
  test("without a patterned key, the Band keeps one key: bass folds and chords stay above LIL mud", () => {
    const band = bandCodeFor(setupOf(code, "A", true), ctx("A", 's("bd")'));
    const bassLine = band.split("\n").find((l) => l.startsWith("bass:")) ?? "";
    const chordsLine = band.split("\n").find((l) => l.startsWith("chords:")) ?? "";
    expect(bassLine).toContain('.scale("A3:major")');
    expect(chordsLine).toContain('.scale("A4:major")');
  });
  test("lowercase tonics and mixed-case modes are recognized and normalized", () => {
    expect(firstScaleOf('mel: n("0 2 4").scale("g4:major")')).toEqual({
      tonic: "G",
      octave: 4,
      mode: "major",
    });
    expect(firstScaleOf('mel: n("0 2 4").scale("f#4:Harmonic:Minor")')).toEqual({
      tonic: "F#",
      octave: 4,
      mode: "harmonic:minor",
    });
    expect(foldBandRegister('n("0").scale("g4:Major")')).toBe('n("0").scale("G3:major")');
    expect(keyPlanAt("<f4:Major!4 g4:MAJOR!2>", 4)).toBe("<F4:major!4 G4:major!2>");
    expect(learnerKeyPlanOf('mel: n("0").scale("<c4:major!8 d4:Major!8>")')).toBe("<c4:major!8 d4:Major!8>");
    const band = bandCodeFor(setupOf(code, "C", true), ctx("C", 'mel: n("0 2 4").scale("g4:major")'));
    expect(band).toContain('.scale("G3:major")');
    expect(band).not.toContain("C4:major");
  });
});

describe('feel: "straight" on swung Bands', () => {
  test("straightenBandCode strips .swingBy(...) and .swing(...) cleanly", () => {
    expect(straightenBandCode('drums: s("rd*8").swingBy(1/3, 4).gain(.6)')).toBe('drums: s("rd*8").gain(.6)');
    expect(straightenBandCode('drums: s("rd*6").swingBy(1/3, 3)')).toBe('drums: s("rd*6")');
    expect(straightenBandCode('chords: n("0").swing(4).s("rhodes")')).toBe('chords: n("0").s("rhodes")');
  });

  test('bandCodeFor with feel: "straight" strips .swingBy(1/3, 4) while default keeps swing', async () => {
    const axis = bands.find((b) => b.id === "band.axis-4bar");
    if (!axis) throw new Error("band.axis-4bar is missing");
    const staged = bandCodeAt(axis, "flavour.jazz-soul", () => true);
    expect(staged).toContain(".swingBy(1/3, 4)");
    const swungSetup: BandSetup = {
      band: axis.id,
      flavour: "flavour.jazz-soul" as never,
      code: staged.replaceAll("{{key}}", "C4:major"),
      followsLearnerKey: false,
      tracks: ["drums", "bass", "chords"],
    };
    const defaultCode = bandCodeFor(swungSetup, ctx("C", ""));
    expect(defaultCode).toContain(".swingBy(1/3, 4)");

    const straightCode = bandCodeFor({ ...swungSetup, feel: "straight" }, ctx("C", ""));
    expect(straightCode).not.toContain(".swingBy(");
    expect(straightCode).not.toContain(".swing(");

    const r = await evalHeadless(`setcpm(96/4)\n${straightCode}`, 2);
    const drumPositions = new Set(
      r.events.filter((e) => e.track === "drums").map((e) => Math.round(((e.onset * 4) % 1) * 1000) / 1000),
    );
    expect(drumPositions.has(0.5)).toBe(true);
    expect(drumPositions.has(0.667)).toBe(false);
  });
});

describe("chord-track register folding avoids LIL mud across all 23 bands", () => {
  const FOLDED_KEYS = ["F#", "G", "Ab", "A", "Bb", "B"] as const;
  test("no band produces chord-internal LIL mud in F#–B, and band.sections is LIL-clean in all 12 keys", async () => {
    const bad: string[] = [];
    for (const b of bands) {
      const checkKeys = b.id === "band.sections" ? TONICS : FOLDED_KEYS;
      const checkFlavours =
        b.id === "band.sections" ? Object.keys(b.code) : ["flavour.pop", "flavour.jazz-soul"];
      for (const f of checkFlavours) {
        const raw = bandCodeAt(b, f, () => true);
        for (const tonic of checkKeys) {
          const folded = bandCodeFor(setupOf(raw, tonic), ctx(tonic, ""));
          const r = await evalHeadless(`setcpm(96/4)\n${folded}`, Math.min(b.bars, 8));
          const byOnset = new Map<number, number[]>();
          for (const e of r.events) {
            if (e.track !== "chords" || e.midi === null) continue;
            const k = Math.round(e.onset * 1000);
            byOnset.set(k, [...(byOnset.get(k) ?? []), Math.round(e.midi)]);
          }
          for (const midis of byOnset.values()) {
            const uniq = [...new Set(midis)].sort((x, y) => x - y);
            for (let i = 0; i < uniq.length; i++) {
              for (let j = i + 1; j < uniq.length; j++) {
                if (belowLowIntervalLimit(uniq[i] as number, uniq[j] as number)) {
                  bad.push(`${b.id} ${f} ${tonic}: ${uniq[i]}-${uniq[j]}`);
                }
              }
            }
          }
        }
      }
    }
    expect(bad).toEqual([]);
  }, 60_000);
});
