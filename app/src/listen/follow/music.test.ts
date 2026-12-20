import { expect, test } from "bun:test";
import { evaluateForGrading, normalize } from "@oak/grader";
import {
  compareOpening,
  fromMiddleC,
  hearFeedback,
  jumpCheck,
  line,
  METER,
  music,
  notesIn,
  pattern,
  referencePitches,
  replySong,
  TOTAL,
  tune,
  tunedLine,
} from "./music.ts";
import {
  current,
  freshBook,
  nextPart,
  nextRound,
  putRound,
  readBook,
  saveBook,
  selectedPitch,
  summary,
  used,
} from "./takes.ts";

async function hear(code: string, bars = 1) {
  const ev = await evaluateForGrading(code, { mode: "lesson", bars, lint: null, meter: METER });
  if (!ev.ok) throw Error(`${ev.error.message} ${code}`);
  return normalize(ev, { meter: METER }).all;
}
test("every hidden line sounds in a new register with exactly one changed note and no lower part crossing it", async () => {
  const answers = new Set<string>();
  for (let i = 0; i < TOTAL; i++) {
    const t = tune(i);
    const solo = await hear(music(t, line(t, "solo"), false));
    const mix = await hear(music(t, line(t, "mix"), true));
    const voice = mix.filter((n) => n.track === "melody");
    expect([t.home, ...t.solo, ...t.mix].every((n) => referencePitches.includes(n))).toBe(true);
    expect(notesIn(solo)).toEqual(t.solo);
    expect(notesIn(voice)).toEqual(t.mix);
    expect(solo[0]?.s).not.toBe(voice[0]?.s);
    const matches = t.solo.filter((p, i) => Math.abs(p - Number(t.mix[i])) === 12);
    expect(matches.length).toBe(2);
    expect(t.solo.filter((p, i) => p % 12 !== Number(t.mix[i]) % 12)).toHaveLength(1);
    expect(Math.min(...t.tones.flat())).toBeGreaterThanOrEqual(48);
    expect(Math.max(...t.tones.flat(), ...t.lows)).toBeLessThan(Math.min(...t.mix));
    for (const [j, pitch] of t.mix.entries()) {
      const voices = [...(t.tones[j] ?? []), Number(t.lows[j])];
      expect(new Set(voices).size).toBe(3);
      expect(voices.some((n) => [1, 11].includes((pitch - n) % 12))).toBe(false);
    }
    expect(mix.filter((n) => n.track === "keys")).toHaveLength(6);
    expect(mix.filter((n) => n.track === "bass")).toHaveLength(3);
    expect(mix.filter((n) => n.track === "drums")).toHaveLength(3);
    for (const [j, chord] of t.tones.entries()) {
      const beat = mix.filter((e) => e.onset[0] * 3 === e.onset[1] * j);
      expect(beat.filter((e) => e.track === "keys").map((e) => e.midi)).toEqual(chord);
      expect(beat.find((e) => e.track === "bass")?.midi).toBe(t.lows[j]);
    }
    answers.add(t.mix.join(" "));
    if (i % 11 === 0) {
      const copy = replySong(t, line(t, "mix"));
      const both = await hear(copy.code, 2);
      expect(both.filter((n) => n.track === "melody").map((n) => n.midi)).toEqual([...t.mix, ...t.mix]);
      expect(both.filter((n) => n.track === "bass")).toHaveLength(6);
    }
  }
  expect(answers.size).toBeGreaterThan(100);
}, 30000);
test("after the opening, every key and every instrument can change any of the three beats", () => {
  const positions = new Map<string, Set<number>>();
  const counts = [0, 0, 0];
  for (let i = 6; i < TOTAL; i++) {
    const t = tune(i);
    const beat = t.solo.findIndex((n, j) => n % 12 !== Number(t.mix[j]) % 12);
    counts[beat] = (counts[beat] ?? 0) + 1;
    for (const group of [t.lead, t.key.tonic + t.key.mode]) {
      const heard = positions.get(group) ?? new Set<number>();
      positions.set(group, heard.add(beat));
    }
    for (const voice of [t.solo, t.mix])
      expect(Math.max(...voice) - Math.min(...voice)).toBeLessThanOrEqual(12);
  }
  expect(positions.size).toBe(15);
  for (const beats of positions.values()) expect(beats).toEqual(new Set([0, 1, 2]));
  expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
});

