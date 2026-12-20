import { beforeAll, expect, test } from "bun:test";
import type { NEvent } from "@oak/content-kit";
import { evaluateForGrading, initRealm, normalize } from "@oak/grader";
import { lint } from "../../../content/validate/harness.ts";
import { countIn, counts } from "../listen/count-in.ts";
import { firstDifference, replyDifference } from "../listen/write/compare.ts";
import { studyKey, writingSong } from "../listen/write/phrase.ts";
import { replyPeriod } from "../listen/write/reply-length.ts";
import type { StarterSong } from "../studio/templates.ts";
import { type Contrast, contrasts, earCode, topics } from "./ear-examples.ts";
import { transferOf } from "./ear-transfer.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});
async function hear(song: StarterSong) {
  const { code, bars, meter, key } = song;
  const check = lint(code, { session: "U00.L01", meter, key, profile: "content", allowPreview: true });
  expect(check.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
  const result = await evaluateForGrading(code, { mode: "lesson", bars, meter, lint: null });
  if (!result.ok) throw Error(`${code} ${result.error.message}`);
  expect(result.truncated).toBe(false);
  return normalize(result, { meter }).all;
}
for (const topic of topics)
  test(`${topic} offers two new, playable writing problems, a real change and a repeatable answer`, async () => {
    const { band, study, start } = transferOf(topic);
    const empty = writingSong(band, study, study.starter);
    const intro: Contrast = contrasts[topic];
    expect(studyKey(band)).toEqual(empty.key);
    expect(empty.meter).toBe(intro.meter ?? "4/4");
    expect((await hear(empty)).filter((e) => e.gain > 0)).toEqual([]);
    const notes: NEvent[][] = [];
    for (const n of [0, 1, 2] as const) {
      const phrase = { ...empty, code: earCode(intro, n) };
      const plain = await hear(phrase);
      notes.push(plain);
      const counted = await hear(countIn(phrase, counts(phrase.meter)[0]?.join("+") ?? ""));
      expect(counted.filter((e) => e.onset[0] >= e.onset[1]).map((e) => [e.midi, e.s, e.gain])).toEqual(
        plain.map((e) => [e.midi, e.s, e.gain]),
      );
    }
    const seed = await hear(writingSong(band, study, start));
    expect(seed.length).toBeGreaterThan(0);
    notes.push(seed);
    for (const target of study.lines) {
      const song = writingSong(band, study, target);
      const answer = await hear(song);
      expect(answer.length).toBeGreaterThan(0);
      expect(answer.every((e) => e.gain > 0)).toBe(true);
      for (const heard of notes)
        expect(firstDifference(answer, heard, study.detail, song.meter)).not.toBeNull();
      notes.push(answer);
      const slow = await hear(writingSong(band, study, target, { slow: true }));
      expect(firstDifference(answer, slow, study.detail, song.meter)).toBeNull();
      expect(replyDifference(answer, seed, study.detail, song.meter)).not.toBeNull();
      const exchange = writingSong(band, study, target, { reply: start });
      const pair = await hear(exchange);
      const selection = counts(song.meter)[0]?.join("+") ?? "";
      const counted = await hear(countIn(exchange, selection));
      const sounded = counted
        .filter((e) => e.onset[0] >= e.onset[1])
        .map((e): NEvent => ({ ...e, onset: [e.onset[0] - e.onset[1], e.onset[1]] }));
      expect(sounded.length).toBe(pair.length);
      expect(counted.length).toBeGreaterThan(sounded.length);
      expect(firstDifference(pair, sounded, study.detail, song.meter)).toBeNull();
      expect(pair.length).toBe(answer.length + seed.length);
    }
  });

test("the reply answers the ending the learner actually heard in the available bar", () => {
  const settled = transferOf("U03", 0);
  const open = transferOf("U03", 1);
  expect(settled.band.bars).toBe(1);
  expect(settled.study.lines[0]).toContain("g4 c4");
  expect(settled.study.reply).toContain("sounds unfinished");
  expect(open.study.lines[1]).toContain("g4 e4");
  expect(open.study.reply).toContain("reply settle on C");
});

test("reply length keeps the second ending, rests and changing accents", async () => {
  const { band, study } = transferOf("U03");
  const line = 'mel: note("<[e4 d4 g4 a4] [g4 ~ d4 c4]>").s("vibes")';
  const probe = async (str: string) =>
    replyPeriod(await hear({ ...writingSong(band, study, str), bars: 16 }), 1);
  expect(await probe(line)).toBe(2);
  expect(await probe('note("<c4 ~ ~ e4>")')).toBe(4);
  expect(await probe('note("a3").gain("<.6 .8>")')).toBe(2);
  expect(await probe('note("e4").slow(3)')).toBe(3);
  expect(await probe('note("d4").slow(9)')).toBeNull();
  const exchange = writingSong(band, study, study.lines[0] ?? "", { reply: line, replyBars: 2 });
  expect(exchange.bars).toBe(3);
  const notes = await hear(exchange);
  expect(notes.slice(-3).map((e) => e.midi)).toEqual([67, 62, 60]);
  expect(notes.at(-1)?.onset).toEqual([11, 4]);
});
