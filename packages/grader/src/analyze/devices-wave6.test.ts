// The six devices of the Core Finale (contracts §6.6 CF-A), as the finale spec defines them ("The six devices:
// what counts"): each is found with the bar it first sounds in, and one musical event is one device. Real Strudel
// 1.2.6 output.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import type { KeySpec } from "@oak/content-kit";
import { CORE_DEVICES, DEVICE_NAMES } from "@oak/content-kit";
import { strudel } from "./__support__/fixtures.ts";
import { harmonyView } from "./harmony-view.ts";
import { keyChangesByBar, keysByBar, twoFivePlan } from "./key-plan.ts";
import { analyzePiece, detectDevices, MODULATION_MIN_BARS, SYNCOPATED_BASS_MIN } from "./piece.ts";
import { sectionsFromAst } from "./sections.ts";
import { chromaticHarmonyView, keyPlanView } from "./wave6-views.ts";

setDefaultTimeout(30_000);
const C: KeySpec = { tonic: "C", mode: "major" };
async function devices(code: string, key: KeySpec = C, bars?: number) {
  const s = sectionsFromAst(code);
  const total = bars ?? (s && "totalBars" in s ? s.totalBars : 8);
  const n = await strudel(code, total);
  return detectDevices(n, { meter: "4/4", key, bars: total, code });
}
const names = (d: { device: string }[]): string[] => [...new Set(d.map((x) => x.device))];
const chords = (bars: string): string => `chords: chord("<${bars}>").voicing()`;

test("every device the detector names is one of content-kit's", async () => {
  expect(CORE_DEVICES).toEqual([
    "secondary dominant",
    "borrowed chord",
    "modulation",
    "suspension",
    "syncopated bass",
    "modal colour",
  ]);
  const all = await devices(chords("C E7 Am Fm C Bb F C"));
  for (const d of all) expect(DEVICE_NAMES as readonly string[]).toContain(d.device);
});

describe("secondary dominant: it goes where it points", () => {
  test("E7 → Am counts, with its bar; D7 → F does not", async () => {
    const d = await devices(chords("C E7 Am F"), C, 4);
    expect(d).toEqual([{ device: "secondary dominant", bar: 2, text: "V7/vi→vi bar 2" }]);
    expect(await devices(chords("C D7 F C"), C, 4)).toEqual([]);
  });
  test("the dominant that leads into a new key is that key's own V", async () => {
    const code = `const chordsVerse = chord("<C Am F G C Am D7 D7>").voicing()
const chordsBridge = chord("<G Em C D>").voicing()
const melVerse = n("<[0 2 4 2] [4 2 1 ~]>")
const melBridge = n("<[0 2 4 2] [4 2 1 ~]>")
chords: arrange([8, chordsVerse], [8, chordsBridge], [8, chordsVerse]).s("piano")
mel: arrange([8, melVerse], [8, melBridge], [8, melVerse]).scale("<C4:major!8 G4:major!8 C4:major!8>").s("piano")`;
    const d = await devices(code);
    // D7 in bars 7–8 is V7 of G, the key of the bridge: a modulation, and no secondary dominant.
    expect(d).toEqual([{ device: "modulation", bar: 9, bars: 8, text: "modulation to G major bar 9" }]);
  });
});

