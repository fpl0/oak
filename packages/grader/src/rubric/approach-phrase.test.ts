import { beforeAll, expect, test } from "bun:test";
import { normalize } from "../normalize/nevent.ts";
import { initRealm } from "../runtime/realm.ts";
import { run } from "../testkit/run.ts";
import { CUSTOM_RULES } from "./rules.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

async function play(goal: "chromatic" | "five" | "visitor" | "walk-up" | "slide", lines: string) {
  const code = `setcpm(96/4)\n\n${lines}`;
  const ctx = {
    code,
    params: {},
    meter: "4/4",
    key: { tonic: goal === "slide" ? "Bb" : "C", mode: "major" },
    bars: 8,
  } as const;
  const n = normalize(await run(code, { bars: ctx.bars }), ctx);
  const rule = CUSTOM_RULES["approach-phrase"];
  if (!rule) throw Error("Missing approach-phrase");
  return { required: rule(n, ctx, { goal }), resolve: rule(n, ctx, { goal, land: true }) };
}
const tune = (changes: string, pattern: string) =>
  `chords: chord("<${changes}>").voicing().s("piano")\nmel: note("<${pattern}>").s("vibes")`;
const trio = (changes: string, bass: string) =>
  `chords: chord("<${changes}>").dict("lefthand").voicing().s("rhodes")\nbass: note("<${bass}>").s("upright")`;

test("the intro hears two distinct approaches, including the raised sixth and seventh of A melodic minor", async () => {
  for (const mel of ["e4 f#4 g#4 a4", "bb4 a4 c#5 d5", "g4 ab4 g4 gb4"]) {
    expect((await play("chromatic", `mel: note("${mel}")`)).required.ok).toBe(true);
  }
  for (const mel of ["f#4 c4 g#4 d4", "f#4 g4 gb5 g5", "f#4 g4 c#4 d5", "eb4 f4 g#4 f#4", "c#4 eb4 f4"]) {
    expect((await play("chromatic", `mel: note("${mel}")`)).required.ok).toBe(false);
  }
  const leaps = (await play("chromatic", 'mel: note("<c4 [f#4 c4 g#4 d4]>")')).required;
  expect(leaps.where?.bar).toBe(2);
  expect(leaps.where?.track).toBe("mel");
});

test("a full diminished seventh over its bass, resolving a half step up", async () => {
  const turn = (changes: string) =>
    `chords: chord("<${changes}>").voicing().s("organ")\nbass: chord("<${changes}>").rootNotes(2).s("upright")`;
  for (const changes of ["C C#o7 Dm7 G7", "C [C Gbo7] G7 C", "C G#o7 Am G", "Dm7 F G7 C#o7"]) {
    expect((await play("walk-up", turn(changes))).required.ok).toBe(true);
  }
  for (const changes of ["C C#o Dm7 G7", "C C#m7b5 Dm7 G7", "C C#o7 Em7 G7", "C [C@7 C#o7] Dm7 G7"]) {
    expect((await play("walk-up", turn(changes))).required.ok).toBe(false);
  }
  const hand = 'chords: note("<[e3,g3,bb3,c#4] [f3,a3,c4,d4]>").s("piano")';
  expect((await play("walk-up", `${hand}\nbass: note("<c#2 d2>")`)).required.ok).toBe(true);
  const falls = (await play("walk-up", `${hand}\nbass: note("<c#3 d2>")`)).required;
  expect(falls.ok).toBe(false);
  expect(falls.where?.track).toBe("bass");
});

test("F♯ over D, with freedom to breathe, anticipate or choose another landing", async () => {
  for (const [changes, mel] of [
    ["C Am D G", "e4 c5 gb4 g4"],
    ["C Am D7 G7", "e4 c5 [a4 ~ f#4 ~] g4"],
    ["C Am F [D7 G7]", "e4 c5 a4 [f#5 g5]"],
    ["G C Am D7", "g4 c4 e4 f#4"],
  ] as const) {
    const made = await play("five", tune(changes, mel));
    expect(made.required.ok).toBe(true);
    expect(made.resolve.ok).toBe(true);
  }
  const indirect = await play("five", tune("C Am D7 G7", "e4 c5 [f#4 a4] ~"));
  expect(indirect.required.ok).toBe(true);
  expect(indirect.resolve.ok).toBe(false);
  for (const mel of ["c5 f#4 f4 g4", "~ ~ f#4 ~", "c4 a4 f4 g4"]) {
    const made = await play("five", tune("C Am D7 G7", mel));
    expect(made.required.ok).toBe(false);
    expect(made.required.where?.track).toBe("mel");
  }
  const displaced = await play("five", tune("C Am D7 G7", "e4 f#4 f4 g4"));
  expect(displaced.required.where?.bar).toBe(3);
  expect(displaced.required.detail).toContain("F♯");
  expect((await play("five", tune("C Am D7 Gm", "c4 e4 f#4 g4"))).required.ok).toBe(false);
});

test("visitors carry their own notes and each has a different destination", async () => {
  for (const [chords, mel] of [
    ["C E7 Am G", "c5 ab4 a4 d5"],
    ["C A7 Dm G", "e4 c#4 d4 g4"],
    ["C C7 F G", "e4 bb4 a4 d5"],
    ["C E7 Am C7 F G", "g4 e4 a4 bb4 a4 d5"],
  ] as const) {
    const made = await play("visitor", tune(chords, mel));
    expect(made.required.ok).toBe(true);
    expect(made.resolve.ok).toBe(true);
  }
  for (const [chords, mel] of [
    ["C C F G", "e4 bb4 a4 d5"],
    ["C E7 Am G", "c4 g4 g#4 d5"],
    ["C A7 D G", "e4 c#4 d4 g4"],
    ["C C7 F G", "e4 g#4 a4 d5"],
  ] as const)
    expect((await play("visitor", tune(chords, mel))).required.ok).toBe(false);
  const muted = `${tune("C E7 Am G", "c5 g#4 a4 d5")}.gain(.01)`;
  expect((await play("visitor", muted)).required.where?.track).toBe("mel");
});

test("a rootless jazz voicing needs the right sounding bass, even on the way back to bar one", async () => {
  const keys = "Bb^7 G7 Cm7 B7";
  for (const [changes, bass] of [
    [keys, "bb1 g1 c2 b1"],
    ["Bb^7 G7 Cm7 Cb7", "[bb1 f2] g1 c2 [b1 f#2]"],
    ["Bb^7 Db7 Cm7 F7", "bb2 c#3 c3 f2"],
  ] as const)
    expect((await play("slide", trio(changes, bass))).required.ok).toBe(true);
  for (const bass of ["bb1 g1 c2 f1", "bb2 g1 c2 b1", "f1 g1 c2 b1", "bb1 g1 c2 ~"]) {
    const made = await play("slide", trio(keys, bass));
    expect(made.required.ok).toBe(false);
    expect(made.required.where?.track).toBe("bass");
  }
  const ghost = `chords: chord("<${keys}>").voicing().gain(0)\nbass: chord("<${keys}>").rootNotes(2).s("upright")`;
  expect((await play("slide", ghost)).required.where?.track).toBe("chords");
  expect((await play("slide", trio("Bb^7 Db^7 Cm7 F7", "bb1 db2 c2 f2"))).required.ok).toBe(false);
});
