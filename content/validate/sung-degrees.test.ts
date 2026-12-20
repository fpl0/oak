import { expect, test } from "bun:test";
import { type Exercise, flattenExercise, type KeySpec, type MeterId, R } from "@oak/content-kit";
import { evaluateForGrading, singTargets, toNEvent } from "@oak/grader";
import { METERS } from "@oak/theory";
import { loadCheckpointFiles, loadLessons } from "../lib/load.bun.ts";

// Check explicit instructions too, in case the demo and target drift together.
function promisedBeats(prompt: string, beats: number) {
  if (/one (?:(?:long )?note |syllable )?(?:a|per) bar/i.test(prompt)) return beats;
  if (/two notes a bar/i.test(prompt)) return beats / 2;
  if (/each note four beats/i.test(prompt)) return 4;
  if (/two beats (?:each|per note|a note)/i.test(prompt)) return 2;
  if (/one (?:note (?:a|per) |to a )?beat\b/i.test(prompt)) return 1;
  return null;
}

test("authored sung degrees match the played line in pitch, timing and holds", async () => {
  const { lessons, errors } = await loadLessons();
  const checkpoints = await loadCheckpointFiles();
  expect([...errors, ...checkpoints.errors]).toEqual([]);
  const issues: string[] = [];
  let count = 0;
  async function check(owner: string, exercise: Exercise, key: KeySpec, meter: MeterId, bpm: number) {
    for (const x of flattenExercise(exercise)) {
      if (x.kind !== "sing" || x.target.from !== "degrees" || x.stimulus.src !== "code") continue;
      count++;
      const where = `${owner}/${x.id}`;
      const signature = x.meter ?? meter;
      const beats = METERS[signature].unitsPerBar;
      const cps = bpm / 60 / beats;
      const targets = singTargets(x.target, null, x.key ?? key, signature, cps);
      const played = await evaluateForGrading(x.stimulus.code, {
        mode: "lesson",
        meter: signature,
        bars: x.stimulus.bars,
        lint: null,
      });
      if (!played.ok) throw new Error(`${where} demo failed`);
      if (Math.abs(played.cps - cps) > 1e-6) issues.push(`${where} tempo`);
      const first = targets[0];
      if (!first) throw new Error(`${where} empty target`);
      const duration = promisedBeats(x.prompt, beats);
      if (duration && targets.some((t) => Math.abs(((t.off - t.on) * bpm) / 60 - duration) > 1e-5))
        issues.push(`${where} prompt`);
      const notes = played.events.flatMap((event) => {
        const e = toNEvent(event);
        if (e.midi === null || e.gain <= 0) return [];
        const on = R.toNum(e.onset) / played.cps;
        const off = on + R.toNum(e.clipDur ?? e.dur) / played.cps;
        return [{ track: e.track, midi: e.midi + (e.cents ?? 0) / 100, on, off }];
      });
      // The one-note home exercises give a loop to listen to, then ask for
      // the tonic on its own. The loop's melody is not a tune to copy.
      if (x.mode === "degree" && targets.length === 1 && x.target.degrees[0] === "1") {
        if (!notes.some((n) => n.track === "bass" && (n.midi - first.midi) % 12 === 0))
          issues.push(`${where} missing home`);
        if (first.on !== 0 || Math.abs(first.off * cps - 1) > 1e-6) issues.push(`${where} home duration`);
        continue;
      }
      const track = ["mel", "gtr", "bass", "main"].find((t) => notes.some((e) => e.track === t));
      const line = notes.filter((e) => e.track === track);
      // A repeated bass can mark every beat while the singer holds one
      // syllable per bar. Verify every reattack before joining the beats.
      if (track === "bass" && duration === beats) {
        for (let i = line.length - 1; i > 0; i--) {
          const a = line[i - 1];
          const b = line[i];
          if (!a || !b || Math.abs(b.on * cps - Math.round(b.on * cps)) < 1e-6) continue;
          if (a.midi !== b.midi || Math.abs(a.off - b.on) > 1e-6) issues.push(`${where} bass pulse`);
          a.off = b.off;
          line.splice(i, 1);
        }
      }
      const start = line[0];
      if (!start || line.length !== targets.length) {
        issues.push(`${where} note count`);
        continue;
      }
      // A chord introduction can precede the line. The singer comes in on
      // the first note after the count-in and may sing in a different octave.
      const lead = start.on - first.on;
      if (lead < 0 || Math.abs(lead * cps - Math.round(lead * cps)) > 1e-5) issues.push(`${where} lead-in`);
      const shift = start.midi - first.midi;
      if (shift % 12 || line.some((e, i) => e.midi - shift !== targets[i]?.midi))
        issues.push(`${where} pitch`);
      for (const boundary of ["on", "off"] as const) {
        if (targets.some((t, i) => Math.abs((line[i]?.[boundary] ?? Infinity) - lead - t[boundary]) > 1e-5))
          issues.push(`${where} ${boundary}`);
      }
    }
  }
  for (const { sample, def } of lessons) {
    if (sample) continue;
    for (const step of def.steps)
      if (step.exercise) await check(def.id, step.exercise, def.key, def.meter, def.bpm);
  }
  for (const cp of checkpoints.defs)
    for (const e of cp.authored)
      await check(
        cp.id,
        e,
        e.key ?? cp.make.key ?? { tonic: "C", mode: "major" },
        e.meter ?? "4/4",
        typeof e.bpm === "number" ? e.bpm : typeof cp.make.bpm === "number" ? cp.make.bpm : 100,
      );
  expect(count).toBeGreaterThan(30);
  expect(issues).toEqual([]);
});
