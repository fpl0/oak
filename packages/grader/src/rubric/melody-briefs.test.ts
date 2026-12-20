// Use the real normalizer here. The signature exercises need the spelling of the note that sounded,
// and quiet layers should disappear just as they do in a learner's submission.
import { beforeAll, describe, expect, test } from "bun:test";
import { normalize } from "../normalize/nevent.ts";
import { initRealm } from "../runtime/realm.ts";
import { run } from "../testkit/run.ts";
import { CUSTOM_RULES } from "./rules.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

async function check(
  fn: string,
  params: { track: string } & Record<string, unknown>,
  parts: string,
  failure?: RegExp,
) {
  const code = `setcpm(96/4)\n\n${parts}`;
  const bars = 8;
  const ctx = { code, params: {}, meter: "4/4", key: { tonic: "C", mode: "major" }, bars } as const;
  const n = normalize(await run(code, { bars }), ctx);
  const rule = CUSTOM_RULES[fn];
  if (!rule) throw new Error(`Missing rule ${fn}`);
  const row = rule(n, ctx, params);
  if (failure) {
    expect(row.ok).toBe(false);
    expect(row.detail).toMatch(failure);
    expect(row.where?.track).toBe(params.track);
    expect(row.where?.bar).toBeDefined();
  } else {
    expect(row).toMatchObject({ ok: true, value: 1, target: 1 });
  }
  return row;
}

describe("scale-line", () => {
  test("equivalent Strudel accidental spellings keep the correct written letter", async () => {
    const sharp = { track: "mel", key: "G major", signature: "F#" };
    const flat = { track: "mel", key: "F major", signature: "Bb" };
    await check("scale-line", sharp, 'mel: note("a3 fs3 d4")');
    await check("scale-line", flat, 'mel: note("d4 bf3 c4")');
    await check("scale-line", sharp, 'mel: note("a3 gf3 d4")', /write .f#/);
    await check("scale-line", flat, 'mel: note("d4 as3 c4")', /write .bb/);
  });

  test("a note name must be written, correctly spelled, and heard in the tune", async () => {
    const key = { track: "mel", key: "G major", signature: "F#" };
    await check("scale-line", key, 'mel: note("f#4 ~ g4 g4").s("piano")');
    await check("scale-line", key, 'mel: note("gb4 g4")', /write .f#/);
    await check("scale-line", key, 'mel: n("6 7").scale("G4:major")', /write .f#/);
    await check("scale-line", key, 'mel: note("g4 a4")\nvox: note("f#4")', /Work .f#/);
    await check("scale-line", key, 'mel: note("g4 a4 f#4").gain("1 1 .02")', /Work .f#/);
    const flat = { track: "mel", key: "F major", signature: "Bb" };
    await check("scale-line", flat, 'mel: note("bb3 a3")');
    await check("scale-line", flat, 'mel: note("a#3 a3")', /write .bb/);
  });

  test("pentatonic lines can use two notes, but need actual melodic movement", async () => {
    const key = { track: "gtr", key: "A minor pentatonic" };
    await check("scale-line", key, 'gtr: note("a2 ~ c3 a2")');
    await check("scale-line", key, 'gtr: note("a2 a3")\nbass: note("c2 d2")', /different note names/);
    await check("scale-line", key, 'gtr: note("[a2,c3] [a2,c3]")', /different note names/);
    const row = await check("scale-line", key, 'gtr: note("<[a2 c3] [b2 c3]>")', /bar 2.*B2/);
    expect(row.where?.bar).toBe(2);
  });

  test("the same tune returns over the song's second key, up or down", async () => {
    const key = { track: "mel", key: "C major", repeatIn: "F major", unitBars: 2 };
    const plan = (line: string, keys = "C4:major!2 F3:major!2") =>
      `mel: n("<${line}>").scale("<${keys}>").s("piano")`;
    await check("scale-line", key, plan("[0 2] [4 0]"));
    await check("scale-line", key, plan("[0 2] ~", "C4:major!2 F4:major!2"));
    await check("scale-line", key, plan("[0 2] [4 0]", "C4:major!2 F4:major!2 G4:major!4"));
    await check("scale-line", key, plan("[0 2] [4 0]", "C4:major F4:major"), /bar 2 to C major/);
    await check("scale-line", key, plan("[0 2] [4 0]", "C4:major!2 G4:major!2"), /bar 3 to F major/);
    await check("scale-line", key, plan("[0 2] [4 0] [0 2] [4 1]"), /same numbers/);
    await check("scale-line", key, plan("[0 2] [4 0] [0 ~ 2] [4 0]"), /rhythm/);
    await check("scale-line", key, plan("[0 2] [4 0] [0 2] 4"), /rhythm/);
    await check("scale-line", key, plan("0 7"), /different note names/);
    await check("scale-line", key, 'mel: note("<[c4 e4] c4 [f4 a4] f4>")', /scale/);
  });
});

describe("question-answer", () => {
  const phrase = (line: string, failure?: RegExp) =>
    check("question-answer", { track: "mel" }, `mel: note("<${line}>").s("piano")`, failure);

  test("independent rhythms and registers, all three open chord tones, rests and held endings", async () => {
    for (const ending of ["d4", "g4", "b4"]) await phrase(`[e4 g4] a4 g4 ${ending} [~ e5 ~ g5] a4 d4 [c4 ~]`);
    await phrase("[c4 e4] f4 d4@2 [c4 e4] a4 c4@2");
  });

  test("U07.CP grades the last note of the answer alone, whether C enters or rings into bar 8", async () => {
    const reply = (line: string, failure?: RegExp) =>
      check("question-answer", { track: "vox", endingOnly: true }, `vox: note("<~ ~ ~ ~ ${line}>")`, failure);
    await reply("d4 g4 c4@2");
    await reply("~ a4 b4 [~ c5]");
    await reply("~ ~ ~ c4", /Lead into/);
    await reply("c4 c5 c4 c5", /Lead into/);
    await reply("d4 g4 c4 ~", /into bar 8/);
    await reply("d4 g4 c4 d4", /home to degree/);
  });

  test("a matching final note alone cannot answer, and a later bar cannot stand in for bar 8", async () => {
    await phrase("c4", /open on degree/);
    await phrase("[e4 g4] a4 g4 d4 [e4 c5] a4 d4 c4", /first two/);
    await phrase("[e4 g4] a4 g4 d4 ~ [e4 g4] d4 c4", /Begin the answer/);
    await phrase("[e4 g4] a4 g4 d4 [e4 g4] a4 c4 ~", /into bar 8/);
    await phrase("[e4 g4] a4 g4 d4 [e4 g4] a4 d4 e4 c4", /home to degree/);
  });
});