describe("borrowed chord and modal colour: ♭VII counts once", () => {
  test("I–♭VII–IV alone is the Mixolydian colour", async () => {
    const result = await devices(chords("C Bb F C"));
    expect(names(result)).toEqual(["modal colour"]);
    expect(result[0]?.colour).toBe("flat-seven");
  });
  test("♭VII beside ♭VI is a borrowed chord; so is iv", async () => {
    const d = await devices(chords("C F Ab Bb C C C C"));
    expect(d.map((x) => x.text)).toEqual(["bVI borrowed bar 3", "bVII borrowed bar 4"]);
    expect(names(await devices(chords("C Fm C G")))).toEqual(["borrowed chord"]);
  });
  test("in a minor key: the Dorian IV and the Picardy I, and no false key change", async () => {
    const code = `${chords("Am D Am E Am D E A")}\nmel: n("<[0 2 4 2] [4 2 1 ~]>").scale("A4:minor").s("piano")`;
    const d = await devices(code, { tonic: "A", mode: "minor" });
    expect(d.map((x) => x.text)).toEqual(["IV borrowed bar 2", "IV borrowed bar 6", "I borrowed bar 8"]);
  });
  test("a section on a modal scale with its colour note on strong beats is modal colour, and only that", async () => {
    const code = `const chordsVerse = chord("<C Am F G>").voicing()
const chordsBridge = chord("<Dm G Dm G>").voicing()
const melVerse = n("<[0 2 4 2] [4 2 1 ~]>").scale("C4:major")
const melBridge = n("<[5 4 2 4] [5 ~ 4 2]>").scale("D4:dorian")
chords: arrange([8, chordsVerse], [8, chordsBridge], [8, chordsVerse]).s("piano")
mel: arrange([8, melVerse], [8, melBridge], [8, melVerse]).s("piano")`;
    expect(await devices(code)).toEqual([
      { device: "modal colour", colour: "dorian", bar: 9, bars: 8, text: "Dorian colour bar 9" },
    ]);
  });
});

describe("modulation: eight bars or more in the new key, from the code's key plan", () => {
  test("two cadences establish a letter-name bridge even when four-bar pitch estimates disagree", async () => {
    const tune = (bridge: string) => `const chordsVerse=chord("<C^7 Am7 Dm7 G7>").voicing()
const chordsBridge=chord("<${bridge}>").voicing()
chords: arrange([8,chordsVerse],[8,chordsBridge],[8,chordsVerse]).s("piano")
const melVerse=note("<e4 g4 a4 b4>")
const melBridge=note("<[eb4 ~ g4 ~] [f4 ~ c4 ~] [d4 ~ f4 ~] [g4 ~ eb4 ~] [c4 ~ eb4 ~] [f4 ~ ab4 ~] [f4 d4 bb3 ~] [eb4 ~ g4 bb4]>")
melody: arrange([8,melVerse],[8,melBridge],[8,melVerse]).s("triangle")`;
    const code = tune("Eb^7 Fm7 Bb7 Eb^7 Ab^7 Fm7 Bb7 Eb^7");
    const n = await strudel(code, 24);
    const ctx = { meter: "4/4" as const, key: C, bars: 24, code };
    expect(
      detectDevices(n, ctx).filter((e) => e.device === "modulation" || e.device === "borrowed chord"),
    ).toEqual([{ device: "modulation", bar: 9, bars: 8, text: "modulation to Eb major bar 9" }]);
    expect(keyPlanView(n, ctx).spans.map((s) => [s.fromBar, s.toBar, s.key.tonic])).toEqual([
      [1, 8, "C"],
      [9, 16, "Eb"],
      [17, 24, "C"],
    ]);
    expect(
      keysByBar(n, 24, { code, key: C, keyPlan: [{ bar: 1, key: C }] }).every((k) => k.tonic === "C"),
    ).toBe(true);
    const short = tune("C F Dm G7 C Fm7 Bb7 Eb^7");
    const single = await strudel(short, 24);
    expect(keysByBar(single, 24, { code: short, key: C }).every((k) => k.tonic === "C")).toBe(true);
  });

  const lift = (bars: number) => `const chordsVerse = chord("<C Am F G>").voicing()
const chordsChorus2 = chord("<D Bm G A>").voicing()
const melVerse = n("<[0 2 4 2] [4 2 1 ~]>")
const melChorus2 = n("<[0 2 4 2] [4 2 1 ~]>")
chords: arrange([8, chordsVerse], [${bars}, chordsChorus2]).s("piano")
mel: arrange([8, melVerse], [${bars}, melChorus2]).scale("<C4:major!8 D4:major!${bars}>").s("piano")`;
  test("a lifted last chorus of eight bars counts; four bars do not", async () => {
    expect(MODULATION_MIN_BARS).toBe(8);
    expect(await devices(lift(8))).toEqual([
      { device: "modulation", bar: 9, bars: 8, text: "modulation to D major bar 9" },
    ]);
    expect(names(await devices(lift(4)))).toEqual([]);
  });
});

