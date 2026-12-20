import { expect, test } from "bun:test";
import { METER_IDS, type MeterId, SCALE_MODES } from "@oak/content-kit";
import { pcOf, tempoLine } from "@oak/theory";
import { normalizedCode } from "../../../content/validate/harness.ts";
import { TONICS } from "../lib/tone-name.ts";
import { bassStarts, chordChoices, chordOverBass, chordTargets, melodyAnchors } from "./chord-choices.ts";

async function hear(code: string, meter: MeterId = "4/4", bars = 4) {
  const r = await normalizedCode(code, { bars, meter });
  if (!r.ok) throw Error(r.error);
  return r.n.all;
}
const common = chordChoices(null, 64);
const first = common.choices[0];
if (!first) throw Error();
const chord = first;
function target(code: string, bars: number, bar: number) {
  const hit = chordTargets(code, bars, bar)[0];
  if (!hit) throw Error("No chord target");
  return hit;
}
test("a sustained melody note can belong to very different chords", () => {
  expect(common.a?.symbol).toBe("C");
  expect(common.b?.symbol).toBe("Am");
  expect(common.a?.shares && common.b?.shares).toBe(true);
  const event = { midi: 60, gain: 0.5, track: "melody", band: false, bar: 2, onset: 1, end: 1.25 };
  expect(
    melodyAnchors([
      event,
      { ...event, midi: 64, onset: 1.25, end: 2 },
      { ...event, midi: 70, band: true, end: 3 },
      { ...event, track: "bass", midi: 36, end: 4 },
    ]),
  ).toEqual({ 2: 64 });
});
test("the bass can make a triad sound like an inversion", () => {
  const pitch = { track: "bass", midi: 40, onset: 0, end: 1, bar: 1, gain: 0.5, band: false };
  const found = bassStarts([
    pitch,
    { ...pitch, midi: 47, onset: 0.75 },
    { ...pitch, bar: 2, midi: 41, onset: 1.5 },
    { ...pitch, bar: 3, gain: 0 },
  ]);
  expect(found).toEqual({
    1: { midi: 40, onset: 0, moving: true },
    2: { midi: 41, onset: 1.5, moving: false },
  });
  expect(chordOverBass(chord, 40, common.palette)).toBe("C/E");
  expect(chordOverBass(chord, 36, common.palette)).toBe("C");
  expect(chordOverBass(chord, 41, common.palette)).toBe("C/F");
});
test("each suggested pitch group really sounds as named throughout the available keys", async () => {
  for (const tonic of TONICS) {
    for (const mode of ["major", "minor"] as const) {
      const key = { tonic, mode };
      const options = chordChoices(key, 60);
      expect(options.choices.length).toBe(mode === "minor" ? 8 : 7);
      const notes = await hear(
        `chords: note("<${options.choices.map((o) => o.group).join(" ")}>").s("rhodes")`,
        "4/4",
        options.choices.length,
      );
      for (const [i, c] of options.choices.entries()) {
        const pitches = notes
          .filter((e) => e.onset[0] / e.onset[1] === i)
          .map((e) => Number(e.midi) % 12)
          .sort();
        expect(pitches).toEqual(c.pitches.map(pcOf).sort());
        expect(c.shares).toBe(pitches.includes(0));
      }
    }
  }
  for (const mode of SCALE_MODES) {
    const options = chordChoices({ tonic: "F#", mode });
    expect(options.choices.length).toBeGreaterThanOrEqual(7);
  }
});
for (const meter of METER_IDS)
  test(`${meter} · the choice changes only one bar and leaves the tune alone`, async () => {
    const code = `${tempoLine(90, meter)}\nmelody: note("<c4 d4 e4 c4>")`;
    const after = target(code, 4, 3).change(chord);
    expect(after.startsWith(code)).toBe(true);
    const added = (await hear(after, meter)).filter((e) => e.track === "chords");
    expect(added.map((e) => e.midi)).toEqual([48, 52, 55]);
    expect(added.map((e) => e.onset)).toEqual([
      [2, 1],
      [2, 1],
      [2, 1],
    ]);
  });
test("a repeated bar becomes independent. Preserve splits, effects and comments on adjacent bars", async () => {
  const code = 'keys: note("<[d3,f3] [[c3,e3] [b2,d3]]>").s("piano").room(.2) // mine';
  const after = target(code, 4, 3).change(chord);
  expect(after).toBe(
    'keys: note("<[d3,f3] [[c3,e3] [b2,d3]] [c3,e3,g3] [[c3,e3] [b2,d3]]>").s("piano").room(.2) // mine',
  );
  const except = (es: Awaited<ReturnType<typeof hear>>) =>
    es
      .filter((e) => Math.floor(e.onset[0] / e.onset[1]) !== 2)
      .map((e) => [e.onset, e.dur, e.midi, e.controls]);
  expect(except(await hear(code))).toEqual(except(await hear(after)));
  const symbol = 'chords: chord("Dm").voicing().s("piano")';
  expect(target(symbol, 4, 2).change(chord)).toBe('chords: chord("<Dm C Dm Dm>").voicing().s("piano")');
});
test("a weighted or generated harmony line stays in the hands of its writer", () => {
  for (const body of [
    'chord("<Dm G@2 C>").voicing()',
    "chord(plan).voicing()",
    'note("<[c3,e3] [d3,f3]>").fast(2)',
    'chord("<Dm G C>").voicing()',
    'chord("<Dm7 G7 C^7 C^7>").dict("lefthand").voicing()',
    'chord("<Dm7 G7 C^7 C^7>").dict("guidetones").voicing()',
  ]) {
    expect(chordTargets(`keys: ${body}`, 4, 1)).toEqual([]);
  }
  const triadsLine = 'keys: chord("<C Am F G>").dict("triads").voicing().s("piano")';
  expect(chordTargets(triadsLine, 4, 1, chordChoices({ tonic: "C", mode: "major" }).choices)).toHaveLength(1);
  expect(
    chordTargets(triadsLine, 4, 1, chordChoices({ tonic: "A", mode: "harmonic minor" }).choices),
  ).toEqual([]);
});
