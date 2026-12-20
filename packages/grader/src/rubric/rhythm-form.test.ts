import { beforeAll, expect, test } from "bun:test";
import { normalize } from "../normalize/nevent.ts";
import { initRealm } from "../runtime/realm.ts";
import { run } from "../testkit/run.ts";
import { CUSTOM_RULES } from "./rules.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

// Working score from a student’s J4.L03 attempt. A single shared chord
// pattern, a dominant instead of a minor in bar three and no melody track.
const first = `setcpm(176/4)
const A = "<[Bb^7 Gm7] [Cm7 F7] [Bb^7 G7] [Cm7 F7] [Fm7 Bb7] [Eb^7 Eo7] [Dm7 G7] [Cm7 F7]>"
const B = "<D7!2 G7!2 C7!2 F7!2>"
const A3 = "<[Bb^7 Gm7] [Cm7 F7] [Bb^7 G7] [Cm7 F7] [Fm7 Bb7] [Eb^7 Eo7] [Cm7 F7] Bb^7>"
const changes = arrange([8, chord(A)], [8, chord(A)], [8, chord(B)], [8, chord(A3)])
bass: changes.rootNotes(2).struct("x x").s("upright").gain(.65)
chords: changes.dict("lefthand").anchor("a4").voicing().struct("x ~ ~ x x ~ ~ ~").swingBy(1/3,4).s("rhodes").gain(.57)`;

async function read(code: string) {
  const ctx = { code, params: {}, meter: "4/4", key: { tonic: "Bb", mode: "major" }, bars: 32 } as const;
  const n = normalize(await run(code, { bars: ctx.bars }), ctx);
  const rule = CUSTOM_RULES["rhythm-form"];
  if (!rule) throw Error();
  return rule(n, ctx, {});
}
test("a shared chart can carry both parts without a third line or a particular kit", async () => {
  for (const code of [
    first,
    first.replace("x ~ ~ x x ~ ~ ~", "~ x ~ x").replace('"rhodes"', '"piano"'),
    first.replace("C7!2", "C9!2").replace('.dict("lefthand")', ""),
  ]) {
    expect(await read(code)).toMatchObject({ ok: true });
  }
});
test("find the first missing turn, bridge root or return in the actual player", async () => {
  for (const [code, track, bar] of [
    // The lefthand dictionary has no C9. A silent chord symbol cannot stand in for the notes.
    [first.replace("C7!2", "C9!2"), "chords", 21],
    [first.replace("bass: changes", "bass: chord(A)"), "bass", 17],
    [first.replace("G7!2", "Gm7!2"), "chords", 19],
    [first.replace("G7!2", "G^7!2"), "chords", 19],
    [first.replace("chord(A3)", "chord(A)"), "bass", 32],
    [first.replace("chord(A3)", "chord(B)"), "bass", 25],
    [first.replace("chord(A)], [8, chord(B)", "chord(A3)], [8, chord(B)"), "bass", 16],
    [first.replace("chords: changes", "chords: chord(B)"), "chords", 1],
    [first.replace("chords: changes", "chords: chord(A)"), "chords", 17],
  ] as const) {
    expect(await read(code)).toMatchObject({ ok: false, where: { track, bar } });
  }
});
