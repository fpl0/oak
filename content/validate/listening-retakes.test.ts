// Compare the key with emitted sound, independently of part IDs and Strudel spelling.
import { expect, test } from "bun:test";
import {
  checkExercise,
  drawExerciseParams,
  type IdentifyEx,
  type LessonDef,
  resolveExerciseParams,
} from "@oak/content-kit";
import { evalHeadless, type HeadlessEvent } from "@oak/grader/testing";
import R201 from "../advanced/R2/L01/lesson.ts";
import U0205 from "../core/U02/L05/lesson.ts";
import U0206 from "../core/U02/L06/lesson.ts";
import U0701 from "../core/U07/L01/lesson.ts";
import U1006 from "../core/U10/L06/lesson.ts";
import U1008 from "../core/U10/L08/lesson.ts";
import U1101 from "../core/U11/L01/lesson.ts";
import U1102 from "../core/U11/L02/lesson.ts";
import U1103 from "../core/U11/L03/lesson.ts";
import U1104 from "../core/U11/L04/lesson.ts";
import U1201 from "../core/U12/L01/lesson.ts";
import U1401 from "../core/U14/L01/lesson.ts";
import U1404 from "../core/U14/L04/lesson.ts";
import U1603 from "../core/U16/L03/lesson.ts";

const lessons = [
  U0205,
  U0206,
  U0701,
  U1006,
  U1008,
  U1101,
  U1102,
  U1103,
  U1104,
  U1201,
  U1401,
  U1404,
  U1603,
  R201,
];

function sets(lesson: LessonDef) {
  const sources = lesson.steps.flatMap(({ exercise }) =>
    exercise?.kind === "all" && exercise.listeningRetakes ? [exercise] : [],
  );
  if (!sources.length) throw Error(lesson.id);
  return sources;
}

function checkAnswer(id: string, part: IdentifyEx, events: HeadlessEvent[]) {
  const label = part.correct.choice?.[0] ?? part.correct.qualities?.[0];
  if (!label) throw Error(part.id);
  const notes = (track: string, bar?: number) =>
    events.flatMap((e) =>
      e.track === track && e.midi !== null && (bar === undefined || Math.floor(e.onset) === bar)
        ? [e.midi]
        : [],
    );
  const melody = notes("mel");
  const home = Number(notes("bass")[0]);
  const relative = (midi: number) => (midi - home + 120) % 12;
  const chord = (bar: number) => notes("chords", bar).sort((a, b) => a - b);
  const tonic = (n: number) => ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"][n % 12];
  if (part.key && Number.isFinite(home)) expect(tonic(home)).toBe(part.key.tonic);
  switch (id) {
    case "U02.L05": {
      const first = notes("mel", 0),
        second = notes("mel", 1);
      expect(first).toHaveLength(4);
      expect(second).toHaveLength(4);
      const offsets = second.map((n, i) => n - Number(first[i]));
      expect(offsets[0]).toBeGreaterThan(0);
      expect(label).toBe(new Set(offsets).size === 1 ? "moved" : "different");
      break;
    }
    case "U02.L06":
      if (part.stimulus.src === "code" && part.stimulus.bars === 2) {
        expect(events.slice(0, 4).map((e) => e.s)).toEqual(Array(4).fill("piano"));
        expect(events.slice(4).every((e) => e.s !== "piano")).toBe(true);
        expect(melody).toHaveLength(8);
        const delta = Number(melody[7]) - Number(melody[3]);
        expect(label).toBe(delta === 0 ? "same" : delta < 0 ? "lower" : "higher");
      } else expect(events.map((e) => e.s)).toEqual(Array(4).fill(label));
      break;
    case "U07.L01": {
      const direction = melody
        .slice(1)
        .map((n, i) => (n > Number(melody[i]) ? "+" : "-"))
        .join("");
      expect(direction).toBe(
        ({ climbs: "++++++", falls: "------", arch: "+++---", valley: "---+++" } as Record<string, string>)[
          label
        ] ?? "",
      );
      break;
    }
    case "U10.L06": {
      expect(notes("bass").map(relative)).toEqual([0, 5, 7, 0]);
      const leading = label === "major-v" ? 11 : 10;
      expect(new Set(chord(2).map(relative))).toEqual(new Set([7, 2, leading]));
      expect(melody.map(relative).every((n) => n < 10)).toBe(true);
      break;
    }
    case "U10.L08":
      expect(home % 12).toBe(9);
      expect(melody.slice(0, 4)).toEqual([
        64,
        label === "melodic minor" ? 66 : 65,
        label === "minor" ? 67 : 68,
        69,
      ]);
      break;
    case "U11.L01": {
      expect(melody).toHaveLength(8);
      const pcs = new Set(melody.map((n) => n % 12));
      expect(pcs).toEqual(new Set(label === "five" ? [0, 2, 4, 7, 9] : [0, 2, 4, 5, 7, 9, 11]));
      const edge = melody[0] === 72 ? melody[1] : melody[6];
      expect(edge).toBe(label === "five" ? 69 : 71);
      break;
    }
    case "U11.L02": {
      const degrees = notes("gtr").map(relative);
      const minor = label === "minor pentatonic";
      expect(degrees).toContain(minor ? 3 : 4);
      expect(degrees.every((n) => (minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9]).includes(n))).toBe(true);
      break;
    }
    case "U11.L03":
      expect(melody).toHaveLength(8);
      expect(melody).toContain(label === "major pentatonic" ? 64 : 63);
      expect(melody.includes(66)).toBe(label === "blues");
      break;
    case "U11.L04":
    case "U12.L01": {
      const tones = chord(0);
      const root = Number(tones[0]);
      expect(part.prompt).toContain(`on ${tonic(root)}.`);
      expect(tones.map((n) => n - root)).toEqual(
        [0, label === "m7" ? 3 : 4, 7, label === "triad" ? 12 : label === "maj7" ? 11 : 10].flatMap((n) => [
          n,
          n,
        ]),
      );
      break;
    }
    case "U14.L01":
    case "U14.L04": {
      expect(part.prompt).toContain(`on ${tonic(home)}.`);
      const degrees = melody.map(relative);
      expect(degrees).toContain(label === "mixolydian" ? 10 : 11);
      expect(degrees).not.toContain(label === "mixolydian" ? 11 : 10);
      if (id === "U14.L04")
        expect(degrees.slice(-4)).toEqual([
          label === "lydian" ? 6 : 5,
          7,
          label === "mixolydian" ? 10 : 11,
          0,
        ]);
      break;
    }
    case "U16.L03":
      expect(part.prompt).toContain(`in ${tonic(home)} major.`);
      expect(notes("bass").map(relative)).toEqual([0, label === "authentic" ? 7 : 5, 0]);
      expect(Number(chord(2).at(-1)) - Number(chord(1).at(-1))).toBe(
        label === "authentic" ? 1 : label === "plagal" ? -2 : -1,
      );
      break;
    case "R2.L01":
      for (let bar = 0; bar < 4; bar++) {
        const attacks = events
          .filter((e) => e.track === "drums" && Math.floor(e.onset) === bar)
          .map((e) => Math.round((e.onset - bar) * 7));
        expect(attacks).toHaveLength(3);
        expect(events.filter((e) => e.track === "hats" && Math.floor(e.onset) === bar)).toHaveLength(7);
        expect(attacks.map((n, i) => (attacks[i + 1] ?? 7) - n).join("+")).toBe(label);
      }
      break;
    default:
      throw Error(id);
  }
}

