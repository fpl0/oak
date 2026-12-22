// Check what the learner actually hears before writing a line. Each controlled pair should
// change the musical feature under discussion without introducing a second listening shortcut.
import { expect, test } from "bun:test";
import { evalHeadless, type HeadlessEvent } from "@oak/grader/testing";
import { loadLessons } from "../lib/load.bun.ts";
import { grade } from "./harness.ts";

const { lessons } = await loadLessons();

function step(lesson: string, id: string) {
  const s = lessons.find((l) => l.def.id === lesson)?.def.steps.find((s) => s.id === id);
  if (!s?.exercise) throw new Error(`${lesson} ${id}`);
  return { ...s, exercise: s.exercise };
}

type Events = HeadlessEvent[];
const line = (e: Events, t: string) => e.filter((n) => n.track === t);
const starts = (e: Events, t: string) => [...new Set(line(e, t).map((n) => n.onset))];
const notes = (e: Events, t: string, bar?: number) =>
  line(e, t).flatMap((n) =>
    n.midi !== null && (bar === undefined || Math.floor(n.onset) === bar) ? [n.midi] : [],
  );
const shape = (e: Events, skip?: string) =>
  e
    .filter((n) => n.track !== skip)
    .map((n) => [n.track, n.begin, n.end, n.s, n.midi, n.value.gain, n.value.cutoff]);
const bars = [0, 1, 2, 3];

async function clip({ code, bars }: { code?: string | undefined; bars?: number | undefined }) {
  if (!code || !bars) throw Error("Missing audio or length");
  return (await evalHeadless(code, bars)).events;
}
function listen(lesson: string, index = 0, id = "S1") {
  const e = step(lesson, id).exercise;
  if (e.kind !== "listen" || !e.items[index]) throw Error(e.id);
  return clip(e.items[index]);
}
async function pair(lesson: string, id: string, correct: string) {
  const e = step(lesson, id).exercise;
  if (e.kind !== "identify" || e.answer.ui !== "choice" || e.answer.layout !== "audio-cards")
    throw Error(e.id);
  expect(e.correct).toEqual({ choice: [correct] });
  const [a, b] = e.answer.options;
  if (!a || !b) throw Error(e.id);
  expect(a.audioBars).toEqual(b.audioBars);
  return [
    await clip({ code: a.audio, bars: a.audioBars }),
    await clip({ code: b.audio, bars: b.audioBars }),
  ] as const;
}

test("the middle-unit openings ask for a sound from memory before showing code, except the blind dictation", () => {
  for (const id of "U05.L02 U05.L05 U05.L07 U06.L03 U06.L04 U06.L09 U06.L12 U07.L03 U07.L06 U07.L07 U08.L03 U08.L04 U08.L06 U08.L05 U09.L01 U09.L02 U09.L04 U09.L06".split(
    " ",
  )) {
    const { exercise: e, ui } = step(id, "S1");
    if (e.kind !== "listen") throw Error(id);
    if (id === "U06.L09") {
      expect(Object.values(ui.panels).some(Boolean)).toBeFalse();
      continue;
    }
    expect(e.recallCue?.length ?? 0).toBeGreaterThan(0);
  }
});

test("inversions move one G by an octave and preserve tune, volume, timing and every other chord", async () => {
  const a = await listen("U05.L05"),
    b = await listen("U05.L05", 1);
  expect(shape(a, "chords")).toEqual(shape(b, "chords"));
  const chords = (events: Events) => line(events, "chords").map((n) => [n.begin, n.end, n.s, n.value.gain]);
  expect(chords(a)).toEqual(chords(b));
  for (const bar of [0, 2, 3]) expect(notes(a, "chords", bar)).toEqual(notes(b, "chords", bar));
  expect(notes(a, "chords", 1)).toEqual([59, 62, 67]);
  expect(notes(b, "chords", 1)).toEqual([55, 59, 62]);
  const task = step("U05.L05", "S2");
  expect(task.title).not.toContain("E at the bottom");
  expect(task.exercise.prompt).not.toContain("E, G and C");
});

