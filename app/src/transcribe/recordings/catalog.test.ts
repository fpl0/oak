import { expect, test } from "bun:test";
import { DEFAULT_TRANSCRIPTION_SETTINGS, TranscriptionSettingsPatchSchema } from "@oak/api";
import { type MeterId, type NEvent, R } from "@oak/content-kit";
import { midiToPc, pcOf, tempoOfCode } from "@oak/theory";
import { normalizedCode } from "../../../../content/validate/harness.ts";
import { draftSpot } from "../../workbench/draft-spot.ts";
import { nextRecording, practiceRecordingOf, RECORDINGS, scoreOf, type Voice } from "./catalog.ts";
import { checkPart, countCue, earClip, keyCue, partOf, twoBeatClip } from "./check.ts";

async function hear(code: string, bars: number, meter: MeterId) {
  const result = await normalizedCode(code, { bars, meter });
  if (!result.ok) throw Error(result.error);
  return result.n.all;
}

function shape(events: readonly NEvent[], offset = 0) {
  return events
    .map((e) =>
      [R.toNum(e.onset) - offset, R.toNum(e.clipDur ?? e.dur), e.midi ?? e.s]
        .map((x) => (typeof x === "number" ? Math.round(x * 100000) : x))
        .join(":"),
    )
    .sort();
}

for (const r of RECORDINGS) {
  test(`${r.title} · compare every part and restore the whole performance on the very next downbeat`, async () => {
    const code = scoreOf(r);
    expect(tempoOfCode(code, r.meter)).toBe(r.bpm);
    const original = await hear(code, r.bars, r.meter);
    const bars = Array.from({ length: r.bars }, (_, i) => i);
    const at = (e: NEvent) => Math.floor(R.toNum(e.onset));
    for (const voice of Object.keys(r.parts) as Voice[]) {
      const source = partOf(original, voice);
      expect([...new Set(source.map(at))].sort()).toEqual(bars);
      expect(checkPart(r, original, source, voice).difference).toBeNull();
      expect(checkPart(r, original, source.slice(1), voice).difference).not.toBeNull();
      if (voice !== "drums") {
        const shorter = source.map((e) => ({ ...e, dur: R.div(e.dur, [2, 1]) }));
        expect(checkPart(r, original, shorter, voice).difference?.issue).toBe("length");
        const higher = source.map((e) => ({ ...e, midi: Number(e.midi) + 12 }));
        expect(checkPart(r, original, higher, voice).difference?.issue).toBe("pitch");
      }
      const back = earClip(original, voice, 0, r.bars, 0, "return");
      const replay = await hear(back.code, back.bars, r.meter);
      expect(shape(replay.filter((e) => at(e) < r.bars))).toEqual(shape(source));
      expect(
        shape(
          replay.filter((e) => at(e) >= r.bars),
          r.bars,
        ),
      ).toEqual(shape(original));
      const ab = earClip(original, voice, 1, 1, 0, "compare", source);
      const comparison = await hear(ab.code, ab.bars, r.meter);
      const expected = shape(
        source.filter((e) => at(e) === 1),
        1,
      );
      expect(shape(comparison.filter((e) => at(e) === 0))).toEqual(expected);
      expect(
        shape(
          comparison.filter((e) => at(e) === 1),
          1,
        ),
      ).toEqual(expected);
    }
  });
}
for (const id of ["ear.thimble", "ear.orchard-glass"]) {
  test(`${id} · the ear can distinguish the opening bass from the bass at rest`, async () => {
    const r = RECORDINGS.find((item) => item.id === id);
    if (!r) throw Error(id);
    const original = await hear(scoreOf(r), r.bars, r.meter);
    const bass = partOf(original, "bass");
    const landing = bass.at(-1)?.midi;
    if (!landing) throw Error("No bass at the end.");
    const third = r.key.mode === "minor" ? 3 : 4;
    expect(midiToPc(landing)).toBe(pcOf(r.key.tonic));
    const degree = (note: NEvent) => midiToPc(Number(note.midi) - landing);
    const opening = original.filter((e) => e.midi !== null && R.floor(e.onset) === 0);
    expect(new Set(opening.map(degree))).toEqual(new Set([0, third, 7]));
    expect(bass[0]?.midi).toBe(landing + third);
    expect(bass.filter((e) => R.floor(e.onset) < r.bars - 1).some((e) => degree(e) === 0)).toBe(false);
    // A listener can have the right count and mistake the key for the first bass note.
    const guess = bass.map((e, i) => (i === 0 ? { ...e, midi: landing } : e));
    expect(checkPart(r, original, guess, "bass", "starts").difference).toBeNull();
    expect(checkPart(r, original, guess, "bass").difference).toMatchObject({ issue: "pitch", at: 0 });

    // The solo used for comparison must include the same sounds, dynamics and rests as the mix.
    const performance = (events: NEvent[]) =>
      events.map(({ onset, dur, midi, s, bank, gain }) => [onset, dur, midi, s, bank, gain]);
    for (const voice of Object.keys(r.parts) as Voice[]) {
      const clip = earClip(original, voice, 0, r.bars, 0, "isolate");
      const replay = await hear(clip.code, clip.bars, r.meter);
      expect(performance(replay)).toEqual(performance(partOf(original, voice)));
    }
  });
}

