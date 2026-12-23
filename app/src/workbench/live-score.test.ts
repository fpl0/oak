import { beforeAll, expect, test } from "bun:test";
import { evaluateForGrading, initRealm } from "@oak/grader";
import { FULL_LOOP } from "./examples.ts";
import { atomAt, barHits, cursorPart, pitchChoices, rhythmChoices } from "./live-score.ts";
import { buildModel } from "./model.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});
async function score(code: string) {
  const result = await evaluateForGrading(code, { mode: "lesson", bars: 4, lint: null });
  const out = buildModel(code, result, { meter: "4/4", key: { tonic: "C", mode: "major" }, staff: "auto" });
  if (!out.ok) throw Error(out.error.message);
  return out.model;
}
const caret = (code: string, text: string) => {
  const at = code.indexOf(text);
  expect(at).toBeGreaterThan(-1);
  return { from: at, to: at };
};
test("scale steps follow the chord on the chosen repetition and ignore a stale analysis", async () => {
  const code = FULL_LOOP.replace(/<\[1.*?>/, "1 3 5 3");
  const model = await score(code);
  const pos = caret(code, "1 3");
  const first = pitchChoices(code, pos, model, null);
  expect(first?.options.filter((o) => o.boost).map((o) => o.name)).toEqual(["C4", "D4", "F4", "A4"]);
  const second = cursorPart(code, pos, model, 1);
  const next = pitchChoices(code, pos, model, null, second);
  expect(next?.chord).toBe("G7");
  expect(next?.options.filter((o) => o.boost).map((o) => o.label)).toEqual(["1", "3", "4", "6"]);
  expect(pitchChoices(`${code} `, pos, model, null)?.chord).toBeUndefined();
});
test("chord voices share a single hit and rests occupy space in the bar", async () => {
  const model = await score(FULL_LOOP);
  const chords = barHits(
    model.events.filter((e) => e.track === "chords"),
    0,
  );
  expect(chords).toHaveLength(1);
  expect(chords[0]?.group).toHaveLength(4);
  const mel = barHits(
    model.events.filter((e) => e.track === "mel"),
    1,
  );
  expect(mel.map((h) => [h.start, h.span])).toEqual([
    [0, 0.25],
    [0.25, 0.25],
    [0.75, 0.25],
  ]);
});
test("only replace whole atoms inside real calls, preserve octaves and negative steps", () => {
  const code = 'mel: note("eb3 c4*2") // note("e4")';
  const eb = caret(code, "eb3");
  expect(pitchChoices(code, eb, null, { tonic: "Eb", mode: "major" })?.options[0]?.label).toBe("eb3");
  expect(atomAt(code, { ...eb, to: eb.from + 1 })).toBeNull();
  expect(atomAt(code, caret(code, "e4"))).toBeNull();
  const steps = 'mel: n("-1 0").scale("C4:major")';
  expect(pitchChoices(steps, caret(steps, "-1"), null, null)?.options.at(-1)).toMatchObject({
    label: "-1",
    name: "B3",
  });
  const sample = 'drums: n("1").s("bd")';
  expect(pitchChoices(sample, caret(sample, "1"), null, { tonic: "C", mode: "major" })).toBeNull();
});
test("rhythm edits respect unlocked notation and skip rests and existing modifiers", () => {
  const code = 's("bd hh*4 ~")';
  const all = new Set(["tb.mini.repeat", "tb.mini.rest", "tb.mini.sub", "tb.mini.alt"]);
  expect(rhythmChoices(code, caret(code, "bd"), new Set())).toEqual([]);
  expect(rhythmChoices(code, caret(code, "bd"), all).map((r) => r.text)).toEqual([
    "bd*2",
    "[~ bd]",
    "<bd ~>",
    "~",
  ]);
  expect(rhythmChoices(code, caret(code, "hh"), all)).toEqual([]);
  expect(rhythmChoices(code, caret(code, "~"), all)).toEqual([]);
});
