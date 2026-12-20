import { expect, test } from "bun:test";
import { normalizedCode } from "../../../../content/validate/harness.ts";
import { RECORDINGS, scoreOf, type Voice } from "./catalog.ts";
import { beatPair, partOf } from "./check.ts";
import { changedMatches, nextListen, partProgress, suggestWholeLine } from "./progress.ts";

async function events(code: string) {
  const result = await normalizedCode(code, { bars: 1, meter: "4/4" });
  if (!result.ok) throw Error(result.error);
  return result.n.all;
}

async function compare(a: string, b: string, voice: Voice = "melody") {
  return partProgress(await events(`note("${a}")`), await events(`note("${b}")`), "4/4", voice);
}

test("track what changed on equal totals, including individual voices and repeated sounds", async () => {
  const melody = "c4 g4 c4 e4";
  const first = await compare(melody, "c4 a4 c4 e4");
  const second = await compare(melody, "c4 g4 d4 e4");
  expect(first.exact).toBe(second.exact);
  expect(changedMatches(first, second)).toEqual({ recovered: [1], lost: [1] });
  const chords = "[c4,c4,g4] [f4,a4]";
  const a = await compare(chords, "[g4,c4] [f4,a4]", "chords");
  const b = await compare(chords, "[c4,g4,c4] [f4,b4]", "chords");
  expect(changedMatches(a, b)).toEqual({ recovered: [1], lost: [1] });
  expect(changedMatches(b, b)).toEqual({ recovered: [], lost: [] });
});
test("a repaired start or release can change without a new exact pitch", async () => {
  const song = "c4 ~ d4@2";
  const first = await compare(song, "c4 f4 ~ ~");
  const second = await compare(song, "c4 ~ f4 ~");
  const third = await compare(song, "c4 ~ f4@2");
  expect(changedMatches(first, second)).toEqual({ recovered: [], lost: [] });
  expect(changedMatches(first, second, "startsFound")).toEqual({ recovered: [1], lost: [] });
  expect(changedMatches(second, third)).toEqual({ recovered: [], lost: [] });
  expect(changedMatches(second, third, "startsFound")).toEqual({ recovered: [], lost: [] });
  expect(changedMatches(second, third, "lengthsFound")).toEqual({ recovered: [1], lost: [] });
  expect(changedMatches(third, first, "lengthsFound")).toEqual({ recovered: [], lost: [1] });
});

test("prefer the phrase for dispersed misses on a clear rhythm, keep small repairs local", async () => {
  const p = await compare("c4 e4 d4 d4", "e4 f4 g4 d4");
  expect(p.differentBars).toBe(1);
  expect(suggestWholeLine(p)).toBe(false);
  expect(suggestWholeLine({ ...p, differentBars: 3 })).toBe(true);
  expect(suggestWholeLine({ ...p, differentBars: 3, total: 8 })).toBe(false);
  expect(suggestWholeLine({ ...p, differentBars: 3, extra: 3 })).toBe(false);
});
test("name both beats, even across a bar line", () => {
  expect(beatPair(4, "6/8")).toBe("Bar 3 · beats 1 and 2");
  expect(beatPair(7, "4/4")).toBe("Bar 2 beat 4 → bar 3 beat 1");
});
test("the first attack and register can be wrong while timing and direction are right", async () => {
  const octave = await compare("c4 e4 d4 d4", "c5 e5 d5 d5");
  expect(octave).toMatchObject({
    attacks: 4,
    total: 4,
    extra: 0,
    names: 4,
    exact: 0,
    holds: 4,
    directions: 3,
    moves: 3,
    displaced: true,
  });
  expect(nextListen(octave, "melody")).toContain("octave");
  const third = await compare("a2 b2 c3 d3", "c3 d3 eb3 f3", "bass");
  expect(third).toMatchObject({ exact: 0, directions: 3, displaced: true });
  expect(nextListen(third, "bass")).toContain("as a whole");
  expect(await compare("c4 e4 d4 d4", "d4 g4 d4 d4")).toMatchObject({
    exact: 2,
    directions: 3,
    displaced: false,
  });
});
test("missing and extra starts break adjacent melodic moves without shifting later credit", async () => {
  const skip = await compare("c4 d4 e4 f4", "c4 ~ e4 f4");
  expect(skip).toMatchObject({ attacks: 3, total: 4, exact: 3, holds: 3, directions: 1, moves: 3 });
  const added = await compare("c4 d4 e4 f4", "[c4 c4] d4 e4 f4");
  expect(added).toMatchObject({
    attacks: 4,
    total: 4,
    extra: 1,
    exact: 4,
    holds: 3,
    directions: 2,
    moves: 3,
  });
  expect(nextListen(added, "melody")).toContain("entrances");
});
test("a chord is one entrance and each voice can match once", async () => {
  expect(await compare("[g4,c4,c5]", "[c4,g4]", "chords")).toMatchObject({
    attacks: 1,
    total: 1,
    extra: 0,
    count: 3,
    exact: 2,
    names: 2,
    holds: 2,
  });
  const added = await compare("[g4,c4]", "[c4,g4,d4]", "chords");
  expect(added).toMatchObject({ attacks: 1, total: 1, extra: 0, count: 2, exact: 2, holds: 2, surplus: 1 });
  expect(nextListen(added, "chords")).toContain("extra voices");
});
test("a misplaced drum sound is distinct from a missing entrance", async () => {
  const beat = partProgress(
    await events('s("bd rim hh hh")'),
    await events('s("bd bd hh ~")'),
    "4/4",
    "drums",
  );
  expect(beat).toMatchObject({ attacks: 3, total: 4, extra: 0, count: 4, exact: 2 });
});
for (const r of RECORDINGS) {
  test(`${r.title} · no unexplained gaps in a fully matching part`, async () => {
    const result = await normalizedCode(scoreOf(r), { bars: r.bars, meter: r.meter });
    if (!result.ok) throw Error(result.error);
    for (const voice of Object.keys(r.parts) as Voice[]) {
      const line = partOf(result.n.all, voice);
      const p = partProgress(line, line, r.meter, voice);
      expect(p.attacks).toBe(p.total);
      expect(p.exact).toBe(line.length);
      expect(p.directions).toBe(p.moves);
      if (voice !== "drums") expect(p.holds).toBe(line.length);
      expect(p.extra + p.surplus).toBe(0);
    }
  });
}