test("copying the opening across registers can miss the new first pitch while both later notes match", async () => {
  const t = tune(6);
  const guess = t.solo.map((p) => p - 12);
  expect(guess.slice(1)).toEqual(t.mix.slice(1));
  expect(hearFeedback(t.mix, guess)).toContain("Keep the last two notes");
  expect(hearFeedback(t.mix, [guess[0] ?? 0, 65, 65])).not.toContain("Keep the last two notes");
  const jump = jumpCheck(t, "mix", guess, 60);
  if (!jump) throw Error("The new opening needs a comparison.");
  expect(jump.description).toBe("Reference C4 to the first note");
  for (const item of jump.items)
    expect((await hear(item.code)).map((e) => e.midi)).toEqual([
      60,
      Number(item.id === "0" ? t.mix[0] : guess[0]),
    ]);
  const fixed = guess.slice();
  fixed[0] = Number(t.mix[0]);
  expect(jumpCheck(t, "mix", fixed, 60)).toBeNull();
});
test("new opening rounds stay within a fifth below C6, returning learners keep their own music", () => {
  for (let i = 0; i < 6; i++) {
    const t = tune(i);
    const old = tune(i, 2);
    expect([t.solo, t.mix, t.band]).toEqual([old.solo, old.mix, old.band]);
    for (const line of [t.mix, t.solo]) {
      expect(Math.max(...line)).toBeLessThan(84);
      expect(Math.max(...line) - Math.min(...line)).toBeLessThanOrEqual(7);
    }
  }
  expect(tune(1, 1).solo).toEqual([88, 84, 83]);
  expect(tune(1).solo).not.toEqual(tune(1, 1).solo);
});
test("three attacks, a kept shape, an octave, and a missed leap are distinct", async () => {
  const t = tune(1);
  expect(notesIn(await hear(music(t, pattern(t, t.mix), false)))).toEqual(t.mix);
  for (const s of ['note("c4 d4")', 'note("[c4,e4,g4]")', 's("bd sd bd")', 'note("c4 d4 ~ e4")']) {
    const events = await hear(music(t, s, false));
    expect(() => notesIn(events)).toThrow("three single");
  }
  expect(hearFeedback([60, 64, 67], [72, 76, 79])).toContain("octave");
  expect(hearFeedback([60, 64, 67], [65, 69, 72])).toContain("Both jumps match");
  expect(hearFeedback([60, 64, 67], [65, 69, 72])).toContain("higher");
  expect(hearFeedback([60, 64, 67], [55, 59, 62])).toContain("lower");
  expect(hearFeedback([60, 64, 67], [60, 59, 61])).toContain("falls");
  expect(hearFeedback([60, 64, 67], [60, 64, 72])).toContain("smaller");
});
test("match the opening by ear without isolating the band or quoting the next note", async () => {
  for (let i = 0; i < TOTAL; i++) {
    const t = tune(i);
    for (const part of ["mix", "solo"] as const) {
      const expected = await hear(music(t, line(t, part), part === "mix"));
      const actual = await hear(compareOpening(t, part, 69));
      const beat = (e: (typeof expected)[number]) => (e.onset[0] * 3) / e.onset[1];
      const sound = (e: (typeof expected)[number]) => [e.track, e.midi, e.s, e.dur, e.gain];
      const opening = expected.filter((e) => beat(e) === 0).map(sound);
      expect(actual.filter((e) => e.track === "reference").map((e) => [beat(e), e.midi, e.s])).toEqual([
        [0, 69, "piano"],
        [2, 69, "piano"],
      ]);
      for (const b of [0, 1, 2])
        expect(actual.filter((e) => beat(e) === b && e.track !== "reference").map(sound)).toEqual(
          b === 0 ? [] : opening,
        );
    }
  }
});
test("after both takes, compare the melody on piano at pitch or down an octave", async () => {
  for (const part of ["mix", "solo"] as const) {
    for (const choice of ["piano", "lower"] as const) {
      const t = tune(4);
      const shift = choice === "lower" ? 12 : 0;
      const second = Number(t[part][0]) - shift;
      const events = await hear(compareOpening(t, part, 69, choice));
      expect(events.map((e) => e.s)).toEqual(["piano", "piano", "piano", "piano"]);
      expect(events.map((e) => e.midi).sort()).toEqual([69 - shift, 69 - shift, second, second].sort());
    }
  }
});
test("tuning plays a known pitch twice before the untouched full-speed exercise", async () => {
  for (const index of [0, 1, 6, 8, 11, 45, TOTAL - 1]) {
    const t = tune(index);
    for (const part of ["mix", "solo"] as const) {
      const expected = await hear(music(t, line(t, part), part === "mix"));
      const actual = await hear(tunedLine(t, part, 69), 2);
      const time = (e: (typeof expected)[number]) => e.onset[0] / e.onset[1];
      const reference = actual.filter((e) => time(e) < 1);
      expect(reference.map((e) => [time(e), e.midi, e.s])).toEqual([
        [0, 69, "piano"],
        [1 / 3, 69, "piano"],
      ]);
      const sound = (e: (typeof expected)[number]) => [
        e.track,
        e.midi,
        e.s,
        e.dur,
        e.gain,
        Math.round((time(e) % 1) * 100),
      ];
      expect(actual.filter((e) => time(e) >= 1).map(sound)).toEqual(expected.map(sound));
    }
  }
});

