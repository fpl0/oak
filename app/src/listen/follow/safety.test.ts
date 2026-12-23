import { expect, test } from "bun:test";
import { evaluateForGrading, normalize } from "@oak/grader";
import { METER, music, notesIn, replySong, tune } from "./music.ts";
import { melodyProgress } from "./progress.ts";
import { current, freshBook, keepReading, readBook, saveCurrentBook } from "./takes.ts";

const band = tune(5);
async function hear(code: string, bars = 1) {
  const raw = await evaluateForGrading(code, { mode: "lesson", bars, lint: null, meter: METER });
  if (!raw.ok) throw Error(raw.error.message);
  return normalize(raw, { meter: METER }).all.filter((e) => e.track === "melody");
}

test("a differently spelled line keeps the same pitches and its own voice in both Studio bars", async () => {
  for (const draft of [
    'idea: note("ab4 eb4 db4").s("vibes");',
    'note("g#4 d#4 c#4").s("vibes")',
    'note("g4 d4 c4").transpose(1).s("vibes")',
  ]) {
    const taken = notesIn(await hear(music(band, draft, false)));
    expect(taken).toEqual([68, 63, 61]);
    const copied = await hear(replySong(band, draft).code, 2);
    expect(copied.map((e) => e.midi)).toEqual([...taken, ...taken]);
    expect(copied.every((e) => e.s === "vibes")).toBe(true);
  }
});

test("a trailing comment cannot swallow the piano or the instrument used in Studio", async () => {
  for (const end of [" // my notes", '; // try .s("rhodes")', " /* take */;"]) {
    const line = `note("c4 d4 e4")${end}`;
    expect((await hear(music(band, line, false))).map((e) => e.s)).toEqual(Array(3).fill("piano"));
    expect((await hear(replySong(band, line).code, 2)).map((e) => e.s)).toEqual(Array(6).fill(band.lead));
  }
});

test("noise, drums, silence and a missing attack cannot stand in for three pitches", async () => {
  for (const code of [
    'note("g4 f4 a4").s("white pink brown")',
    'note("g4 f4 a4").s("piano crackle piano")',
    'note("g4 f4 a4").s("bd")',
    'note("g4 f4 a4").gain(0)',
    'note("g4 ~ a4")',
  ]) {
    const events = await hear(music(band, code, false));
    expect(() => notesIn(events)).toThrow();
  }
});

test("sampler playback rate affects the pitch we compare, unlike oscillator speed", async () => {
  const pitches = async (tail: string) => notesIn(await hear(music(band, `note("a4 g4 a4")${tail}`, false)));
  expect(await pitches(".speed(2)")).toEqual([81, 79, 81]);
  expect(await pitches('.s("vibes").speed(.5)')).toEqual([57, 55, 57]);
  expect(await pitches('.s("sine").speed(2)')).toEqual([69, 67, 69]);
  expect(await pitches('.s("piano").speed(-1)')).toEqual([69, 67, 69]);
  await expect(pitches(".speed(0)")).rejects.toThrow();
  await expect(pitches(".speed(1.1)")).rejects.toThrow();
});

test("later help cannot retroactively change the assistance on a checked revision", () => {
  const book = freshBook();
  const r = current(book);
  for (const t of [r.mix, r.solo]) {
    t.draft = 'note("ab4 eb4 db4")';
    Object.assign(t, keepReading(t, [68, 63, 61]));
  }
  const first = r.mix.first;
  const baseline = melodyProgress(book)?.mix;
  const revise = () => {
    r.mix.draft = 'note("ab4 eb4 c4")';
    Object.assign(r.mix, keepReading(r.mix, [68, 63, 60]));
  };
  revise();
  r.mix.aids = ["isolated melody"];
  r.mix.help = true;
  const recovered = readBook({ getItem: () => JSON.stringify(book) });
  expect(melodyProgress(recovered)?.revisions).toMatchObject({ listening: 0, shown: 0 });
  revise();
  expect(melodyProgress(book)?.revisions).toMatchObject({ listening: 1, shown: 1 });
  expect(r.mix.first).toEqual(first);
  expect(melodyProgress(book)?.mix).toEqual(baseline);
  expect(r.mix.revisions).toBe(2);
  r.mix.revision = { text: r.mix.draft, pitches: [68, 63, 60] };
  expect(melodyProgress(book)?.revisions).toMatchObject({ untimed: 1 });
});

test("a failed device write can recover without hiding a concurrent draft", () => {
  const first = freshBook();
  const changed = freshBook();
  current(changed).mix.draft = 'note("ab4 eb4 c4")';
  let value: string | null = null;
  let blocked = true;
  const device = {
    getItem: () => value,
    setItem: (_: string, text: string) => {
      if (blocked) throw Error("full");
      value = text;
    },
  };
  expect(saveCurrentBook(changed, first, device)).toBe("storage");
  blocked = false;
  expect(saveCurrentBook(changed, first, device)).toBeNull();
  expect(saveCurrentBook(first, first, device)).toBe("conflict");
  expect(readBook(device)).toEqual(changed);
});
