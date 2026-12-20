import { expect, test } from "bun:test";
import type { OakStrudel } from "@oak/strudel";
import { contrasts, type Topic } from "../tutor/ear-examples.ts";
import { transferOf } from "../tutor/ear-transfer.ts";
import { keySounds, partSound, playReference } from "./reference-sound.ts";
import { writingStudies } from "./write/pieces.ts";

test("offer the visible instrument on each pitched study, with a single choice for piano", () => {
  const studies = [
    ...writingStudies.values(),
    ...Object.keys(contrasts).map((topic) => transferOf(topic as Topic).study),
  ];
  for (const { unit, starter } of studies) {
    const sound = /\.s\("([a-z]+)"\)/.exec(starter)?.[1];
    expect<string | null>(partSound(starter), unit).toBe(sound && sound !== "piano" ? sound : null);
  }
  expect(partSound('mel: n("~").scale("G4:major").sound("cleangtr").gain(.8)')).toBe("cleangtr");
});

test("do not guess a pitched voice for a drum, bank, pattern or expression", () => {
  for (const starter of [
    's("piano")',
    'note("~").s("bd")',
    'note("~").s("vibes").bank("RolandTR909")',
    'note("~").s("<cleangtr vibes>")',
    'note("~").s("cleangtr").sound("vibes")',
    'note("~").s(soundName)',
    'note("~").s("constructor")',
    'note("~").s("vibes")\nmel: note("~").s("cleangtr")',
  ])
    expect(partSound(starter), starter).toBeNull();
});

function player(missing: string[] = []) {
  const heard: Parameters<OakStrudel["playNote"]>[0][] = [];
  const warm: Parameters<OakStrudel["preload"]>[0][] = [];
  const oak: Parameters<typeof playReference>[0] = {
    unlock: async () => true,
    preload: async (spec) => {
      warm.push(spec);
      const absent = spec.sounds.map(({ s }) => s).filter((s) => missing.includes(s));
      return { missing: absent, warmed: absent.length ? 0 : 1, synths: 0, ms: 1 };
    },
    playNote: (value) => heard.push(value),
  };
  return { heard, warm, oak };
}
const active = () => true;

test("each named instrument warms and plays just the requested pitch at a bounded level", async () => {
  for (const instrument of Object.keys(keySounds) as (keyof typeof keySounds)[]) {
    const { heard, warm, oak } = player();
    for (const midi of [24, 66, 96]) {
      expect(await playReference(oak, midi, instrument, active)).toBe(instrument);
      expect(warm.at(-1)).toEqual({ sounds: [{ s: instrument, notes: [midi] }] });
      expect(heard.at(-1)).toMatchObject({ s: instrument, note: midi });
      expect(heard.at(-1)?.gain).toBeLessThanOrEqual(0.62);
      const key = heard.at(-1);
      expect(key?.release).toBeGreaterThan(0);
      expect((key?.dur ?? 0) + (key?.release ?? 0)).toBeCloseTo(0.65);
    }
    expect(heard).toHaveLength(3);
  }
});

test("missing sounds keep the same pitch on piano, and two missing voices never claim a key played", async () => {
  const { heard, oak } = player(["cleangtr"]);
  expect(await playReference(oak, 66, "cleangtr", active)).toBe("piano");
  expect(heard).toHaveLength(1);
  expect(heard[0]).toMatchObject({ s: "piano", note: 66 });
  const none = player(["cleangtr", "piano"]);
  await expect(playReference(none.oak, 66, "cleangtr", active)).rejects.toThrow();
  expect(none.heard).toHaveLength(0);
});

test("a stale preload cannot sound a note or start a piano fallback after the learner moves on", async () => {
  const { heard, warm, oak } = player(["cleangtr"]);
  const load = oak.preload;
  let live = true;
  oak.preload = async (spec) => {
    live = false;
    return load(spec);
  };
  expect(await playReference(oak, 66, "cleangtr", () => live)).toBeNull();
  expect(warm).toHaveLength(1);
  expect(heard).toHaveLength(0);
});

test("pairs warm both keys before scheduling, with the same voice, no scale snap or preference for the first key", async () => {
  const { heard, warm, oak } = player(["marimba"]);
  const key = await playReference(oak, 56, "marimba", active, {
    from: 67,
    play(plan) {
      expect(plan.events.map((e) => e.value.note)).toEqual([67, 56]);
      expect(plan.events.map((e) => e.value.s)).toEqual(["piano", "piano"]);
      expect(plan.events[0]?.value.gain).toBe(plan.events[1]?.value.gain);
      const [a, b] = plan.events;
      if (!a || !b) throw Error("missing comparison");
      expect(a.value.release).toBeGreaterThan(0);
      expect(a.value.release).toBe(b.value.release);
      expect(a.value.cut).toBe("oak:reference-keys");
      expect(b.value.cut).toBe(a.value.cut);
      expect(b.at - (a.dur + Number(a.value.release))).toBeCloseTo(0.1);
      expect(plan.durationSec).toBeCloseTo(b.at + b.dur + Number(b.value.release), 5);
    },
  });
  expect(key).toBe("piano");
  expect(warm).toEqual(["marimba", "piano"].map((s) => ({ sounds: [{ s, notes: [67, 56] }] })));
  expect(heard).toHaveLength(0);
});