test("voice leading transfers to G with the same bass, triads and initial register in both cards", async () => {
  const [a, b] = await pair("U05.L07", "S2", "smooth");
  expect(shape(a, "chords")).toEqual(shape(b, "chords"));
  const top = (events: Events) => bars.map((i) => Math.max(...notes(events, "chords", i)));
  expect(top(a)).toEqual([62, 64, 62, 62]);
  expect(top(b)).toEqual([62, 67, 69, 62]);
  for (const bar of bars) {
    const pcs = (events: Events) =>
      notes(events, "chords", bar)
        .map((n) => n % 12)
        .sort();
    expect(pcs(a)).toEqual(pcs(b));
  }
});

test("the leading tone on V and both authentic cadences agree with their pitch predictions", async () => {
  const phrase = step("U06.L03", "S2").exercise;
  const endings = step("U06.L04", "S3").exercise;
  if (phrase.kind !== "predict" || endings.kind !== "run-investigate") throw Error("Missing prediction");
  const e = await clip(phrase);
  expect(
    line(e, "mel")
      .filter((n) => Number.isInteger(n.onset))
      .map((n) => n.midi),
  ).toEqual([67, 69, 71, 72]);
  expect(notes(e, "chords", 2)).toEqual([55, 59, 62]);
  const cadences = await clip({ code: endings.code.starter, bars: 4 });
  expect(
    [1, 3].map(
      (bar) => Math.max(...notes(cadences, "mel", bar)) - Math.min(...notes(cadences, "chords", bar)),
    ),
  ).toEqual([12, 16]);
});

test("comping comparison keeps the band and two attacks a bar, moving just the piano", async () => {
  const [a, b] = await pair("U06.L12", "S5", "two-and-four");
  expect(shape(a, "chords")).toEqual(shape(b, "chords"));
  expect(notes(a, "chords")).toEqual(notes(b, "chords"));
  expect(starts(a, "chords")).toEqual(bars.flatMap((i) => [i, i + 0.5]));
  expect(starts(b, "chords")).toEqual(bars.flatMap((i) => [i + 0.25, i + 0.75]));
  expect(starts(b, "chords")).toEqual(b.filter((e) => e.s === "sd").map((e) => e.onset));
});

test("three hidden dictations preserve the exact line and register used to teach n() after the attempt", async () => {
  for (const [lesson, id, track, expected] of [
    ["U06.L09", "S3", "bass", [36, 43, 45, 40]],
    ["U07.L03", "S6", "mel", [67, 64, 62, 59, 60]],
    ["U08.L05", "S2", "bass", [36, 31, 29, 36, 33, 40, 31, 38]],
  ] as const) {
    const e = step(lesson, id).exercise;
    if (e.kind !== "dictation" || e.stimulus.src !== "code") throw Error(e.id);
    expect(e.stimulus.showCode).toBeFalse();
    expect(notes(await clip(e.stimulus), track)).toEqual([...expected]);
  }
});

test("a one-beat question followed by rests and the two answers on the Rhodes leave room to breathe", async () => {
  const q = step("U07.L06", "S2").exercise;
  if (q.kind !== "predict") throw Error(q.id);
  const end = line(await clip(q), "mel").at(-1);
  expect([end?.midi, end?.begin, end?.end]).toEqual([62, "3", "13/4"]);
  expect(q.prompt).not.toContain("degree 2");
  const duo = await listen("U07.L07");
  expect(starts(duo, "mel")).toEqual([0, 0.25, 0.5, 2, 2.25, 2.5]);
  expect(starts(duo, "vox")).toEqual([1, 1.5, 3, 3.5]);
  expect(notes(duo, "vox")).toEqual([67, 62, 65, 60]);
});

