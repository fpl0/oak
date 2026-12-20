import { expect, test } from "bun:test";
import { type NEvent, R } from "@oak/content-kit";
import { evaluateForGrading, lintOak, normalize } from "@oak/grader";
import { terms } from "../../../content/terms.ts";
import toolbox from "../../../content/toolbox.ts";
import { phrasePeriod } from "../lib/phrase-period.ts";
import { previewContext } from "../lib/preview-context.ts";
import { wordClip } from "./word-audio.ts";
import { type WordSound, wordPair } from "./word-contrast.ts";
import { contrastTerms } from "./word-pairs.ts";

type Clip = Omit<WordSound, "why">;
async function hear(clip: Clip, bars = clip.bars) {
  const { code, meter } = clip;
  const lint = lintOak(code, previewContext(clip).lint, toolbox);
  expect(lint.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
  const result = await evaluateForGrading(code, { mode: "lesson", bars, lint: null, meter });
  if (!result.ok) throw Error(`${result.error.message}\n${code}`);
  return normalize(result, { meter }).all;
}
const part = (notes: readonly NEvent[], name: string) =>
  notes
    .filter((e) => e.track === name)
    .sort((a, b) => R.cmp(a.onset, b.onset) || Number(a.midi) - Number(b.midi));
const pitches = (notes: readonly NEvent[], name: string) => part(notes, name).map((e) => Number(e.midi));

test("each word plays for its full contrast, including controls, silent bars and return sections", async () => {
  for (const term of terms) {
    const c = wordClip(term);
    expect(Number.isFinite(c.bpm)).toBe(true);
    const notes = await hear(c, 32);
    expect(notes.some((e) => R.toNum(e.onset) < c.bars && e.gain > 0)).toBe(true);
    const period = phrasePeriod(notes, 1, 32);
    if (period) expect({ id: term.id, tail: c.bars % period }).toEqual({ id: term.id, tail: 0 });
    else expect(c.bars).toBeGreaterThanOrEqual(4);
  }
  const example = async (id: string) => {
    const t = terms.find((t) => t.id === `term.${id}`);
    if (!t) throw Error(id);
    return hear(wordClip(t));
  };
  const transposed = pitches(await example("transpose"), "mel");
  expect(transposed.slice(4)).toEqual(transposed.slice(0, 4).map((n) => n + 2));
  const two = await example("counter-melody");
  expect(part(two, "mel").map((e) => R.toNum(e.dur))).toEqual([0.25, 0.25, 0.5]);
  expect(part(two, "vox").map((e) => R.toNum(e.onset))).toEqual([0, 0.5, 0.75]);
  expect((await example("double-time")).length).toBe(8);
}, 30000);

test("only words already introduced are paired. Each pair takes equal time and differs musically, in four settings", async () => {
  for (const [lesson, ids] of Object.entries(contrastTerms)) {
    for (const id of ids) expect(terms.find((t) => t.id === `term.${id}`)?.introducedBy).toBe(lesson);
    const speeds = new Set<number>();
    for (let i = 0; i < 4; i++) {
      const pair = wordPair(lesson, i);
      if (!pair) throw Error(lesson);
      const [left, right] = pair.sounds;
      speeds.add(left.bpm);
      expect(left.bars / previewContext(left).cps).toBeCloseTo(right.bars / previewContext(right).cps);
      const a = await hear(left),
        b = await hear(right);
      for (const clip of pair.sounds) {
        if (!clip.melody) continue;
        const all = await hear(clip);
        const solo = await hear({ ...clip, code: clip.melody });
        const identity = (events: readonly NEvent[]) =>
          events.map((e) => [e.onset, e.dur, e.midi, e.gain, e.s]);
        expect(identity(part(all, "mel"))).toEqual(identity(solo));
        expect(all.filter((e) => e.track === "chords").every((e) => e.gain < 0.35)).toBe(true);
        expect(solo.every((e) => e.gain > 0.6)).toBe(true);
      }
      const attacks = (events: readonly NEvent[]) => events.map((e) => [e.onset, e.midi, e.s]);
      expect(attacks(a)).not.toEqual(attacks(b));
      expect([...new Set(a.map((e) => e.s))].sort()).toEqual([...new Set(b.map((e) => e.s))].sort());
      if (lesson === "U07.L04") {
        const p = pitches(a, "mel"),
          n = pitches(b, "mel");
        expect(p.slice(0, 2)).toEqual(n.slice(0, 2));
        expect(Math.abs(Number(p[2]) - Number(p[0]))).toBe(3);
        expect(n[2]).toBe(n[0]);
      }
      if (lesson === "U07.L05") {
        const beats = (v: readonly NEvent[]) => [...new Set(v.map((e) => R.toNum(e.onset)))].sort();
        expect(beats(a)).toEqual(beats(b));
        expect(beats(a)).toEqual([0, 0.5, 1, 1.5]);
        expect(pitches(a, "mel")).toEqual(pitches(b, "mel"));
        expect(attacks(part(a, "chords"))).toEqual(attacks(part(b, "chords")));
        expect(part(a, "mel").map((e) => R.toNum(e.onset))).toEqual([0, 0.5, 1.5]);
        expect(part(b, "mel").map((e) => R.toNum(e.onset))).toEqual([0, 1, 1.5]);
        expect(part(a, "mel").map((e) => R.toNum(e.dur))).toEqual([0.5, 1, 0.5]);
      }
      if (lesson === "U13.L04") {
        expect(part(a, "kick").length).toBe(4);
        expect(part(b, "kick").length).toBe(4);
        expect(part(a, "hats").length).toBe(8);
        expect(part(b, "hats").length).toBe(12);
      }
    }
    expect(speeds.size).toBe(4);
  }
}, 20000);