test("a local file with the same title gets no score and a settings edit cannot add one", () => {
  expect(new Set(RECORDINGS.map((r) => r.id)).size).toBe(RECORDINGS.length);
  const a = nextRecording("duo", []);
  const settings = { ...DEFAULT_TRANSCRIPTION_SETTINGS, practiceRecording: a.id };
  expect(
    practiceRecordingOf({ sourceKind: "own-audio", settings: DEFAULT_TRANSCRIPTION_SETTINGS }),
  ).toBeUndefined();
  expect(practiceRecordingOf({ sourceKind: "generated", settings })).toBeUndefined();
  expect(TranscriptionSettingsPatchSchema.safeParse({ practiceRecording: a.id }).success).toBe(false);
  expect(nextRecording("duo", [{ settings }])).not.toBe(a);
});
test("feedback recognises another reading with the same bar length and a right home with the wrong colour", () => {
  const r = nextRecording("duo", []);
  expect(countCue(r, { meter: "2/4", bpm: r.bpm / 2, downbeatS: 0 })).toContain("bars line up");
  expect(countCue(r, { meter: r.meter, bpm: r.bpm, downbeatS: 0.025 })).toContain("whole recording");
  expect(countCue(r, { meter: r.meter, bpm: r.bpm, downbeatS: 0.07 })).toContain("marker is a little late");
  expect(countCue(r, { meter: r.meter, bpm: r.bpm - 1, downbeatS: 0 })).toContain("behind near the end");
  expect(countCue(r, { meter: r.meter, bpm: r.bpm, downbeatS: 1 })).toContain("lead-in");
  expect(countCue(r, { meter: r.meter, bpm: r.bpm - 10, downbeatS: 0 })).toContain("falls behind");
  expect(keyCue(r, { tonic: "C", mode: "minor" })).toContain("third");
});