test("approaches use the next octave and close the loop, while the kick comparison moves only the middle hit", async () => {
  const approaches = notes(await listen("U08.L03", 1), "bass");
  const distances = approaches.flatMap((note, i) =>
    i % 3 === 2 ? [Number(approaches[(i + 1) % approaches.length]) - note] : [],
  );
  expect(distances).toEqual([-2, 1, 1, 1]);
  const a = await listen("U08.L04"),
    b = await listen("U08.L04", 1);
  expect(shape(a, "bass")).toEqual(shape(b, "bass"));
  expect(notes(a, "bass")).toEqual(notes(b, "bass"));
  expect(starts(a, "bass")).toEqual(bars.flatMap((i) => [i, i + 0.25, i + 0.75]));
  expect(starts(b, "bass")).toEqual(bars.flatMap((i) => [i, i + 0.375, i + 0.75]));
  expect(starts(b, "bass")).toEqual(starts(b, "kick"));
});

test("the clipped beat-2 bass ends exactly on the kick on beat 3", async () => {
  const [long, short] = await pair("U08.L06", "S2", "short");
  expect(shape(long)).toEqual(shape(short));
  const held = line(long, "bass")[0],
    cut = line(short, "bass")[0];
  expect([held?.begin, held?.end, held?.value.clip]).toEqual(["1/4", "3/4", undefined]);
  expect([cut?.begin, cut?.end, cut?.value.clip]).toEqual(["1/4", "3/4", 0.5]);
  expect(starts(short, "kick")[1]).toBe(0.25 + 0.5 * 0.5);
});

test("the hidden section change has to be heard before the new arrange() example cues a different bar", async () => {
  const e = step("U09.L01", "S6").exercise;
  if (e.kind !== "identify" || e.stimulus.src !== "code") throw Error(e.id);
  expect(e.prompt).not.toMatch(/eight|halfway|\b[89]\b/);
  expect(e.stimulus.showCode).toBeFalse();
  const r = await clip(e.stimulus);
  expect([0, 4, 8].map((i) => [notes(r, "mel", i)[0], notes(r, "bass", i)[0]])).toEqual([
    [60, 36],
    [60, 36],
    [69, 41],
  ]);
  expect(e.correct).toEqual({ number: 9 });
  const song = await listen("U09.L02", 1);
  expect(starts(song, "perc")).toEqual([4, 5, 6, 7, 12, 13, 14, 15].flatMap((b) => [b + 0.25, b + 0.75]));
});

test("only the chorus bass rhythm changes the energy after the build", async () => {
  const [a, b] = await pair("U09.L04", "S5", "lift");
  expect(shape(a, "bass")).toEqual(shape(b, "bass"));
  expect(shape(a.filter((e) => e.onset < 8))).toEqual(shape(b.filter((e) => e.onset < 8)));
  for (const i of [8, 9, 10, 11]) {
    const root = notes(b, "bass", i);
    expect(root).toHaveLength(1);
    expect(notes(a, "bass", i)).toEqual(Array(4).fill(root[0]));
  }
});

test("both fades start with the same bar and keep rhythm, gain and density while only A repeats", async () => {
  const [a, b] = await pair("U09.L06", "S6", "loop");
  expect(shape(a.filter((e) => e.onset < 5))).toEqual(shape(b.filter((e) => e.onset < 5)));
  const rhythm = (events: Events) => events.map((e) => [e.track, e.begin, e.end, e.s, e.value.gain]);
  expect(rhythm(a)).toEqual(rhythm(b));
  const figures = (events: Events) => [4, 5, 6, 7].map((i) => notes(events, "mel", i).join(" "));
  expect(new Set(figures(a)).size).toBe(1);
  expect(new Set(figures(b)).size).toBe(4);
});

async function prediction(lesson: string, id = "S2") {
  const e = step(lesson, id).exercise;
  if (e.kind !== "predict") throw Error(e.id);
  return clip(e);
}