describe("suspension and syncopated bass", () => {
  test("a 4–3 suspension in the tune is found at its bar", async () => {
    const code = `${chords("C F C G")}\nmel: n("<[4 ~ 4 2] [0 ~ ~ ~] [3 4 5 7] [7@2 6@2]>").scale("C4:major").s("piano")`;
    expect((await devices(code, C, 4)).map((x) => x.text)).toEqual(["suspension bar 4"]);
  });
  test("a bass between the beats needs four such notes; one pushed bar is not a device", async () => {
    expect(SYNCOPATED_BASS_MIN).toBe(4);
    const pushed = `${chords("C F G C")}\nbass: n("<0 3 4 0>").struct("x ~ ~ x ~ x ~ ~").scale("C2:major").s("sawtooth")`;
    expect(names(await devices(pushed, C, 4))).toEqual(["syncopated bass"]);
    const once = `${chords("C F G C")}\nbass: note("<[c2 ~ ~ c2 ~ c2 ~ ~] [f2 ~ f2 ~] [g2 ~ g2 ~] [c2 ~ c2 ~]>").s("sawtooth")`;
    expect(names(await devices(once, C, 4))).toEqual([]);
  });
});

test("the summary carries the devices as text and as data, in bar order", async () => {
  const code = chords("C E7 Am Fm");
  const n = await strudel(code, 4);
  const a = analyzePiece(n, { meter: "4/4", key: C, code, bars: 4 });
  expect(a.devices).toEqual(["V7/vi→vi bar 2", "iv borrowed bar 4"]);
  expect(a.deviceList).toEqual([
    { device: "secondary dominant", bar: 2, text: "V7/vi→vi bar 2" },
    { device: "borrowed chord", bar: 4, text: "iv borrowed bar 4" },
  ]);
});

describe("the views name chords as the rules do", () => {
  const LIFT = `setcpm(100/4)
const chordsVerse = chord("<C Am F G>").voicing()
const chordsChorus2 = chord("<D Bm G A>").voicing()
const melVerse = n("<[0 2 4 2] [4 2 1 ~]>")
const melChorus2 = n("<[0 2 4 2] [4 2 1 ~]>")
chords: arrange([4, chordsVerse], [4, chordsChorus2]).s("piano")
mel: arrange([4, melVerse], [4, melChorus2]).scale("<C4:major!4 D4:major!4>").s("piano")`;
  test("a lifted section keeps its numerals: I vi IV V before and after, and no applied chord", async () => {
    const n = await strudel(LIFT, 8);
    const v = chromaticHarmonyView(n, { meter: "4/4", key: C, code: LIFT, bars: 8 });
    expect(v.chords.map((c) => c.rn)).toEqual(["I", "vi", "IV", "V", "I", "vi", "IV", "V"]);
    expect(v.chords.map((c) => c.key.tonic)).toEqual(["C", "C", "C", "C", "D", "D", "D", "D"]);
    expect([v.applied, v.borrowed]).toEqual([0, 0]);
    expect(
      keysByBar(n, 8, { key: C, code: LIFT })
        .map((k) => k.tonic)
        .join(""),
    ).toBe("CCCCDDDD");
    expect(keyChangesByBar(keysByBar(n, 8, { key: C, code: LIFT }))).toMatchObject([{ bar: 4, bars: 4 }]);
  });
  test("a tune on another scale name over the brief's key does not rename the chords", async () => {
    // A minor pentatonic over a piece in C major: the same notes; the chords stay I vi IV V of C.
    const code = `chords: chord("<C Am F G>").voicing()\nmel: n("<[0 1 2 3] [4 3 2 1]>").scale("A3:minor:pentatonic").s("piano")`;
    const n = await strudel(code, 4);
    const v = chromaticHarmonyView(n, { meter: "4/4", key: C, code, bars: 4 });
    expect(v.chords.map((c) => c.rn)).toEqual(["I", "vi", "IV", "V"]);
    // And a line with .transpose() after .scale() is not trusted to say the key (contracts §6.8 item 3).
    const moved = `chords: chord("<C Am F G>").voicing()\nmel: n("0 2 4 2").scale("C4:major").transpose("<0 0 2 2>").s("piano")`;
    const m = await strudel(moved, 4);
    expect(keysByBar(m, 4, { key: C, code: moved }).every((k) => k.tonic === "C")).toBe(true);
  });
  test("an authored key plan wins (ExBase.keyPlan), bar 1 being cycle 0", async () => {
    const code = 'chords: chord("<C G D A>").voicing()';
    const n = await strudel(code, 4);
    const plan = [
      { bar: 1, key: C },
      { bar: 3, key: { tonic: "D", mode: "major" } as KeySpec },
    ];
    expect(keysByBar(n, 4, { key: C, keyPlan: plan }).map((k) => k.tonic)).toEqual(["C", "C", "D", "D"]);
    expect(keysByBar(n, 4, { key: C, keyPlan: plan, pickup: true }).map((k) => k.tonic)).toEqual([
      "C",
      "C",
      "C",
      "D",
    ]);
  });
});