for (const r of RECORDINGS) {
  test(`${r.title} · hear the jumps without giving up a steady rhythm or silently changing key every bar`, async () => {
    const original = await hear(scoreOf(r), r.bars, r.meter);
    for (const part of ["bass", "melody"] as const) {
      const source = partOf(original, part);
      const shifted = source.map((e) => ({ ...e, midi: Number(e.midi) + 5 }));
      const flat = source.map((e) => ({ ...e, midi: 60 }));
      expect(checkPart(r, original, shifted, part, "notes").difference?.issue).toBe("pitch");
      expect(checkPart(r, original, shifted, part, "jumps").difference).toBeNull();
      expect(checkPart(r, original, flat, part, "jumps").difference?.issue).toBe("pitch");
      expect(checkPart(r, original, flat, part, "starts").difference).toBeNull();
      expect(checkPart(r, original, flat.slice(1), part, "starts").difference).not.toBeNull();
      const wrong = shifted.map((e) => (R.toNum(e.onset) < 1 ? e : { ...e, midi: e.midi - 2 }));
      const diff = checkPart(r, original, wrong, part, "jumps").difference;
      expect(diff?.at).toBeGreaterThanOrEqual(1);
      expect(diff?.cue).toContain("lower");
      const clip = earClip(original, part, 1, 1, 0, "compare", wrong, "jumps");
      const replay = await hear(clip.code, clip.bars, r.meter);
      const first = replay.filter((e) => R.toNum(e.onset) < 1);
      const second = replay.filter((e) => R.toNum(e.onset) >= 1);
      expect(second.map((e) => e.midi)).toEqual(first.map((e) => Number(e.midi) - 2));
    }
    if (r.room === "band") {
      const chords = partOf(original, "chords");
      const low = chords.filter((e, i) => !i || !R.eq(e.onset, (chords[i - 1] as NEvent).onset));
      expect(checkPart(r, original, low, "chords", "starts").difference).toBeNull();
      expect(checkPart(r, original, low, "chords", "notes").difference).not.toBeNull();
    }
  });
}

test("follow just the draft voice that missed, including a reordered chord", async () => {
  const r = RECORDINGS.find((r) => r.room === "band");
  if (!r) throw Error();
  const original = await hear('chords: note("[g3,b3,d4]")', 2, "4/4");
  const code = 'chords: note("[d4,c4,g3]").s("rhodes")';
  const mine = await hear(code, 2, "4/4");
  const diff = checkPart(r, original, mine, "chords").difference;
  if (!diff) throw Error();
  const spot = draftSpot(code, mine, diff);
  expect(spot?.repeated).toBe(true);
  expect(spot?.nearby).toBe(false);
  expect(code.slice(spot?.range.from, spot?.range.to)).toBe("c4");
  const absent = draftSpot(code, mine, { at: 0.25 });
  expect(absent?.nearby).toBe(true);
  expect(absent?.range.from).toBe(absent?.range.to);
});

test("select a whole weighted note when correcting a hold, only the pitch when retuning", async () => {
  const r = RECORDINGS.find((r) => r.id === "ear.linen");
  if (!r) throw Error();
  const code = 'melody: note("[b4@3 g4 e4@3 ~]")';
  const mine = await hear(code, 2, "4/4");
  for (const [pattern, selected] of [
    ["b4@2 ~ g4 e4@3 ~", "b4@3"],
    ["c5@3 g4 e4@3 ~", "b4"],
  ] as const) {
    const source = await hear(`melody: note("[${pattern}]")`, 2, "4/4");
    const diff = checkPart(r, source, mine, "melody").difference;
    if (!diff) throw Error();
    const spot = draftSpot(code, mine, diff);
    expect(spot?.repeated).toBe(true);
    expect(code.slice(spot?.range.from, spot?.range.to)).toBe(selected);
    if (selected === "b4@3") {
      expect(diff.cue).toContain("start of the rest at beat 2");
      expect(diff.cue).toContain("the “and” of 2");
    }
  }
});
test("hear the short gap after a long hold, with a pulse across the rest", async () => {
  const r = RECORDINGS[0];
  if (!r) throw Error();
  const source = await hear('melody: note("[a4@3 ~]")', 4, "4/4");
  const mine = await hear('melody: note("a4")', 4, "4/4");
  const result = checkPart(r, source, mine, "melody");
  const clip = twoBeatClip(r, result, 0);
  if (!clip) throw Error();
  expect(clip.first).toBe(2);
  const played = await hear(clip.code, 2, clip.meter);
  expect(
    played.filter((e) => e.midi !== null).map((e) => [R.toNum(e.onset), R.toNum(e.dur), e.midi]),
  ).toEqual([
    [0, 0.5, 69],
    [1, 1, 69],
  ]);
  expect(played.filter((e) => e.midi === null)).toHaveLength(4);
});

