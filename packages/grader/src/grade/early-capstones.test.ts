import { beforeAll, expect, test } from "bun:test";
import { capstoneById } from "../../../../content/capstones.ts";
import { gradeCapstone, initRealm } from "../index.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

// Ask the public rubric about original performances. No saved songs, examples or grading keys.
async function check(id: "C2" | "C3" | "C4", code: string) {
  const c = capstoneById.get(id);
  if (!c?.brief) throw Error(`Missing brief for ${id}`);
  const { rubric, skills, version } = c.brief;
  const result = await gradeCapstone({
    exercise: {
      kind: "compose-brief",
      id: "qa",
      version,
      role: "capstone",
      prompt: "Synthetic performance",
      brief: "Play your own idea",
      code: { starter: "" },
      rubric,
      review: { tutor: "offer" },
      skills,
      hints: null,
      tests: [],
      soundingNotes: !!c.brief.soundingNotes,
    },
    response: { code },
    ctx: {
      exerciseGlobalId: `${id}/brief`,
      key: c.key ?? { tonic: "C", mode: "major" },
      meter: "4/4",
      bpm: 96,
      params: {},
      attemptNo: 1,
      firstAttempt: true,
      rung: 0,
      tutorHints: 0,
      extraReplays: 0,
      lint: { profile: "graded", unlocked: new Set(), allowPreview: false, meter: "4/4", key: c.key ?? null },
    },
  });
  expect(result.status).not.toBe("error");
  const rows = result.rubric?.filter((r) => r.required) ?? [];
  const row = (id: string) => rows.find((r) => r.ruleId === id);
  return {
    status: result.status,
    score: result.score,
    row,
    misses: rows.filter((r) => !r.ok).map((r) => r.ruleId),
  };
}

const arrange = (role: string, verse: string, chorus: string, a = 4, b = 4, repeat = false) => {
  const args = `[${a}, ${role}Verse], [${b}, ${role}Chorus]`;
  return [
    `const ${role}Verse = ${verse}`,
    `const ${role}Chorus = ${chorus}`,
    `${role}: arrange(${repeat ? `${args}, ${args}` : args})`,
  ].join("\n");
};
const chords = (names: string) => `chord("<${names}>").voicing().s("piano")`;
const mel = (notes: string) => `note("<${notes}>").s("sine")`;
const c4 = (prog = "Am F C G", turn = "Dm C E Am", n = 4) =>
  [
    "setcpm(79/4)",
    arrange("chords", chords(prog), chords(turn), n, 4),
    arrange("mel", mel("[e4 c5] [f4 c5]"), mel("[a4 b4] [f4 a4]"), n, 4),
  ].join("\n");
const c3 = (verse = "Dm F", chorus = "Dm F", tune = "[f4 c4]", chorusBars = 8) =>
  [
    "setcpm(77/4)",
    arrange("chords", chords(verse), chords(chorus), 8, chorusBars, true),
    arrange("mel", mel("[f4 c4]"), mel(tune), 8, chorusBars, true),
    arrange("bass", mel("d2 f2"), mel("d2 f2"), 8, chorusBars, true),
    arrange("drums", 's("bd cp")', 's("bd cp")', 8, chorusBars, true),
  ].join("\n");
const c2 = (
  loop = "Am F C G Am F",
  land = "F C",
  notes = "[a4 e5] [f4 c5] [c4 g4] [g4 d5] [a4 e5] [f4 c5] [f4 c5] [g4 c5]",
) => `setcpm(110/4)\nchords: ${chords(`${loop} ${land}`)}\nmel: ${mel(notes)}`;

test("C2 allows rotation and an alternate landing, but every heard part has to earn its own credit", async () => {
  const tune = c2();
  expect((await check("C2", tune)).status).toBe("pass");
  const mute = await check("C2", tune.replace('s("sine")', 's("<sine white!7>")'));
  expect(mute.misses).toContain("motif");
  const noise = await check("C2", tune.replace('s("piano")', 's("<white piano!7>")'));
  expect(noise.misses).toContain("schema");
});

test("C3 needs real bass, chords and kick, even where the code names pitches", async () => {
  const song = c3("Dm F", "C G", "[a4 f4]", 8);
  expect((await check("C3", song)).status).toBe("pass");
  expect((await check("C3", song.replaceAll('s("sine")', 's("white")'))).misses).toContain("parts");
  expect((await check("C3", song.replaceAll('s("piano")', 's("pink")'))).misses).toContain("parts");
  expect((await check("C3", song.replaceAll('s("bd cp")', 's("bd cp").speed(0)'))).misses).toContain(
    "groove-lock",
  );
});