describe("multi-key modulating ii–V harmony (JC1)", () => {
  const jc = (changes: string) =>
    [
      "setcpm(72/4)",
      `const changes = "${changes}"`,
      'chords: chord(changes).dict("guidetones").voicing().s("rhodes").gain(.6)',
      'bass: chord(changes).rootNotes(2).s("upright")',
    ].join("\n");

  test("JC1 cycle gets per-bar modulating keys (C, F, Bb, Eb) and local ii7–V7–Imaj7 numerals", async () => {
    const code = jc("<Dm7 G7 C^7 C^7 Gm7 C7 F^7 F^7 Cm7 F7 Bb^7 Bb^7 Fm7 Bb7 Eb^7 Eb^7>");
    const n = await strudel(code, 16);
    const plan = keysByBar(n, 16, { code });
    expect(plan.map((k) => `${k.tonic} ${k.mode}`)).toEqual([
      "C major",
      "C major",
      "C major",
      "C major",
      "F major",
      "F major",
      "F major",
      "F major",
      "Bb major",
      "Bb major",
      "Bb major",
      "Bb major",
      "Eb major",
      "Eb major",
      "Eb major",
      "Eb major",
    ]);
    const summary = analyzePiece(n, { meter: "4/4", code, bars: 16 });
    expect(summary.slots.map((s) => s.rn)).toEqual([
      "ii7",
      "V7",
      "Imaj7",
      "ii7",
      "V7",
      "Imaj7",
      "ii7",
      "V7",
      "Imaj7",
      "ii7",
      "V7",
      "Imaj7",
    ]);
    expect(summary.cadences).toEqual([
      { bar: 4, type: "PAC" },
      { bar: 8, type: "PAC" },
      { bar: 12, type: "PAC" },
      { bar: 16, type: "PAC" },
    ]);
    expect(summary.keyContexts?.find((c) => c.track === "chords")?.spans).toEqual([
      { fromBar: 1, toBar: 4, key: { tonic: "C", mode: "major" }, source: "estimate" },
      { fromBar: 5, toBar: 8, key: { tonic: "F", mode: "major" }, source: "estimate" },
      { fromBar: 9, toBar: 12, key: { tonic: "Bb", mode: "major" }, source: "estimate" },
      { fromBar: 13, toBar: 16, key: { tonic: "Eb", mode: "major" }, source: "estimate" },
    ]);
  });

  test("JC1 steps gets D major, C major, Bb major, and D minor", async () => {
    const code = jc("<Em7 A7 D^7 D^7 Dm7 G7 C^7 C^7 Cm7 F7 Bb^7 Bb^7 Em7b5 A7b9 Dm7 Dm7>");
    const n = await strudel(code, 16);
    const plan = keysByBar(n, 16, { code });
    expect(plan.map((k) => `${k.tonic} ${k.mode}`)).toEqual([
      "D major",
      "D major",
      "D major",
      "D major",
      "C major",
      "C major",
      "C major",
      "C major",
      "Bb major",
      "Bb major",
      "Bb major",
      "Bb major",
      "D minor",
      "D minor",
      "D minor",
      "D minor",
    ]);
    const summary = analyzePiece(n, { meter: "4/4", code, bars: 16 });
    expect(summary.slots.slice(-3).map((s) => s.rn)).toEqual(["iiø7", "V7b9", "i7"]);
    expect(summary.cadences).toEqual([
      { bar: 4, type: "PAC" },
      { bar: 8, type: "PAC" },
      { bar: 12, type: "PAC" },
      { bar: 16, type: "PAC" },
    ]);
  });

  test("JC1 chain gets eight 2-bar target keys (D, C, Bb, Ab, G, F, Eb, Db)", async () => {
    const code = jc("<Em7 A7 Dm7 G7 Cm7 F7 Bbm7 Eb7 Am7 D7 Gm7 C7 Fm7 Bb7 Ebm7 Ab7>");
    const n = await strudel(code, 16);
    const plan = keysByBar(n, 16, { code });
    expect(plan.map((k) => k.tonic)).toEqual([
      "D",
      "D",
      "C",
      "C",
      "Bb",
      "Bb",
      "Ab",
      "Ab",
      "G",
      "G",
      "F",
      "F",
      "Eb",
      "Eb",
      "Db",
      "Db",
    ]);
    const summary = analyzePiece(n, { meter: "4/4", code, bars: 16 });
    expect(summary.slots.map((s) => s.rn)).toEqual(Array.from({ length: 8 }, () => ["ii7", "V7"]).flat());
  });

  test("JC1_TEMPLATE gets C major (bars 1–4) and Eb major (bars 5–8)", async () => {
    const code = jc("<Dm7 G7 C^7 C^7 Fm7 Bb7 Eb^7 Eb^7>");
    const n = await strudel(code, 8);
    const plan = keysByBar(n, 8, { code });
    expect(plan.map((k) => `${k.tonic} ${k.mode}`)).toEqual([
      "C major",
      "C major",
      "C major",
      "C major",
      "Eb major",
      "Eb major",
      "Eb major",
      "Eb major",
    ]);
    const summary = analyzePiece(n, { meter: "4/4", code, bars: 8 });
    expect(summary.keyContexts?.find((c) => c.track === "chords")?.spans).toEqual([
      { fromBar: 1, toBar: 4, key: { tonic: "C", mode: "major" }, source: "estimate" },
      { fromBar: 5, toBar: 8, key: { tonic: "Eb", mode: "major" }, source: "estimate" },
    ]);
  });

  test("gating: declared key and single-key ii–V progressions never trigger twoFivePlan; pre-ii–V bars inherit if diatonic", async () => {
    const twoKey = jc("<Dm7 G7 C^7 C^7 Fm7 Bb7 Eb^7 Eb^7>");
    const nTwo = await strudel(twoKey, 8);
    // Declared key wins over twoFivePlan.
    expect(keysByBar(nTwo, 8, { key: C, code: twoKey }).every((k) => k.tonic === "C")).toBe(true);
    // Single target key returns null from twoFivePlan.
    const oneKey = jc("<Dm7 G7 C^7 C^7 Dm7 G7 C^7 C^7>");
    expect(twoFivePlan(await strudel(oneKey, 8), 8)).toBeNull();
    // Bars before the first ii–V inherit the first target key when diatonic, else fall back to base.
    const preDiatonic = jc("<C^7 Dm7 G7 C^7 Fm7 Bb7 Eb^7 Eb^7>");
    expect(keysByBar(await strudel(preDiatonic, 8), 8, { code: preDiatonic }).map((k) => k.tonic)).toEqual([
      "C",
      "C",
      "C",
      "C",
      "Eb",
      "Eb",
      "Eb",
      "Eb",
    ]);
    const preForeign = jc("<Ab^7 Dm7 G7 C^7 Fm7 Bb7 Eb^7 Eb^7>");
    const nPreForeign = await strudel(preForeign, 8);
    const planForeign = twoFivePlan(nPreForeign, 8, { tonic: "F", mode: "major" });
    expect(planForeign?.map((k) => k.tonic)).toEqual(["F", "C", "C", "C", "Eb", "Eb", "Eb", "Eb"]);
  });
});