for (const r of RECORDINGS) {
  test(`${r.title} · hear a correction over the same two pulses in the original meter`, async () => {
    const source = await hear(scoreOf(r), r.bars, r.meter);
    const mine = source.map((e) => (e.track === "melody" ? { ...e, midi: Number(e.midi) + 1 } : e));
    const result = checkPart(r, source, mine, "melody");
    const clip = twoBeatClip(r, result, 0);
    if (!clip) throw Error();
    const played = await hear(clip.code, 2, clip.meter);
    const melody = played.filter((e) => e.midi !== null);
    expect(melody.length).toBeGreaterThan(0);
    const half = melody.length / 2;
    expect(half).toBe(Math.floor(half));
    expect(shape(melody.slice(half), 1)).toEqual(
      shape(melody.slice(0, half).map((e) => ({ ...e, midi: Number(e.midi) + 1 }))),
    );
  });
}

test("isolate one moving voice across a chord change, then follow it in the band", async () => {
  const r = RECORDINGS.find((r) => r.id === "ear.halflight");
  if (!r) throw Error();
  const original = await hear(scoreOf(r), r.bars, r.meter);
  const draft = await hear('keys: note("<g3 b3 f#3 [a3 g3] g3 g3 a3 g3>")', 8, r.meter);
  expect(checkPart(r, original, draft, "chords", "lower").difference).toBeNull();
  expect(checkPart(r, original, draft, "chords", "upper").difference?.issue).toBe("pitch");
  expect(checkPart(r, original, draft, "chords").difference?.issue).toBe("missing");
  const high = await hear('keys: note("<b3 d4 d4 [d4 b3] b3 e4 d#4 b3>")', 8, r.meter);
  expect(checkPart(r, original, [...high, ...draft], "chords", "upper").difference).toBeNull();
  expect(checkPart(r, original, [...high, ...draft], "chords").difference).toBeNull();
  // Bar 4 harmonizes cleanly as D/C (C3, A3, D4, F#4) -> Em/B (B2, G3, B3, E4) with no melody/chord rub.
  const bar4At = (onset: number) =>
    new Set(
      original
        .filter((e) => e.midi !== null && Math.abs(R.toNum(e.onset) - onset) < 1e-6)
        .map((e) => midiToPc(Number(e.midi))),
    );
  expect(bar4At(3)).toEqual(new Set([0, 2, 6, 9]));
  expect(bar4At(3.5)).toEqual(new Set([4, 7, 11]));
  for (const focus of ["lower", "upper"] as const) {
    const clip = earClip(original, "chords", 3, 1, 0, "return", [], focus);
    const replay = await hear(clip.code, 2, r.meter);
    expect(replay.filter((e) => R.toNum(e.onset) < 1).map((e) => e.midi)).toEqual(
      focus === "lower" ? [57, 55] : [62, 59],
    );
    expect(
      shape(
        replay.filter((e) => R.toNum(e.onset) >= 1),
        1,
      ),
    ).toEqual(
      shape(
        original.filter((e) => Math.floor(R.toNum(e.onset)) === 3),
        3,
      ),
    );
  }
});

test("follow one player through three mixes without changing their level, tone, timing or register", async () => {
  for (const id of ["ear.thimble", "ear.orchard-glass"]) {
    const r = RECORDINGS.find((piece) => piece.id === id);
    if (!r) throw Error(id);
    const original = await hear(scoreOf(r), r.bars, r.meter);
    const bar = original.filter((e) => Math.floor(R.toNum(e.onset)) === 1);
    for (const voice of Object.keys(r.parts) as Voice[]) {
      const clip = earClip(original, voice, 1, 1, 0, "follow");
      const heard = await hear(clip.code, clip.bars, r.meter);
      const pass = (i: number) => heard.filter((e) => Math.floor(R.toNum(e.onset)) === i);
      const line = new Set(partOf(original, voice));
      const levels = (events: NEvent[], shift: number) =>
        events.map((e) => [shape([e], shift)[0], e.s, Math.round(e.gain * 1000)].join("@")).sort();
      expect(clip.bars).toBe(3);
      expect(levels(pass(0), 0)).toEqual(
        levels(
          bar.filter((e) => line.has(e)),
          1,
        ),
      );
      const quiet = bar.map((e) =>
        line.has(e) ? e : { ...e, gain: e.gain * (e.midi === null ? 0.5 : 0.25) },
      );
      expect(levels(pass(1), 1)).toEqual(levels(quiet, 1));
      expect(levels(pass(2), 2)).toEqual(levels(bar, 1));
    }
  }
});

