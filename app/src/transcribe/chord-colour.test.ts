import { expect, test } from "bun:test";
import { type MeterId, type NEvent, R } from "@oak/content-kit";
import { normalizedCode } from "../../../content/validate/harness.ts";
import { OAK_STUDIES } from "../../../server/src/services/studies.ts";
import { colourBars, colourClip, colourRound, drawColourChoices } from "./chord-colour.ts";
import type { Study } from "./study.ts";

async function hear(code: string, bars: number, meter: MeterId) {
  const read = await normalizedCode(code, { bars, meter });
  if (!read.ok) throw Error(read.error);
  return read.n.all;
}
const classify = (events: readonly NEvent[], n: number) =>
  events
    .filter((e) => Math.floor(R.toNum(e.onset)) === n)
    .map((e) => e.midi)
    .sort();
const songs = OAK_STUDIES.filter((s) => s.ladder === 6 || s.ladder === 8);

for (const song of songs)
  test(`${song.title} · hear only checked grips, and change exactly the third in a blind pair`, async () => {
    const { answerKey, meter } = song;
    const events = await hear(answerKey.code, answerKey.bars, meter);
    const given = { key: song.key, pickupBeats: null };
    const study: Study = {
      style: song.style,
      listenFor: song.listenFor,
      phrases: answerKey.phrases ?? [],
      passed: ["form", "bass", "bass.1"],
      shown: [],
    };
    expect(colourBars(study, events, given)).toEqual([]);
    const changes = song.ladder === 6 ? ["changes"] : study.phrases.map((_, i) => `changes.${i + 1}`);
    const checked = colourBars({ ...study, passed: changes }, events, given);
    expect(checked).toHaveLength(answerKey.bars);
    expect(checked.map((b) => b.original.name.replace("♭", "b"))).toEqual(
      answerKey.chords?.map((c) => c.symbol) ?? [],
    );
    const last = changes.at(-1) as string;
    const shown = colourBars({ ...study, shown: [last] }, events, given);
    const [from, to] = song.ladder === 6 ? [1, answerKey.bars] : (study.phrases.at(-1) as [number, number]);
    expect(shown.map((b) => b.bar)).toEqual(Array.from({ length: to - from + 1 }, (_, i) => from + i));

    let round = colourRound(checked, undefined, () => 0);
    if (!round) throw Error(song.title);
    expect(round.answer).toBe("A");
    const retry = drawColourChoices(round, () => 0.9);
    expect(retry.target).toBe(round.target);
    expect(retry.seen).toEqual(round.seen);
    expect(retry.answer).toBe("B");
    expect(drawColourChoices(retry, () => 0.9).answer).toBe("B");
    expect(colourRound(checked, undefined, () => 0.9)?.answer).toBe("B");
    if (["Night Window", "Blue Stair", "Turnstile"].includes(song.title)) {
      const partner = colourRound(checked, round, () => 0);
      expect(partner?.target.original.name).toBe(round.target.alternate.name);
      expect(partner?.target.root).toBe(round.target.root);
    }
    for (let i = 0; i < checked.length; i++) {
      const { A, B, target } = round;
      expect(target.source.some((e) => e.track.startsWith("mel"))).toBe(false);
      expect(round[round.answer]).toBe(target.original);
      expect(Math.abs(A.pitch - B.pitch)).toBe(1);
      expect(A.notes.map((e) => (e.midi === A.pitch ? { ...e, midi: B.pitch } : e))).toEqual(B.notes);
      expect(target.original.high).toBe(!target.alternate.high);
      const all = colourClip(round, "all");
      const played = await hear(all.code, all.bars, meter);
      expect(classify(played, 0)).toEqual(classify(target.source, 0));
      expect(classify(played, 1)).toEqual(classify(A.notes, 0));
      expect(classify(played, 2)).toEqual(classify(B.notes, 0));
      const band = colourClip(round, "band");
      const voiced = await hear(band.code, band.bars, meter);
      const notes = (events: NEvent[], bar: number, pitch?: number) =>
        events
          .filter((e) => Math.floor(R.toNum(e.onset)) === bar)
          .map((e) =>
            [
              R.sub(e.onset, [bar, 1]),
              e.dur,
              e.s,
              e.gain,
              pitch && e.midi === target.original.pitch && e.track.startsWith("ref_chords") ? pitch : e.midi,
            ].join("|"),
          )
          .sort();
      expect(notes(voiced, 0)).toEqual(notes(played, 0));
      expect(notes(voiced, 1)).toEqual(notes(played, 0, A.pitch));
      expect(notes(voiced, 2)).toEqual(notes(played, 0, B.pitch));
      const hints = colourClip(round, "thirds");
      const lifted = colourClip(round, "lift");
      const replay = await hear(lifted.code, lifted.bars, meter);
      const cue = replay.filter((e) => e.s === "triangle");
      expect(replay.filter((e) => e.s !== "triangle").map((e) => [e.onset, e.dur, e.midi, e.gain])).toEqual(
        played.map((e) => [e.onset, e.dur, e.midi, e.gain]),
      );
      expect(cue.length).toBeGreaterThanOrEqual(3);
      for (const note of cue) {
        const n = Math.floor(R.toNum(note.onset));
        const third = [target.original.pitch, A.pitch, B.pitch][n];
        const held = played.find((e) => e.midi === third && R.eq(e.onset, note.onset));
        if (!held) throw Error(`${song.title} bar ${target.bar}`);
        expect(note.midi).toBe((third as number) + 12);
        expect(R.toNum(note.dur)).toBeCloseTo(R.toNum(held.dur) / 2);
      }
      expect((await hear(hints.code, hints.bars, meter)).map((e) => e.midi)).toEqual([
        target.original.pitch + 12,
        A.pitch + 12,
        B.pitch + 12,
      ]);
      const next = colourRound(checked, round, () => 0.9);
      if (!next) throw Error(song.title);
      if (i < checked.length - 1) expect(round.seen).not.toContain(next.target.bar);
      round = next;
    }
  }, 20000);

test("an empty chart or a mixed harmony never creates a guess", async () => {
  expect(colourRound([])).toBeNull();
  const events = await hear('bass: note("a2")\nchords: note("[a3,c4,e4] [a3,c#4,e4]")', 1, "4/4");
  expect(
    colourBars({ style: "", listenFor: "", phrases: [[1, 1]], passed: ["changes"], shown: [] }, events, {
      key: null,
      pickupBeats: null,
    }),
  ).toEqual([]);
});