test("C4 does not grade an unpitched, silent or retuned placeholder as written notes", async () => {
  const song = c4();
  expect((await check("C4", song)).status).toBe("pass");
  for (const sound of ['s("white")', 's("piano").speed(0)', 's("piano").speed(1.5)']) {
    const result = await check("C4", song.replaceAll('s("sine")', sound));
    expect(result.misses).toContain("ends-on-1");
  }
  expect((await check("C4", song.replaceAll('s("piano")', 's("piano").speed(0)'))).misses).toContain(
    "major-v",
  );
  // A sample one octave lower and an oscillator with an inert speed control still play the same scale degrees.
  for (const sound of ['s("sine").speed(0)', 's("piano").speed(0.5)']) {
    expect((await check("C4", song.replaceAll('s("sine")', sound))).status).toBe("pass");
  }
});

test("C3 the same harmony for more turns is not a second contrast axis", async () => {
  const same = await check("C3", c3(undefined, undefined, undefined, 12));
  expect(same.row("contrast")?.value).toBe(0);
  for (const length of [8, 12]) {
    const moved = await check("C3", c3(undefined, undefined, "[a4 f4]", length));
    expect(moved.misses).toEqual(["contrast"]);
    expect(moved.row("contrast")?.value).toBe(1);
    expect((await check("C3", c3(undefined, "F Dm", "[a4 f4]", length))).status).toBe("pass");
  }
});

test("C3 changes later in a bar also earn the harmony contrast", async () => {
  const reattack = await check("C3", c3("[Dm Dm] [F F]", "[Dm Dm] [F F]", "[a4 f4]", 8));
  expect(reattack.misses).toEqual(["contrast"]);
  const changed = await check("C3", c3("[Dm C] [F G]", "[Dm G] [F C]", "[a4 f4]", 8));
  expect(changed.status).toBe("pass");
});

test("C4 the verse keeps looping on a second turn, allowing holds and changes of voicing", async () => {
  const broken = await check("C4", c4("Am F C G Am Em F G", undefined, 8));
  expect(broken.misses).toEqual(["aeolian"]);
  expect(broken.row("aeolian")?.diag?.params.detail).toContain("6");
  expect(broken.score).toBeLessThan(1);
  expect((await check("C4", c4("Am F C G Am F C G", "E7 E7 Am7 Am7", 8))).status).toBe("pass");
  expect((await check("C4", c4("Am Am F F C C G G", undefined, 8))).status).toBe("pass");
});

test("C4 the first chorus has to arrive at the specified quality, even when a later chord ends correctly", async () => {
  const wrong = await check("C4", c4(undefined, "E A C Am"));
  expect(wrong.misses).toEqual(["major-v"]);
  expect(wrong.row("major-v")?.diag?.params.detail).toContain("Am");
  expect((await check("C4", c4(undefined, "E A E Am"))).status).toBe("pass");
  const voiced = c4().replace(chords("Dm C E Am"), mel("[b3,e4,gs4] [gs3,e4,b4] [e3,a3,c4] [a3,c4,e4]"));
  expect((await check("C4", voiced)).status).toBe("pass");
});

test("C2 and C4 can change between block chords and broken chords in separate bars", async () => {
  const mixed = c2().replace(
    chords("Am F C G Am F F C"),
    mel("[a3,c4,e4] [f3 a3 c4] [c4,e4,g4] [g3,b3,d4] [a3,c4,e4] [f3,a3,c4] [f3 a3 c4] [c4 e4 g4]"),
  );
  expect((await check("C2", mixed)).status).toBe("pass");
  expect((await check("C2", mixed.replace("[f3 a3 c4]", "[f3 ab3 c4]"))).misses).toContain("schema");
  const ending = c4().replace(chords("Dm C E Am"), mel("[b3 e4 gs4] [gs3 e4 b4] [e3 a3 c4] [a3 c4 e4]"));
  expect((await check("C4", ending)).status).toBe("pass");
  expect((await check("C4", ending.replace("[a3 c4 e4]", "[a3 cs4 e4]"))).misses).toContain("ends-on-1");
});

test("C3 a separate arpeggiated harmony still supplies the playing part, a busy melody alone does not", async () => {
  const song = c3("Dm F", "C G", "[a4 f4]").replace(chords("C G"), mel("[c3 e3 g3 e3] [g3 b3 d4 b3]"));
  expect((await check("C3", song)).status).toBe("pass");
  const noKeys = song
    .replace(mel("[c3 e3 g3 e3] [g3 b3 d4 b3]"), "silence")
    .replace(mel("[a4 f4]"), mel("[c4 e4 g4 e4] [g4 b4 d5 b4]"));
  expect((await check("C3", noKeys)).misses).toContain("parts");
});