test("an alternative grouping can align with the written bars without matching the accents", () => {
  const r = RECORDINGS.find((x) => x.id === "ear.linnet");
  if (!r) throw Error("Missing Linnet");
  const grid = { meter: r.meter, bpm: r.bpm, downbeatS: 0 };
  for (const countGrouping of [
    [2, 3, 2],
    [3, 2, 2],
  ]) {
    const settings = { ...DEFAULT_TRANSCRIPTION_SETTINGS, countGrouping };
    const feedback = countCue(r, { ...grid, settings });
    expect(feedback).toContain("Oak accents different ticks");
    expect([feedback, r.pulse].join(" ")).not.toMatch(/2\+2\+3|two short groups/i);
    expect(countCue(r, { ...grid, settings, bpm: 80 })).toContain("falls behind");
  }
  expect(countCue(r, grid)).toContain("Your count lines up");
  expect(
    countCue(r, { ...grid, settings: { ...DEFAULT_TRANSCRIPTION_SETTINGS, countGrouping: [2, 2, 3] } }),
  ).toEqual(countCue(r, grid));
});

for (const [meter, ticks] of [
  ["4/4", 8],
  ["6/8", 12],
  ["7/8", 4],
] as const) {
  test(`${meter} · hear only the release against the counted ticks, even inside a chord`, async () => {
    const r = RECORDINGS.find((t) => t.meter === meter);
    if (!r) throw Error(meter);
    const source = await hear('keys: stack(note("[a4@3 ~]"), note("c4"))', r.bars, meter);
    const mine = await hear('keys: stack(note("a4"), note("c4"))', r.bars, meter);
    const result = checkPart(r, source, mine, "chords");
    expect(result.difference?.issue).toBe("length");
    const clip = twoBeatClip(r, result, -12, true);
    if (!clip) throw Error("missing hold pair");
    const played = await hear(clip.code, 2, clip.meter);
    const notes = played.filter((e) => e.midi !== null);
    expect(notes.map((e) => e.midi)).toEqual([67, 67]);
    expect(notes.map((e) => R.toNum(e.onset))).toEqual([0, 1]);
    const [reference, draft] = notes;
    if (!reference || !draft) throw Error("missing release");
    expect(R.toNum(reference.dur)).toBeLessThan(R.toNum(draft.dur));
    expect(played.filter((e) => e.midi === null)).toHaveLength(ticks);
  });
}

test("lengthening may borrow from a weighted rest without disturbing the next note or crossing a group", async () => {
  const r = RECORDINGS[0];
  if (!r) throw Error();
  for (const [pattern, target, select] of [
    ["g4 ~@2 d4", "g4@3 d4", "g4 ~@2"],
    ["g4@2 ~ ~ d4", "g4@3 ~ d4", "g4@2 ~ ~"],
    ["[g4 ~] ~ d4", "g4 ~ d4", "g4 ~"],
    ["g4@2 ~ ~ d4", "g4 ~ ~ ~ d4", "g4@2"],
    ["g4 ~@2 d4", "f4 ~@2 d4", "g4"],
  ] as const) {
    const code = `melody: note("[${pattern}]")`;
    const mine = await hear(code, 2, "4/4");
    const reference = await hear(`melody: note("[${target}]")`, 2, "4/4");
    const diff = checkPart(r, reference, mine, "melody").difference;
    if (!diff) throw Error("missing correction");
    const spot = draftSpot(code, mine, diff);
    if (!spot) throw Error("missing selection");
    expect(code.slice(spot.range.from, spot.range.to)).toBe(select);
    expect(!!spot.includesRest).toBe(select.includes("~"));
  }
});
