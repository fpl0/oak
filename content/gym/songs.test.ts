// Ladder L5 and L6 items (content/gym/songs.ts) through the grader's song-ladder entry point (`gradeSongLadder`,
// contracts §2.9, §6.6 X2): every check of every item cut from a complete repertoire song is graded exactly right
// when answered with the song's answer key (pass, score 1, a graded pass), at the realism levels that change the
// item (R0, R2 which may move an L5 song, R4), and below 1 with a diagnostic that names it when one note of the
// check's own bars is changed. Also: which songs can be cut (complete entries only), the order the checks open,
// status (availableFrom, "Being checked"), determinism and transposition.
import { afterAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { defineSong, type SongDef, type UnlockableId } from "@oak/content-kit";
import * as grader from "@oak/grader";
import { PENDING_VERIFIER } from "../repertoire/fragment.ts";
import { songById } from "../repertoire/index.ts";
import { toolbox } from "../toolbox.ts";
import {
  buildSongLadderItem,
  checkKey,
  loadRepertoireSongs,
  nextSongCheck,
  type SongLadderCheck,
  type SongLadderPlan,
  type SongRealism,
  songLadderDone,
  songLadderGaps,
  songLadderPool,
  songLadderStatus,
  transposeSong,
} from "./songs.ts";
import { templates } from "./templates.ts";
import { cycles, itemAt, itemStartingAt } from "./test-cycles.ts";

setDefaultTimeout(240_000);
await grader.initRealm({ toolbox: [...toolbox], lockdown: false });
const ctx = {
  params: {},
  attemptNo: 1,
  firstAttempt: true,
  rung: 0 as const,
  tutorHints: 0,
  extraReplays: 0,
  lint: {
    profile: "graded" as const,
    unlocked: new Set(toolbox.map((t) => t.id)) as Set<UnlockableId>,
    allowPreview: false,
    meter: "4/4" as const,
    key: null,
  },
};
const grade = (plan: SongLadderPlan, check: SongLadderCheck, code: string) =>
  grader.gradeSongLadder({ item: check, song: plan.song, code, ctx });

/** The check's lead-sheet bars. */
function barsOf(plan: SongLadderPlan, check: SongLadderCheck): [number, number] {
  const [a, b] = Array.isArray(check.phrase) ? check.phrase : [check.phrase, check.phrase];
  return [(plan.phrases[a - 1] as [number, number])[0], (plan.phrases[b - 1] as [number, number])[1]];
}
/**
 * The answer key with one note of the check's own layer changed, in the first bar of its window that has a note:
 * a degree one step up (`n` layers), or one chord swapped for another chord of the song (`note` chord layers).
 */
function oneNoteWrong(plan: SongLadderPlan, check: SongLadderCheck): string {
  const code = plan.song.answerKey.code;
  const label =
    check.level === 5 || check.stage === "melody" ? "mel" : check.stage === "changes" ? "chords" : "bass";
  const items = cycles(code, label);
  const [from, to] = barsOf(plan, check);
  const offset = plan.song.pickup ? 0 : -1;
  const chordLayer = items.some((x) => /^\[?[a-g]/.test(x.text));
  if (chordLayer) {
    // Chords are compared slot by slot (a chord held over several bars is one slot): change a bar that is a slot
    // of its own (a chord change on each side) to another chord of the song.
    for (let bar = from; bar <= to; bar++) {
      const item = itemStartingAt(items, bar + offset);
      // A tied group is not a bar of its own to swap.
      if (item === undefined || item.span > 1) continue;
      const before = itemAt(items, item.start - 1);
      const after = itemAt(items, item.start + 1);
      if (before?.text === item.text || after?.text === item.text) continue;
      const other = items.find((x) => x.text !== item.text) as { text: string };
      return `${code.slice(0, item.at)}${other.text}${code.slice(item.at + item.text.length)}`;
    }
  }
  for (let bar = from; bar <= to; bar++) {
    // A tied group starts on its first bar; a bar inside one is not a place of its own to change.
    const item = itemStartingAt(items, bar + offset);
    if (!item) continue;
    const num = /-?\d+/.exec(item.text);
    if (num) {
      const at = item.at + num.index;
      return `${code.slice(0, at)}${Number(num[0]) + 1}${code.slice(at + num[0].length)}`;
    }
  }
  throw new Error(`no note to change in bars ${from}–${to}`);
}

/** The measured table (printed at the end): one row per song, level and realism, over all its checks. */
const measured = new Map<string, { checks: number; okMin: number; wrongMax: number }>();
async function checkItem(plan: SongLadderPlan): Promise<void> {
  for (const c of plan.checks) {
    const ok = await grade(plan, c, plan.song.answerKey.code);
    const where = [plan.songId, plan.realism, checkKey(c)];
    const key = `| L${c.level} | ${plan.songId} | R${plan.realism}`;
    const m = measured.get(key) ?? { checks: 0, okMin: 1, wrongMax: 0 };
    expect([...where, ok.status, ok.score, grader.songLadderPassed(c, ok)]).toEqual([
      ...where,
      "pass",
      1,
      true,
    ]);
    const wrong = await grade(plan, c, oneNoteWrong(plan, c));
    measured.set(key, {
      checks: m.checks + 1,
      okMin: Math.min(m.okMin, ok.score),
      wrongMax: Math.max(m.wrongMax, wrong.score),
    });
    expect([...where, wrong.score < 1]).toEqual([...where, true]);
    expect([...where, wrong.diagnostics.some((d) => !d.id.startsWith("pass."))]).toEqual([...where, true]);
  }
}

const songs = await loadRepertoireSongs();
const REALISM: SongRealism[] = [0, 2, 4];

describe("which songs can be cut into items", () => {
  test("L5: the folk songs with answer keys (Aura Lee, Red River Valley, Shenandoah, Simple Gifts, Oh! Susanna)", () => {
    const ids: string[] = songLadderPool(songs, 5).map((s) => s.id);
    for (const id of [
      "song.aura-lee",
      "song.red-river-valley",
      "song.shenandoah",
      "song.simple-gifts",
      "song.oh-susanna",
    ])
      expect(ids).toContain(id);
    // Never Amazing Grace (U07.L09 reading only), never a reading fragment.
    expect(ids).not.toContain("song.amazing-grace");
    expect(ids).not.toContain("song.ode-to-joy");
    for (const id of ids) expect(songById.get(id)?.ladder).toBe(5);
  });
  test("L6: only songs whose strain has bass, changes and a melody cut into 4-bar lines (none are incomplete-but-served)", () => {
    for (const s of songLadderPool(songs, 6)) {
      expect(songLadderGaps(s, 6)).toEqual([]);
      expect(buildSongLadderItem(s, 6)).not.toBeNull();
    }
    for (const s of songs.filter((x) => songById.get(x.id)?.ladder === 6 && songLadderGaps(x, 6).length > 0))
      expect(buildSongLadderItem(s, 6)).toBeNull();
    // A folk song is not an L6 item, nor a blues an L5 one.
    const aura = songs.find((s) => s.id === "song.aura-lee") as SongDef;
    expect(buildSongLadderItem(aura, 6)).toBeNull();
    expect(songLadderGaps(BLUES_FIXTURE, 5)).not.toEqual([]);
  });
});

describe("L5: every phrase of every folk song is graded right with its key and wrong with one note changed", () => {
  for (const id of [
    "song.aura-lee",
    "song.red-river-valley",
    "song.shenandoah",
    "song.simple-gifts",
    "song.oh-susanna",
  ])
    test(id, async () => {
      const song = songs.find((s) => s.id === id) as SongDef;
      for (const realism of REALISM) {
        const plan = buildSongLadderItem(song, 5, { realism, seed: 3 }) as SongLadderPlan;
        expect(plan.stages).toBeNull();
        expect(plan.checks.map((c) => c.phrase)).toEqual(plan.phrases.map((_, i) => i + 1));
        expect(plan.given.key.mode).toBe("major");
        await checkItem(plan);
      }
    });
});

/**
 * A 12-bar blues strain in C, written the way the L6 answer keys are (bass, block dominant sevenths, a tune in
 * degrees, swing 8ths declared): a test fixture only, under the id of an L6 repertoire entry with no answer key yet.
 */
const BLUES_FIXTURE: SongDef = defineSong({
  id: "song.frankie-and-johnny" as SongDef["id"],
  title: "Frankie and Johnny (test fixture)",
  year: "trad",
  status: "trad",
  provenance: { source: "test fixture, never shipped", year: 1930 },
  verifiedBy: PENDING_VERIFIER,
  key: { tonic: "C", mode: "major" },
  meter: "4/4",
  bpm: 96,
  swing: { subdivision: 8, amount: 1 / 3 },
  form: "12-bar verse",
  answerKey: {
    bars: 12,
    code: [
      "setcpm(96/4)",
      "",
      'mel: n("<[4 4 2 0] [2@3 ~] [4 4 5 4] [2@3 ~] [3 3 5 3] [2@3 ~] [4 4 2 0] [2@3 ~] [4 4 3 1] [3 2 1 ~] [2 1 0 -1] [0@3 ~]>").scale("C4:major").s("piano")',
      'bass: n("<0 0 0 0 3 3 0 0 4 3 0 4>").scale("C2:major").s("ebass")',
      'chords: note("<[c3,e3,g3,bb3] [c3,e3,g3,bb3] [c3,e3,g3,bb3] [c3,e3,g3,bb3] [f3,a3,c4,eb4] [f3,a3,c4,eb4] [c3,e3,g3,bb3] [c3,e3,g3,bb3] [g3,b3,d4,f4] [f3,a3,c4,eb4] [c3,e3,g3,bb3] [g3,b3,d4,f4]>").s("piano").gain(.6)',
    ].join("\n"),
    layers: {
      melody:
        'n("<[4 4 2 0] [2@3 ~] [4 4 5 4] [2@3 ~] [3 3 5 3] [2@3 ~] [4 4 2 0] [2@3 ~] [4 4 3 1] [3 2 1 ~] [2 1 0 -1] [0@3 ~]>").scale("C4:major").s("piano")',
      bass: 'n("<0 0 0 0 3 3 0 0 4 3 0 4>").scale("C2:major").s("ebass")',
      chords:
        'note("<[c3,e3,g3,bb3] [c3,e3,g3,bb3] [c3,e3,g3,bb3] [c3,e3,g3,bb3] [f3,a3,c4,eb4] [f3,a3,c4,eb4] [c3,e3,g3,bb3] [c3,e3,g3,bb3] [g3,b3,d4,f4] [f3,a3,c4,eb4] [c3,e3,g3,bb3] [g3,b3,d4,f4]>").s("piano").gain(.6)',
    },
    chords: ["C7", "C7", "C7", "C7", "F7", "F7", "C7", "C7", "G7", "F7", "C7", "G7"].map((symbol, i) => ({
      bar: i + 1,
      beat: 1,
      symbol,
    })),
    phrases: [
      [1, 4],
      [5, 8],
      [9, 12],
    ],
  },
});

describe("L6: a 12-bar strain in stages, bass then changes then the melody line by line", () => {
  test("the fixture's item: the strain, its lines, the checks in the order they open, the givens", () => {
    const plan = buildSongLadderItem(BLUES_FIXTURE, 6, { realism: 1, seed: 2 }) as SongLadderPlan;
    expect(plan.stages).toEqual(["bass", "changes", "melody"]);
    expect(plan.phrases).toEqual([
      [1, 4],
      [5, 8],
      [9, 12],
    ]);
    expect(plan.checks.map(checkKey)).toEqual([
      "lad.6.frankie-and-johnny.bass",
      "lad.6.frankie-and-johnny.changes",
      "lad.6.frankie-and-johnny.1.melody",
      "lad.6.frankie-and-johnny.2.melody",
      "lad.6.frankie-and-johnny.3.melody",
    ]);
    expect(plan.given).toMatchObject({
      bars: 12,
      form: "one 12-bar strain",
      feel: "Swing 8ths",
      transposed: 0,
      harmonicRhythm: { chordsPerBar: 1, twoChordBars: [] },
    });
    // The shuffle is the song's own feel from R0, never a realism step.
    expect(plan.performance.songSwing).toEqual({ subdivision: 8, amount: 1 / 3 });
    expect(plan.performance.target).toEqual({ bass: "bass", changes: "chords", melody: "mel" });
    // The stages open in order; the song is a graded pass once every check passed.
    const passed = new Set<string>();
    for (const c of plan.checks) {
      expect(nextSongCheck(plan, passed)).toEqual(c);
      passed.add(checkKey(c));
    }
    expect(nextSongCheck(plan, passed)).toBeNull();
    expect(songLadderDone(plan, passed)).toBe(true);
  });
  for (const realism of [0, 4] as SongRealism[])
    test(`every check graded right with the key and wrong with one note changed (R${realism})`, async () => {
      const plan = buildSongLadderItem(BLUES_FIXTURE, 6, { realism, seed: 5 }) as SongLadderPlan;
      // L6 is never moved: the shuffle and the key are the song's.
      expect(plan.given.transposed).toBe(0);
      await checkItem(plan);
      // A straight answer to a swung reference still matches (grading straightens the reference, §6.10).
      const melody = plan.checks.find((c) => c.stage === "melody") as SongLadderCheck;
      expect((await grade(plan, melody, plan.song.answerKey.code)).score).toBe(1);
    });
  test("every L6 song the repertoire completes (if any) is graded the same way", async () => {
    for (const s of songLadderPool(songs, 6))
      await checkItem(buildSongLadderItem(s, 6, { realism: 0, seed: 1 }) as SongLadderPlan);
  });
  test("L6 given.form reflects chorus excerpts, AB tunes, and verses accurately", () => {
    const byId = (id: string) => songs.find((s) => s.id === id) as SongDef;
    expect(buildSongLadderItem(byId("song.sweet-georgia-brown"), 6)?.given.form).toBe(
      "the first 16 bars of the chorus",
    );
    expect(buildSongLadderItem(byId("song.old-joe-clark"), 6)?.given.form).toBe("a 16-bar tune (AB)");
    expect(buildSongLadderItem(byId("song.careless-love"), 6)?.given.form).toBe("a 16-bar verse");
  });
  test("own-audio templates balance chords and drums gain", () => {
    const chordsTpl = templates.find((t) => t.id === "chords");
    const fullTpl = templates.find((t) => t.id === "full");
    expect(chordsTpl?.starter).toContain('chords: note("[c3,e3,g3]").s("piano").gain(.6)');
    expect(fullTpl?.starter).toContain('drums: s("bd ~ sd ~").gain(.5)');
    expect(fullTpl?.starter).toContain('chords: note("[c3,e3,g3]").s("piano").gain(.6)');
  });
});

describe("realism, transposition, determinism and status", () => {
  test("L5 R2+ may move a song to a major key with up to three accidentals; the moved song grades like the original", async () => {
    const aura = songs.find((s) => s.id === "song.aura-lee") as SongDef;
    const moved = [0, 1, 2, 3, 4, 5].map(
      (seed) => buildSongLadderItem(aura, 5, { realism: 2, seed }) as SongLadderPlan,
    );
    const keys = new Set(moved.map((p) => p.given.key.tonic));
    expect(keys.size).toBeGreaterThan(1);
    for (const p of moved) {
      expect(["C", "G", "D", "A", "F", "Bb", "Eb"]).toContain(p.given.key.tonic);
      expect(Math.abs(p.given.transposed)).toBeLessThanOrEqual(5);
      expect(p.given.transposed).not.toBe(0);
    }
    // R0 and R1 never move it.
    expect(buildSongLadderItem(aura, 5, { realism: 1, seed: 4 })?.given.transposed).toBe(0);
    // The moved answer key is the original shifted by exact `transposed` semitones (within ±5), note for note.
    const { evalHeadless } = await import("@oak/grader/testing");
    const a = await evalHeadless(aura.answerKey.code, aura.answerKey.bars);
    const mel = (r: typeof a) =>
      r.events.filter((e) => e.track === "mel").map((e) => [e.begin, e.midi as number]);
    const melA = mel(a);
    for (const p of moved) {
      const b = await evalHeadless(p.song.answerKey.code, aura.answerKey.bars);
      const melB = mel(b);
      expect(melB.map(([t]) => t)).toEqual(melA.map(([t]) => t));
      const diffs = new Set(melB.map(([, m], i) => (m as number) - (melA[i]?.[1] as number)));
      expect(diffs.size).toBe(1);
      const [actualShift] = [...diffs] as [number];
      expect(actualShift).toBe(p.given.transposed);
      expect(p.song.answerKey.chords?.[0]?.symbol).not.toBe(aura.answerKey.chords?.[0]?.symbol);
    }
    expect(transposeSong(aura, 0)).toBe(aura);
  });
  test("transposeSong keeps chords >= C3, bass in [C2, B2], and melody above chords when transposing down", async () => {
    const aura = songs.find((s) => s.id === "song.aura-lee") as SongDef;
    // Aura Lee is in C (mel C5, chords C3); shifting down by -5/-3/-2 shifts melody by exact semis to
    // G4/A4/Bb4 while foldMajorBass and reinvertMajorChords keep bass in octave 2 and chords in octave 3.
    for (const [semis, wantChords, wantMel] of [
      [-5, "G3:major", "G4:major"],
      [-3, "A3:major", "A4:major"],
      [-2, "Bb3:major", "Bb4:major"],
    ] as const) {
      const moved = transposeSong(aura, semis);
      expect(moved.answerKey.layers.chords).toContain(`.scale("${wantChords}")`);
      expect(moved.answerKey.code).toContain(`.scale("${wantChords}")`);
      expect(moved.answerKey.layers.melody).toContain(`.scale("${wantMel}")`);
      expect(moved.answerKey.code).toContain(`.scale("${wantMel}")`);
      expect(moved.answerKey.layers.chords).not.toMatch(/\.scale\("[A-G][#b]?2:/);
    }
    // Every L5 folk song transposed across seeds keeps bass in [C2, B2], chords in [C3, D4], and melody above chords.
    const { evalHeadless } = await import("@oak/grader/testing");
    for (const id of [
      "song.aura-lee",
      "song.red-river-valley",
      "song.shenandoah",
      "song.simple-gifts",
      "song.oh-susanna",
    ]) {
      const song = songs.find((s) => s.id === id) as SongDef;
      for (const seed of [0, 1, 2, 3, 4, 5]) {
        const plan = buildSongLadderItem(song, 5, { realism: 2, seed }) as SongLadderPlan;
        const ev = await evalHeadless(plan.song.answerKey.code, 4);
        const midisOf = (track: string) =>
          ev.events.filter((e) => e.track === track && e.midi !== null).map((e) => e.midi as number);
        const bassMidis = midisOf("bass");
        const chordMidis = midisOf("chords");
        const melMidis = midisOf("mel");
        expect(bassMidis.length).toBeGreaterThan(0);
        expect(chordMidis.length).toBeGreaterThan(0);
        expect(melMidis.length).toBeGreaterThan(0);
        expect(Math.min(...bassMidis)).toBeGreaterThanOrEqual(36);
        expect(Math.max(...bassMidis)).toBeLessThanOrEqual(47);
        // Chords always stay >= C3 (48) and <= D4 (62).
        expect([id, seed, Math.min(...chordMidis) >= 48]).toEqual([id, seed, true]);
        expect(Math.max(...chordMidis)).toBeLessThanOrEqual(62);
        const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
        expect([id, seed, avg(melMidis) > avg(chordMidis)]).toEqual([id, seed, true]);
        expect([id, seed, Math.max(...melMidis) > Math.max(...chordMidis)]).toEqual([id, seed, true]);
      }
    }
  });
  test("transposeSong avoids buried melody notes in Simple Gifts (C/D) and m2 rubs in Oh! Susanna (D)", async () => {
    const { evalHeadless } = await import("@oak/grader/testing");
    const { belowLowIntervalLimit } = await import("@oak/theory");
    const frac = (s: string) => {
      const [a, b] = s.split("/").map(Number);
      return b ? (a as number) / b : (a as number);
    };
    const cases: readonly [string, number][] = [
      ["song.simple-gifts", -5], // F → C
      ["song.simple-gifts", -4], // F → Db
      ["song.simple-gifts", -3], // F → D
      ["song.oh-susanna", -5], // G → D
    ];
    for (const [id, semis] of cases) {
      const song = songs.find((s) => s.id === id) as SongDef;
      const moved = transposeSong(song, semis);
      const ev = await evalHeadless(moved.answerKey.code, moved.answerKey.bars + (moved.pickup ? 1 : 0));
      const mel = ev.events.filter((e) => e.track === "mel" && e.midi !== null);
      const ch = ev.events.filter((e) => e.track === "chords" && e.midi !== null);
      const bs = ev.events.filter((e) => e.track === "bass" && e.midi !== null);
      let buried = 0;
      let m2 = 0;
      let lil = 0;
      for (const m of mel) {
        const ms = frac(m.begin);
        const me = frac(m.end);
        const sounding = ch.filter((c) => frac(c.begin) < me - 1e-6 && frac(c.end) > ms + 1e-6);
        if (sounding.length && Math.max(...sounding.map((c) => c.midi as number)) > (m.midi as number))
          buried++;
        for (const c of sounding) if (Math.abs((m.midi as number) - (c.midi as number)) === 1) m2++;
      }
      const chByOnset = new Map<number, number[]>();
      for (const c of ch) {
        const k = Math.round(frac(c.begin) * 960);
        chByOnset.set(k, [...(chByOnset.get(k) ?? []), c.midi as number]);
      }
      for (const [k, ms] of chByOnset) {
        expect(Math.min(...ms)).toBeGreaterThanOrEqual(48);
        for (let i = 0; i < ms.length; i++)
          for (let j = i + 1; j < ms.length; j++)
            if (belowLowIntervalLimit(ms[i] as number, ms[j] as number)) lil++;
        for (const b of bs) {
          if (Math.abs(Math.round(frac(b.begin) * 960) - k) <= 1) {
            for (const cm of ms) if (belowLowIntervalLimit(b.midi as number, cm)) lil++;
          }
        }
      }
      expect([id, moved.key.tonic, buried, m2, lil]).toEqual([id, moved.key.tonic, 0, 0, 0]);
    }
  });
  test("transposeSong handles nested bracketed split bars and @ duration weights without desyncing bass and chords", async () => {
    const splitFixture: SongDef = {
      ...BLUES_FIXTURE,
      key: { tonic: "C", mode: "major" },
      answerKey: {
        bars: 4,
        code: [
          "setcpm(96/4)",
          "",
          'mel: n("<[0 2 4 2] [3@2 4@2] [5 4 3 2] 0>").scale("C5:major").s("piano")',
          'bass: n("<0 [3@2 4@2] [5 [1 4]] 0@2>").scale("C2:major").s("ebass")',
          'chords: n("<[0,2,4] [[3,5,7]@2 [4,6,8]@2] [[5,7,9] [[1,3,5] [4,6,8]]] [0,2,4]@2>").scale("C3:major").s("piano")',
        ].join("\n"),
        layers: {
          melody: 'n("<[0 2 4 2] [3@2 4@2] [5 4 3 2] 0>").scale("C5:major").s("piano")',
          bass: 'n("<0 [3@2 4@2] [5 [1 4]] 0@2>").scale("C2:major").s("ebass")',
          chords:
            'n("<[0,2,4] [[3,5,7]@2 [4,6,8]@2] [[5,7,9] [[1,3,5] [4,6,8]]] [0,2,4]@2>").scale("C3:major").s("piano")',
        },
        chords: [
          { bar: 1, beat: 1, symbol: "C" },
          { bar: 2, beat: 1, symbol: "F" },
          { bar: 2, beat: 3, symbol: "G" },
          { bar: 3, beat: 1, symbol: "Am" },
          { bar: 4, beat: 1, symbol: "C" },
        ],
        phrases: [[1, 4]],
      },
    };
    const moved = transposeSong(splitFixture, -5); // C → G (5 = Em, 1 = Am, 4 = D, 0 = G)
    expect(moved.key).toEqual({ tonic: "G", mode: "major" });
    expect(moved.answerKey.layers.melody).toContain('.scale("G4:major")');
    expect(moved.answerKey.layers.bass).toContain('.scale("G2:major")');
    expect(moved.answerKey.layers.chords).toContain('.scale("G3:major")');
    expect(moved.answerKey.layers.bass).toContain("@2");
    expect(moved.answerKey.layers.chords).toContain("@2");
    // Evaluate in Strudel to confirm valid mini-notation, bass in [36, 47], chords in [48, 62], and no LIL violations.
    const { evalHeadless } = await import("@oak/grader/testing");
    const { belowLowIntervalLimit } = await import("@oak/theory");
    const ev = await evalHeadless(moved.answerKey.code, 4);
    const bassEvents = ev.events.filter((e) => e.track === "bass" && e.midi !== null);
    const chordEvents = ev.events.filter((e) => e.track === "chords" && e.midi !== null);
    expect(bassEvents.length).toBeGreaterThanOrEqual(6);
    expect(chordEvents.length).toBeGreaterThanOrEqual(18);
    for (const b of bassEvents) {
      expect(b.midi as number).toBeGreaterThanOrEqual(36);
      expect(b.midi as number).toBeLessThanOrEqual(47);
      const simultaneous = chordEvents
        .filter((c) => Math.abs(c.onset - b.onset) < 1e-6)
        .map((c) => c.midi as number);
      expect(simultaneous.length).toBe(3);
      for (const cm of simultaneous) {
        expect(cm).toBeGreaterThanOrEqual(48);
        expect(cm).toBeLessThanOrEqual(62);
        expect(belowLowIntervalLimit(b.midi as number, cm)).toBe(false);
      }
    }
  });
  test("transposeSong preserves non-major modes and transposes borrowed and slash chords", () => {
    const dorian: SongDef = {
      ...BLUES_FIXTURE,
      id: "song.frankie-and-johnny" as SongDef["id"],
      key: { tonic: "D", mode: "dorian" },
      answerKey: {
        bars: 4,
        code: [
          "setcpm(96/4)",
          "",
          'mel: n("<0 2 4 5>").scale("D4:dorian").s("piano")',
          'bass: n("<0 3 0 3>").scale("D2:dorian").s("ebass")',
        ].join("\n"),
        layers: {
          melody: 'n("<0 2 4 5>").scale("D4:dorian").s("piano")',
          bass: 'n("<0 3 0 3>").scale("D2:dorian").s("ebass")',
        },
        chords: [
          { bar: 1, beat: 1, symbol: "Dm7" },
          { bar: 2, beat: 1, symbol: "G7/B" },
          { bar: 3, beat: 1, symbol: "Bb" },
          { bar: 4, beat: 1, symbol: "C/E" },
        ],
        phrases: [[1, 4]],
      },
    };
    const inE = transposeSong(dorian, 2);
    expect(inE.key).toEqual({ tonic: "E", mode: "dorian" });
    expect(inE.answerKey.code).toContain('.scale("E4:dorian")');
    expect(inE.answerKey.code).toContain('.scale("E2:dorian")');
    expect(inE.answerKey.layers.melody).toContain('.scale("E4:dorian")');
    expect(inE.answerKey.chords?.map((c) => c.symbol)).toEqual(["Em7", "A7/C#", "C", "D/F#"]);
    const inCMinor = transposeSong(
      {
        ...dorian,
        key: { tonic: "A", mode: "minor" },
        answerKey: {
          ...dorian.answerKey,
          code: 'setcpm(96/4)\n\nmel: n("0 2 4 5").scale("A4:minor").s("piano")',
          layers: { melody: 'n("0 2 4 5").scale("A4:minor").s("piano")' },
          chords: [
            { bar: 1, beat: 1, symbol: "Am" },
            { bar: 2, beat: 1, symbol: "Bb" },
            { bar: 3, beat: 1, symbol: "E7/G#" },
            { bar: 4, beat: 1, symbol: "F/A" },
          ],
        },
      },
      3,
    );
    expect(inCMinor.key).toEqual({ tonic: "C", mode: "minor" });
    expect(inCMinor.answerKey.code).toContain('.scale("C5:minor")');
    expect(inCMinor.answerKey.chords?.map((c) => c.symbol)).toEqual(["Cm", "Db", "G7/B", "Ab/C"]);
  });
  test("R4 puts the tune on a vocal-like lead; the same seed builds the same item", () => {
    const red = songs.find((s) => s.id === "song.red-river-valley") as SongDef;
    const a = buildSongLadderItem(red, 5, { realism: 4, seed: 7 });
    expect(a?.performance.vocalLead).not.toBeNull();
    expect(buildSongLadderItem(red, 5, { realism: 4, seed: 7 })).toEqual(a);
    expect(buildSongLadderItem(red, 5, { realism: 0, seed: 7 })?.performance.vocalLead).toBeNull();
  });
  test("status: locked before availableFrom, 'Being checked' while unverified, open in dev when allowed", () => {
    const aura = songs.find((s) => s.id === "song.aura-lee") as SongDef;
    expect(songLadderStatus(aura, { completed: new Set() })).toEqual({
      status: "locked",
      lockedReason: "Being checked",
    });
    expect(songLadderStatus(aura, { completed: new Set(), allowUnverified: true }).status).toBe("open");
    const checked = { ...aura, verifiedBy: "A. Person (2026-11-20)" };
    expect(songLadderStatus(checked, { completed: new Set() }).status).toBe("open");
    const later = { ...checked, availableFrom: "U14.L03" as const };
    expect(songLadderStatus(later, { completed: new Set() })).toEqual({
      status: "locked",
      lockedReason: "Opens with U14.L03",
    });
    expect(songLadderStatus(later, { completed: new Set(["U14.L03"]) }).status).toBe("open");
  });
});

afterAll(() => {
  const rows = [...measured].map(
    ([k, m]) => `${k} | ${m.checks} | ${m.okMin.toFixed(3)} | ${m.wrongMax.toFixed(3)} |`,
  );
  console.log(
    [
      "| Level | Song | Realism | Checks | Key's own score (min) | One note wrong (max) |",
      "|---|---|---|---|---|---|",
      ...rows,
    ].join("\n"),
  );
});