test("all late-core listening starts by ear, and dictation sources remain hidden after playback", () => {
  const hidden: string[] = [];
  for (const { def: l } of lessons) {
    if (!/^U1[0-7]\./.test(l.id)) continue;
    for (const s of l.steps) {
      const e = s.exercise;
      if (e?.kind !== "listen") continue;
      if (!Object.values(s.ui.panels).some(Boolean)) {
        hidden.push(`${l.id}.${s.id}`);
        continue;
      }
      expect([l.id, s.id, Boolean(e.recallCue?.trim())]).toEqual([l.id, s.id, true]);
    }
  }
  expect(hidden.sort()).toEqual(["U10.L09.S1", "U15.L06.S1", "U17.L04.S1", "U17.L04.S4"]);
});

test("natural and harmonic minor resolve to the same A4 and differ by a single raised G in each upper part", async () => {
  const a = await listen("U10.L06"),
    b = await listen("U10.L06", 1),
    both = await prediction("U10.L06");
  expect(notes(a, "mel").slice(-2)).toEqual([67, 69]);
  expect(notes(b, "mel").slice(-2)).toEqual([68, 69]);
  expect(shape(a.map((n) => (n.midi === 67 || n.midi === 55 ? { ...n, midi: n.midi + 1 } : n)))).toEqual(
    shape(b),
  );
  for (const t of ["bass", "chords", "mel"]) expect(notes(both, t)).toEqual([...notes(a, t), ...notes(b, t)]);
  expect(notes(await prediction("U11.L02"), "gtr")).toEqual([57, 60, 62, 64, 67]);
});

test("the guide line and left-hand chords can each be heard against an unchanged backing", async () => {
  const band = await listen("U12.L05"),
    withGuide = await listen("U12.L05", 1);
  expect(shape(band)).toEqual(shape(withGuide, "mel"));
  expect(notes(withGuide, "mel")).toEqual([77, 77, 76, 76, 74, 74, 72, 72]);
  const defaultHand = await listen("U12.L06"),
    left = await listen("U12.L06", 1);
  expect(shape(defaultHand, "chords")).toEqual(shape(left, "chords"));
  expect(starts(defaultHand, "chords")).toEqual(starts(left, "chords"));
  expect(notes(left, "chords", 0).slice(0, 4)).toEqual([60, 64, 65, 69]);
  expect(notes(left, "chords", 1).slice(0, 4)).toEqual([59, 64, 65, 69]);
});

test("the pickup fills the same bar as two half notes and waits with the chords for bar 1", async () => {
  const ex = step("U07.L08", "S4").exercise;
  if (ex.kind !== "code-modify") throw Error(ex.id);
  const code = ex.reference.solutions[0];
  if (!code) throw Error(ex.id);
  const lead = await clip({ code, bars: 5 });
  const bare = await clip({ code: code.replace("[~ ~ 2 3]", "[2 3]"), bars: 5 });
  expect(starts(lead, "chords")).toEqual([1, 2, 3, 4]);
  expect(starts(lead, "mel").slice(0, 3)).toEqual([0.5, 0.75, 1]);
  expect(starts(bare, "mel").slice(0, 3)).toEqual([0, 0.5, 1]);
  expect(shape(lead.filter((n) => n.onset >= 1))).toEqual(shape(bare.filter((n) => n.onset >= 1)));
});

test("the ties on the page each cross a bar as one sound and leave room for the following attack", async () => {
  for (const [id, midi, begin, end] of [
    ["S5", 64, "3/4", "5/4"],
    ["S7", 67, "7/8", "3/2"],
  ] as const) {
    const example = step("U13.L03", id).example;
    if (!example) throw Error(id);
    const melody = line(await clip(example), "mel");
    const i = melody.findIndex((e) => e.begin === begin && e.midi === midi);
    expect(melody[i]?.end).toBe(end);
    expect(melody[i + 1]?.begin).toBe(end);
    if (id === "S5") expect(melody[i + 1]?.midi).toBe(midi);
  }
});