describe("diminished passing: ascending and descending chromatic steps", () => {
  const Bb: KeySpec = { tonic: "Bb", mode: "major" };

  test("ascending passing diminished (B♭maj7 → B°7 → Cm7) counts", async () => {
    const d = await devices(chords("[Bb^7 Bo7] Cm7 F7 Bb^7"), Bb, 4);
    expect(d.filter((x) => x.device === "diminished passing")).toMatchObject([
      { device: "diminished passing", bar: 1 },
    ]);
  });

  test("descending passing diminished (Cm7 → B°7 → B♭maj7) counts", async () => {
    const d = await devices(chords("Bb^7 [Cm7 Bo7] Bb^7 F7"), Bb, 4);
    expect(d.filter((x) => x.device === "diminished passing")).toMatchObject([
      { device: "diminished passing", bar: 2 },
    ]);
  });

  test("non-passing diminished (common-tone or leap) does not count", async () => {
    const commonTone = await devices(chords("C^7 Co7 C^7 G7"), C, 4);
    expect(commonTone.filter((x) => x.device === "diminished passing")).toEqual([]);
    const leap = await devices(chords("C^7 C#o7 F^7 G7"), C, 4);
    expect(leap.filter((x) => x.device === "diminished passing")).toEqual([]);
  });

  test("parallel modal changes preserve both spans instead of collapsing Dorian back to minor (U14.L03 / CF-A)", async () => {
    const code = `setcpm(100/4)
const changes = "<Dm7 Gm7 Dm7 G7>"
chords: chord(changes).anchor("b4").mode("below").voicing().s("rhodes")
bass: chord(changes).rootNotes(2).s("fingerbass")
mel: n("<[4 ~ 5 4 ~ 2 0 ~] [5 ~ 4 2 ~ 1 2 ~]>").scale("<D4:minor!2 D4:dorian!2>").s("piano")`;
    const n = await strudel(code, 4);
    const barKeys = keysByBar(n, 4, { key: { tonic: "D", mode: "minor" }, code });
    expect(barKeys.map((k) => `${k.tonic} ${k.mode}`)).toEqual([
      "D minor",
      "D minor",
      "D dorian",
      "D dorian",
    ]);
  });

  test("harmonySlots preserves hand-voiced keys: chords alongside chord() / pad: tracks (U12.L06 S3 / A1.L06 S5)", async () => {
    const code = `setcpm(112/4)
keys: note("<[c3,e3,g3,b3] ~>").s("rhodes").gain(.6)
chords: chord("<~ C^7>").dict("lefthand").voicing().s("rhodes").gain(.6)
bass: note("<~ c3>").s("upright")`;
    const n = await strudel(code, 2);
    const view = harmonyView(n, { meter: "4/4", key: C, bars: 2 });
    expect(view.slots.length).toBeGreaterThanOrEqual(2);
    expect(view.slots[0]?.symbol).toBe("Cmaj7");
    expect(view.slots[1]?.symbol).toBe("Cmaj7");
  });
});