for (const lesson of lessons)
  for (const ex of sets(lesson))
    test(`${lesson.id} ${ex.id} has fresh, answerable clips for every set`, async () => {
      const seen = new Set<string>(),
        orders = new Set<string>();
      for (const n of [0, 1, 2]) {
        const params = drawExerciseParams(ex, `${lesson.id}/${ex.id}`, n);
        const set = resolveExerciseParams(ex, params);
        const order: string[] = [];
        const counts = new Set<number>();
        for (const [i, p] of set.parts.entries()) {
          if (p.kind !== "identify" || p.stimulus.src !== "code" || p.stimulus.showCode) throw Error(p.id);
          if (/\d/.test(p.prompt)) expect(p.prompt).toContain(String(i + 1));
          order.push(JSON.stringify(p.correct));
          const { events, cps } = await evalHeadless(p.stimulus.code, p.stimulus.bars);
          expect(cps).toBeCloseTo(lesson.id === "R2.L01" ? 240 / (7 * 60) : lesson.bpm / 240);
          expect(Math.max(...events.map((e) => e.onset))).toBeGreaterThanOrEqual(p.stimulus.bars - 1);
          const signature = JSON.stringify(events.map((e) => [e.onset, e.end, e.track, e.s, e.midi]));
          expect(seen.has(signature)).toBe(false);
          seen.add(signature);
          counts.add(events.length);
          checkAnswer(lesson.id, p, events);
        }
        if (n > 0) expect(counts.size).toBe(1);
        expect(orders.has(order.join())).toBe(false);
        orders.add(order.join());
      }
    });

test("authoring rejects missing, reused and misidentified clips", () => {
  const ex = sets(U1101)[0];
  if (!ex) throw Error(U1101.id);
  const set = ex.listeningRetakes?.[0];
  if (!set) throw Error(ex.id);
  for (const broken of [
    { ...set, id: "opening" },
    { ...set, clips: set.clips.slice(1) },
    { ...set, clips: set.clips.map((c) => ({ ...c, code: "duplicate" })) },
  ]) {
    const issues = checkExercise({ ...ex, listeningRetakes: [broken] }, ex.id);
    expect(issues.some((i) => i.rule === "all.listening-retakes")).toBe(true);
  }
});