test("the learner's snare edit accents three pairs at exactly the same six-eighth bar length", async () => {
  const source = step("U13.L04", "S4").example;
  if (!source) throw Error("missing accents");
  expect(source.code).toContain("setcpm(60/2)");
  const compound = await clip(source),
    triple = await clip({ ...source, code: source.code.replace("~ ~ ~ sd ~ ~", "~ ~ sd ~ sd ~") });
  expect(shape(compound, "snare")).toEqual(shape(triple, "snare"));
  expect(starts(compound, "hats")).toHaveLength(6 * 4);
  expect(starts(compound, "snare")).toEqual([0.5, 1.5, 2.5, 3.5]);
  expect(starts(triple, "snare").map((x) => Math.round(x * 6))).toEqual([2, 4, 8, 10, 14, 16, 20, 22]);
});

test("a new kick in bar two of 6/8 survives the rewrite to 12/8 at the same clock time", async () => {
  const twelve = step("U13.L04", "S6").exercise;
  if (twelve.kind !== "code-modify") throw Error("missing rewrite");
  const lesson = lessons.find((l) => l.def.id === "U13.L04");
  expect(lesson?.def.meter).toBe("6/8");
  expect(twelve.meter).toBe("12/8");
  const kick = lesson?.mdxSource?.match(/`(s\("<[^"]+>"\))`/)?.[1];
  if (!kick) throw Error("Missing two-bar kick pattern in 6/8");
  const original = await evalHeadless(`setcpm(60/2)\nkick: ${kick}`, 2);
  const code = twelve.reference.solutions[0];
  if (!code) throw Error(twelve.id);
  const played = await evalHeadless(code, 1);
  expect(played.cps).toBe(0.25);
  expect(starts(played.events, "kick").map((x) => x / played.cps)).toEqual(
    starts(original.events, "kick").map((x) => x / original.cps),
  );
  const slots = (t: string) => starts(played.events, t).map((x) => (x / played.cps) * 3);
  expect(slots("kick")).toEqual([0, 5, 6, 8]);
  expect(slots("snare")).toEqual([3, 9]);
  expect(slots("hats")).toEqual(Array.from({ length: 12 }, (_, i) => i));
});

test("the ballad rewards hats grouped in threes, while the snare alone still meets the brief", async () => {
  const lesson = lessons.find((l) => l.def.id === "U13.L04");
  const ex = step("U13.L04", "S8").exercise;
  const accent = lesson?.mdxSource?.match(/`(\.velocity\("[^"]+"\))`/)?.[1];
  if (!lesson || ex.kind !== "code-make" || !accent) throw Error("Missing 6/8 ballad or hat example");
  for (const [control, grouped] of [
    [accent, true],
    ['.velocity("[1 .4]*3")', false],
    [".velocity(.4)", false],
  ] as const) {
    const code = `${ex.code.starter.replace('s("hh*6")', `s("hh*6")${control}`)}\nsnare: s("~ ~ ~ sd ~ ~")`;
    const result = await grade(
      ex,
      { name: control, response: { code }, expect: "pass" },
      lesson.def,
      "U13.L04",
    );
    expect(result.passed).toBeTrue();
    expect(result.rubric?.find((r) => r.ruleId === "hats-in-threes")).toMatchObject({
      required: false,
      ok: grouped,
    });
  }
});