test("hearing both lines from C4 separates the jumps from the initial pitch", async () => {
  for (let index = 0; index < TOTAL; index++) {
    const t = tune(index);
    for (const source of [t.solo, t.mix]) {
      const matched = fromMiddleC(source);
      if (!matched) throw Error("Expected playable shape");
      expect(matched[0]).toBe(60);
      expect(fromMiddleC(source.map((n) => n - 5))).toEqual(matched);
      expect(notesIn(await hear(music(t, pattern(t, matched), false)))).toEqual(matched);
    }
  }
  expect(fromMiddleC([84, 36, 96])).toBeNull();
});
test("a fresh mix starts from blank and saved first attempts remain independent", () => {
  let book = freshBook();
  const r = current(book);
  r.solo.first = { text: "note(60)", pitches: [60, 64, 65] };
  expect(nextPart(r)).toBe("mix");
  r.solo.reference = 69;
  r.solo.pitch = 84;
  r.solo.revisions = 3;
  r.solo.aids = used(r.solo, "single jump", "octave lower");
  r.solo.aids = used(r.solo, "octave lower");
  expect(summary(r.solo)).toBe(
    "First take · last reference A4 · After the take · single jump · octave lower · 3 revisions",
  );
  expect(selectedPitch(r.solo)).toBe(84);
  expect(selectedPitch(r.mix)).toBe(60);
  expect(r.solo.reference).toBe(69);
  book = putRound(book, r);
  const two = nextRound(book);
  expect(current(two).first).toBe("mix");
  expect(current(two).mix.draft).toBe("");
  const storage = new Map<string, string>();
  expect(saveBook(two, { setItem: (k, v) => storage.set(k, v) })).toBe(true);
  expect(readBook({ getItem: (k) => storage.get(k) ?? null })).toEqual(two);
  expect(readBook({ getItem: () => "{broken" })).toEqual(freshBook());
  expect(
    saveBook(two, {
      setItem() {
        throw Error();
      },
    }),
  ).toBe(false);
});

test("two sounds with a common reference expose only the first missed leap", async () => {
  const t = tune(0);
  for (const i of [0, 1, 2]) {
    const guess = t.mix.map((p, j) => (j === i ? p + 1 : p));
    const jump = jumpCheck(t, "mix", guess, 69);
    if (!jump) throw Error();
    expect(jump.items).toHaveLength(2);
    for (const entry of jump.items) {
      const events = await hear(entry.code);
      expect(events.map((e) => e.midi)).toEqual([
        i === 0 ? 69 : Number(t.mix[i - 1]),
        Number(entry.id === "0" ? t.mix[i] : guess[i]),
      ]);
      expect(events[1]?.dur).toEqual([1, 3]);
    }
  }
  expect(jumpCheck(t, "mix", t.mix, 60)).toBeNull();
  const low = jumpCheck(
    t,
    "mix",
    t.mix.map((n) => n - 12),
    69,
    true,
  );
  expect(low?.description).toContain("A3");
  for (const [i, item] of (low?.items ?? []).entries()) {
    expect((await hear(item.code)).map((e) => e.midi)).toEqual([57, Number(t.mix[0]) - (i + 1) * 12]);
  }
});
