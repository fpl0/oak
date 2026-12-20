import { expect, test } from "bun:test";
import { evalHeadless } from "@oak/grader/testing";
import { METERS } from "@oak/theory";
import { starterPlan } from "./studio-tools.ts";
import { pastedAnswer, practiceAnswer, practiceNotes, replyEnding, twoBarEdit } from "./two-bars.ts";

test("the reply takes a second bar while the beat plays unchanged", async () => {
  for (const spec of Object.values(METERS)) {
    const plan = starterPlan(spec.id);
    const original = [
      "// Keep my notes",
      `setcpm(100/${spec.unitsPerBar})`,
      `${plan.melody}.room(.32)`,
      plan.beat,
      "",
    ].join("\n");
    const result = twoBarEdit(original, spec.id);
    if (!result) throw new Error(original);
    expect(result.action).toBe("repeat");
    expect(result.code.slice(result.from, result.to)).toBe(plan.notes);
    expect(result.code).toContain('.s("piano").room(.32).slow(2)');
    expect(twoBarEdit(result.code, spec.id)).toEqual({ ...result, action: "select" });
    const ending = replyEnding(result);
    expect(ending?.message).toContain("repeats");
    expect(result.code.slice(ending?.selection.from, ending?.selection.to)).toBe("g4");
    if (!ending) throw new Error("Missing ending");
    const replace = (n: string) => {
      const song = result.code.slice(0, ending.selection.from) + n + result.code.slice(ending.selection.to);
      const pair = twoBarEdit(song, spec.id);
      if (!pair) throw Error(song);
      return replyEnding(pair);
    };
    expect(replace("~")?.message).toContain("gap");
    expect(replace("a4")?.message).toContain("higher");
    expect(replace("f#4")?.message).toContain("lower");
    const reverse = plan.notes.split(" ").reverse().join(" ");
    const song = result.code.slice(0, result.from) + reverse + result.code.slice(result.to);
    const before = (await evalHeadless(original, 2)).events;
    const after = (await evalHeadless(song, 2)).events;
    const voice = (events: typeof before, part: string) =>
      events.filter((e) => e.track === part).map((e) => [e.onset, e.s, e.midi]);
    expect(voice(after, "drums")).toEqual(voice(before, "drums"));
    expect(voice(after, "mel").filter((e) => Number(e[0]) < 1)).toEqual(
      voice(before, "mel").filter((e) => Number(e[0]) < 1),
    );
    expect(after.find((e) => e.track === "mel" && e.onset === 1)?.midi).toBe(67);
  }
});
test("Front Steps: stretch existing pitches, preserving extra spaces and the breath", async () => {
  const input = '// call and response\nmel: note("  c4 d4 e4 g4   ~ e4 d4 c4 ").s("piano") // not a repeat\n';
  const result = twoBarEdit(input, "4/4");
  if (!result) throw new Error(input);
  expect(result.action).toBe("stretch");
  expect(result.code.replace(".slow(2)", "")).toBe(input);
  expect(result.code.slice(result.from, result.to)).toBe("~ e4 d4 c4");
  const { events } = await evalHeadless(result.code, 2);
  expect(events.map((e) => e.onset)).toEqual([0, 0.25, 0.5, 0.75, 1.25, 1.5, 1.75]);
});
test("Kite String: hear the same waltz when the player chose the sound last", () => {
  const song = 'setcpm(84/3)\nmel: note("c4 g4 e4 ~ d4 c4").slow(2).s("piano")';
  const edit = twoBarEdit(song, "3/4");
  if (!edit) throw new Error(song);
  expect(edit.action).toBe("select");
  expect(edit.code).toBe(song);
  expect(edit.code.slice(edit.from, edit.to)).toBe("~ d4 c4");
  expect(twoBarEdit(`${song}.slow(2)`, "3/4")).toBeNull();
});
test("never offer an automatic edit for grouped, alternating, muted, transformed or ambiguous melodies", () => {
  for (const line of [
    'note("c4 [d4 e4] f4 g4")',
    'note("<c4 d4 e4 g4>")',
    'note("c4 d4 e4 g4").fast(2)',
    'note("c4 d4 e4")',
    'note("c4 d4 e4 g4").slow(2)',
  ]) {
    expect(twoBarEdit(`mel: ${line}`, "4/4")).toBeNull();
  }
  const mel = starterPlan("4/4").melody;
  for (const code of [`_${mel}`, `// ${mel}`, `${mel}\n${mel}`]) {
    expect(twoBarEdit(code, "4/4")).toBeNull();
  }
});

test("a practice line and a repaired paste produce the same two bars in the sketch's instrument", async () => {
  const music = 'setcpm(90/4)\nmel: note("c4 d4 e4 c4").s("rhodes").room(.2) // mine\ndrums: s("bd hh ~ hh")';
  const line = 'mel: note("g4   c5 e4 ~").s("piano")';
  const next = practiceAnswer(music, "4/4", line);
  const copy = twoBarEdit(music, "4/4");
  if (!next || !copy) throw Error(music);
  expect(next.code.slice(next.from, next.to)).toBe("g4   c5 e4 ~");
  expect(next.code).toBe(
    music.replace("e4 c4", "e4 c4 g4   c5 e4 ~").replace(".room(.2)", ".room(.2).slow(2)"),
  );
  const pasted = copy.code.slice(0, copy.from) + line + copy.code.slice(copy.to);
  expect(pastedAnswer(pasted, "4/4")).toEqual({ ...next, action: "repair" });
  const { events } = await evalHeadless(next.code, 2);
  expect(events.filter((e) => e.track === "mel").map((e) => [e.onset, e.midi])).toEqual([
    [0, 60],
    [0.25, 62],
    [0.5, 64],
    [0.75, 60],
    [1, 67],
    [1.25, 72],
    [1.5, 64],
  ]);
  expect(events.filter((e) => e.track === "drums").map((e) => e.onset)).toEqual([
    0, 0.25, 0.75, 1, 1.25, 1.75,
  ]);
});

test("practice only fills an unwritten bar with a single, plain phrase in this meter", () => {
  const music = 'mel: note("c4 d4 e4 g4").s("piano")';
  const line = 'note("g4 d4 g4 ~")';
  expect(practiceNotes(line, "4/4")).toBe("g4 d4 g4 ~");
  expect(practiceNotes(line, "3/4")).toBeNull();
  for (const draft of [
    `${line}.fast(2)`,
    'note("c4 d4@2 e4 ~")',
    'note("~ ~ ~ ~")',
    'note("<c4 d4 e4 g4>")',
    `bass: ${line}`,
    's("bd hh sd hh")',
    `${line}\n${line}`,
  ]) {
    expect(practiceAnswer(music, "4/4", draft)).toBeNull();
  }
  for (const host of [
    `${music}.slow(2)`,
    `${music}\n${music}`,
    music.replace("g4", "g4 ~ d4 ~ c4"),
    `_${music}`,
  ]) {
    expect(practiceAnswer(host, "4/4", line)).toBeNull();
  }
  expect(pastedAnswer(music, "4/4")).toBeNull();
  for (const nested of [`${line} c4 d4 e4 g4`, `c4 d4 e4 ${line} g4`, `c4 d4 e4 g4 ${line}.fast(2)`]) {
    expect(pastedAnswer(`mel: note("${nested}").slow(2)`, "4/4")).toBeNull();
  }
});