test("the Studio change from 6/8 to 3/4 regroups the bass under the same six notes in two seconds", async () => {
  const prose = lessons.find((l) => l.def.id === "U13.L04")?.mdxSource?.split('<Step id="S8">')[1];
  const ex = step("U13.L04", "S8").exercise;
  if (!prose || ex.kind !== "code-make") throw Error("Missing 6/8 ballad");
  const tempos = prose.match(/setcpm\([\d/]+\)/g);
  const bass = prose.match(/\.struct\("[^"]+"\)/g);
  const play = async (i: number) => {
    const tempo = tempos?.[i];
    const rhythm = bass?.[i];
    if (!tempo || !rhythm) throw Error("Missing tempo or bass rhythm");
    const score = ex.code.starter
      .split("\n")
      .filter((line) => /^(const changes|bass:)/.test(line))
      .join("\n")
      .replace(/\.struct\("[^"]+"\)/, rhythm);
    return evalHeadless(`${tempo}\n${score}\nmel: n("5 4 2 0 2 4").scale("C4:major").s("piano")`, 1);
  };
  const two = await play(0);
  const three = await play(1);
  expect([two.cps, three.cps]).toEqual([0.5, 0.5]);
  expect(notes(two.events, "mel")).toHaveLength(6);
  expect(shape(two.events, "bass")).toEqual(shape(three.events, "bass"));
  expect(starts(two.events, "bass")).toEqual([0, 0.5]);
  expect(starts(three.events, "bass")).toEqual([0, 1 / 3, 2 / 3]);
});

test("both 12/8 passes line up with the answer grid and the short Strudel pattern taught after it", async () => {
  const ex = step("U13.L06", "S6").exercise;
  if (ex.kind !== "identify" || ex.answer.ui !== "grid" || ex.stimulus.src !== "code") throw Error(ex.id);
  expect(ex.meter).toBe("12/8");
  expect(ex.answer).toMatchObject({ rows: ["kick", "snare"], stepsPerBar: 12, bars: 1 });
  const band = await clip(ex.stimulus);
  const written = await clip({ code: 'kick: s("[bd ~ bd] ~ [bd ~ bd] ~")', bars: 2 });
  expect(starts(band, "kick")).toEqual(starts(written, "kick"));
  for (const i of [0, 1]) {
    const cells = ex.answer.rows.flatMap((t) =>
      starts(band, t)
        .filter((x) => Math.floor(x) === i)
        .map((x) => `${t}:${Math.round((x - i) * 12)}`),
    );
    expect(ex.correct).toEqual({ choice: cells });
  }
});

test("the same drum phrase in even, swung and triplet subdivisions keeps kick and bass together", async () => {
  const positions = (e: Events, t: string) =>
    starts(e, t)
      .filter((x) => x < 1)
      .map((x) => Math.round(x * 24));
  for (const [index, offsets] of [
    [0, [0, 3]],
    [1, [0, 4]],
    [2, [0, 2, 4]],
  ] as const) {
    const e = await listen("U13.L06", index);
    expect(positions(e, "hats")).toEqual(bars.flatMap((b) => offsets.map((x) => b * 6 + x)));
    expect(positions(e, "kick")).toEqual([0, index === 0 ? 9 : 10, 18]);
    expect(positions(e, "kick")).toEqual(positions(e, "bass"));
    expect(positions(e, "snare")).toEqual([6, 18]);
  }
});

test("a common tone carries the Mixolydian riff through D and F, and the six modes turn on their third", async () => {
  const a = await listen("U14.L02"),
    b = await listen("U14.L02", 1);
  expect(shape(line(a, "gtr"))).toEqual(shape(line(b, "gtr")));
  expect(new Set(notes(b, "gtr", 1))).toEqual(new Set([69, 81]));
  const pcs = (e: Events) => new Set(e.flatMap((n) => (n.midi === null ? [] : [n.midi % 12])));
  expect(pcs(a)).toEqual(new Set([7, 9, 11, 0, 2, 4, 6]));
  expect(pcs(b)).toEqual(new Set([7, 9, 11, 0, 2, 4, 5]));
  expect(notes(a, "bass", 1)[0]).toBe(38);
  expect(notes(b, "bass", 1)[0]).toBe(41);
  const modes = await listen("U14.L06");
  expect(Array.from({ length: 6 }, (_, i) => notes(modes, "gtr", i)[1])).toEqual([66, 66, 66, 65, 65, 65]);
});

test("the four chromatic spellings sound on five attacks, with F♯ repeated and B♭ falling to A", async () => {
  const a = await listen("U15.L01"),
    b = await listen("U15.L01", 1);
  const x = notes(a, "mel"),
    y = notes(b, "mel");
  expect(starts(a, "mel")).toEqual(starts(b, "mel"));
  expect(y.flatMap((m, i) => (m !== x[i] ? [m] : []))).toEqual([66, 68, 61, 66, 70]);
  expect(y[y.indexOf(70) + 1]).toBe(69);
});

test("borrowing can support the very same notes or shift the guitarist's third by a semitone", async () => {
  const a = await listen("U16.L02"),
    b = await listen("U16.L02", 1);
  expect(shape(line(a, "mel"))).toEqual(shape(line(b, "mel")));
  expect(notes(a, "bass", 1)[0]).toEqual(notes(a, "bass", 2)[0]);
  expect(notes(b, "bass", 1)[0]).not.toEqual(notes(b, "bass", 2)[0]);
  for (const [id, pitches] of [
    ["U16.L03", [[71, 70]]],
    [
      "U16.L04",
      [
        [77, 78],
        [77, 78],
        [72, 73],
      ],
    ],
  ] as const) {
    const x = notes(await listen(id), "mel"),
      y = notes(await listen(id, 1), "mel");
    expect(x.flatMap((p, i) => (p === y[i] ? [] : [[p, y[i]]]))).toEqual(pitches.map(([a, b]) => [a, b]));
  }
});

test("Aura Lee holds C over both borrowed chords and the triad prediction requires spelling by ear or memory", async () => {
  const a = await listen("U16.L05"),
    b = await listen("U16.L05", 1);
  expect(shape(line(a, "mel"))).toEqual(shape(line(b, "mel")));
  expect(notes(b, "mel", 3)).toEqual([72]);
  expect(notes(b, "bass", 3)).toEqual([44, 46]);
  const e = step("U16.L05", "S2").exercise;
  if (e.kind !== "predict" || e.mode !== "choose") throw Error(e.id);
  expect(e.choices?.map((c) => c.label)).toEqual(["B♭ major", "A♭ major", "F minor"]);
  const c = await prediction("U16.L05");
  expect([0, 1, 2].map((i) => notes(c, "chords", i).some((m) => m % 12 === 2))).toEqual([true, false, false]);
  expect(notes(c, "mel")).toEqual(Array(9).fill(74));
});

test("tonicization and modulation share eight bars including D7–G, then resolve in different keys", async () => {
  const back = await listen("U17.L01"),
    stay = await listen("U17.L01", 1);
  const verse = step("U17.L01", "S3").example;
  if (!verse) throw Error("missing shared verse");
  const source = await clip(verse);
  for (const e of [back, stay]) {
    expect(shape(e.filter((n) => n.onset < 8))).toEqual(shape(source));
    expect(notes(e, "mel", 6)).toEqual([62, 66, 62]);
  }
  expect(starts(back, "mel")).toEqual(starts(stay, "mel"));
  expect(notes(back, "mel").slice(-2)).toEqual([71, 72]);
  expect(notes(stay, "mel").slice(-2)).toEqual([66, 67]);
  expect(notes(back, "bass").slice(-2)).toEqual([43, 36]);
  expect(notes(stay, "bass").slice(-2)).toEqual([38, 43]);
});

test("the 13-bar song's lifted chorus sounds exactly the same in the eight-bar piano prediction", async () => {
  const song = await listen("U17.L02"),
    excerpt = await prediction("U17.L02");
  expect(notes(song, "mel", 12)).toEqual([74]);
  for (const i of bars) {
    const first = notes(excerpt, "mel", i),
      second = notes(excerpt, "mel", i + 4);
    expect(first).toEqual(notes(song, "mel", i + 4));
    expect(second).toEqual(notes(song, "mel", i + 8));
    expect(second).toEqual(first.map((n) => n + 2));
  }
  expect([notes(excerpt, "mel", 0)[0], notes(excerpt, "mel", 4)[0]]).toEqual([67, 69]);
});

test("blind sources in U17 leave the change location to the ear, then sound the transcribed parts exactly", async () => {
  const prose = await Bun.file(new URL("../core/U17/L04/lesson.mdx", import.meta.url)).text();
  const paragraph = (s: string) => prose.split(`<Step id="${s}">`)[1]?.split("</Step>")[0] ?? "";
  for (const [listenId, dictationId, track] of [
    ["S1", "S3", "mel"],
    ["S4", "S5", "bass"],
  ] as const) {
    const invitation = step("U17.L04", listenId).exercise,
      dx = step("U17.L04", dictationId).exercise;
    if (invitation.kind !== "listen" || dx.kind !== "dictation" || dx.stimulus.src !== "code")
      throw Error(dx.id);
    expect(paragraph(listenId)).not.toBeEmpty();
    const hints = [paragraph(listenId), invitation.prompt, ...invitation.items.map((i) => i.caption)].join(
      " ",
    );
    expect(hints).not.toMatch(/halfway|in the middle|bar [35]/i);
    if (track === "bass") expect(dx.prompt).not.toMatch(/bar 3|bars 1 and 2|half step/i);
    const heard = await listen("U17.L04", 0, listenId);
    expect(shape(heard)).toEqual(shape(await clip(dx.stimulus)));
    const ref = await clip({ code: dx.reference.solutions[0], bars: dx.reference.bars });
    expect(notes(heard, track)).toEqual(notes(ref, track));
    expect(starts(heard, track)).toEqual(starts(ref, track));
    if (track === "bass") expect(notes(ref, track)).toEqual([39, 44, 37, 40, 45, 38, 47, 40, 45]);
    else
      for (const i of bars) expect(notes(ref, track, i + 4)).toEqual(notes(ref, track, i).map((n) => n + 2));
  }
});

test("U09.L04 S4 keeps chordsBuild flat so it does not spoil saw.range().slow() above the hats blank", () => {
  const ex = step("U09.L04", "S4").exercise;
  if (ex.kind !== "code-modify") throw Error(ex.id);
  expect(ex.code.starter).toContain(
    'chordsBuild = chord("<C Dm F Dm>").dict("triads").anchor("c4").voicing().gain(.7)',
  );
  expect(ex.code.starter).not.toMatch(/chordsBuild[^\n]*saw\.range/);
});

test("listen-step recall cues across Wave 2 audited lessons use plain musical language without raw code syntax", () => {
  const audited = [
    ["U06.L03", "S1"],
    ["U06.L12", "S1"],
    ["U07.L02", "S1"],
    ["U07.L07", "S1"],
    ["U08.L05", "S1"],
    ["U09.L01", "S1"],
    ["U09.L04", "S8"],
    ["U10.L03", "S1"],
    ["U10.L04", "S1"],
    ["U10.L06", "S1"],
    ["U10.L07", "S1"],
    ["U10.L08", "S1"],
    ["U11.L02", "S1"],
    ["U11.L05", "S1"],
    ["U11.L07", "S1"],
    ["U11.L08", "S1"],
    ["U12.L04", "S1"],
    ["U12.L05", "S1"],
    ["U13.L02", "S1"],
    ["U13.L03", "S1"],
    ["U13.L04", "S1"],
    ["U14.L04", "S1"],
    ["U15.L01", "S1"],
    ["U15.L04", "S1"],
    ["U17.L02", "S1"],
    ["R2.L05", "S1"],
    ["R3.L02", "S1"],
  ] as const;
  for (const [lessonId, stepId] of audited) {
    const ex = step(lessonId, stepId).exercise;
    if (ex.kind !== "listen") throw Error(`${lessonId} ${stepId}`);
    expect([lessonId, stepId, (ex.recallCue?.trim().length ?? 0) > 0]).toEqual([lessonId, stepId, true]);
    expect([lessonId, stepId, ex.recallCue]).not.toEqual([
      lessonId,
      stepId,
      expect.stringMatching(/`|\.(struct|s|add|swingBy|velocity)\(|arrange\(|%4/),
    ]);
  }
});
