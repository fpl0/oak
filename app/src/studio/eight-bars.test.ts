import { expect, test } from "bun:test";
import { METER_IDS } from "@oak/content-kit";
import { sectionsFromAst } from "@oak/grader";
import { evalHeadless } from "@oak/grader/testing";
import { tempoLine } from "@oak/theory";
import {
  arrangedParts,
  eightBarSources,
  eightBars,
  fourBarAnswer,
  fourBarPart,
  phrasePart,
  separatePart,
  varyReturn,
} from "./eight-bars.ts";

const melody = 'mel: note("a4 g4 a4 c5 ~ d5").s("piano").slow(2)';
const beat = 'drums: s("bd [~ hh] ~ sd").gain(.5)';
const pick = (code: string, index = 0) => {
  const plan = eightBars(code, index);
  if (!plan) throw Error("no eight-bar option");
  return plan;
};
const shape = async (code: string) => {
  const { events, cps } = await evalHeadless(code, 8);
  return {
    cps,
    sound: events.map(({ track, begin, end, midi, s, value }) => ({ track, begin, end, midi, s, value })),
  };
};
test("opening, reply, return and ending start out sounding the same in every meter", async () => {
  for (const id of METER_IDS) {
    const start = `${tempoLine(90, id)}\n// my first loop\n${melody} // ask\n${beat}\n`;
    const { code, edit } = pick(start);
    expect(code).toContain("// my first loop");
    expect(code).toContain("// ask");
    expect(code.slice(edit.reply.from, edit.reply.to)).toBe("d5");
    expect(code.slice(edit.ending.from, edit.ending.to)).toBe("d5");
    const read = sectionsFromAst(code);
    if (!read || !("sections" in read)) throw Error("form");
    expect(read.totalBars).toBe(8);
    expect(read.sections.map((s) => s.bars)).toEqual([2, 2, 2, 2]);
    expect(await shape(code)).toEqual(await shape(start));
  }
});
test("editing only the selected ending leaves six bars of the tune untouched", async () => {
  const { code, edit } = pick(`${beat}\n${melody}`, 1);
  const next = `${code.slice(0, edit.ending.from)}a4${code.slice(edit.ending.to)}`;
  const { events } = await evalHeadless(next, 8);
  expect(events.filter((e) => e.track === "mel" && e.onset % 2 > 1.5).map((e) => e.note)).toEqual([
    "d5",
    "d5",
    "d5",
    "a4",
  ]);
  expect(phrasePart(next)?.ending.expr).toContain("~ a4");
  expect(eightBarSources(next)).toEqual([]);
});
test("keep repeated labels, user constants and muted lines separate, and select nested patterns safely", async () => {
  const start = 'const partCall = s("hh")\n$: note("e4 c4")\n$: note("[g4 a4] ~").slow(2)\n_quiet: partCall';
  expect(eightBarSources(start).map((p) => p.name)).toEqual(["Part 1", "Part 2"]);
  const { code, edit } = pick(start, 1);
  expect(code).toContain("_quiet: partCall");
  expect(code).toContain('const part2Call = note("e4 c4")');
  expect(code).toContain('const part3Reply = note("[g4 a4] ~")');
  expect(code.slice(edit.reply.from, edit.reply.to)).toBe("a4");
  expect(await shape(code)).toEqual(await shape(start));
});
test("unreadable, empty and prearranged drafts do not get replaced", () => {
  for (const start of [
    "",
    "mel: note(",
    "_a: s('hh')",
    "mel: note('a4')\nbass: arrange([2,n('0')])",
    "mel: stack(note('a4'))",
  ]) {
    expect(eightBars(start, 0)).toBeNull();
  }
});

test("a named return stays selectable, even across a handwritten multi-line arrange and another part", async () => {
  const { code } = pick(`${melody} // opening\n${beat}`);
  const variation = varyReturn(code);
  if (!variation) throw Error("No return");
  expect(variation.code).toContain(`${melody.replace("mel: ", "const melCall = ")} // opening`);
  expect(variation.code.indexOf("const melCall2")).toBeGreaterThan(variation.code.indexOf("const melReply"));
  expect(variation.code.indexOf("const melCall2")).toBeLessThan(variation.code.indexOf("const melEnding"));
  expect(await shape(variation.code)).toEqual(await shape(code));
  const { from, to } = variation.selection;
  const revised = `${variation.code.slice(0, from)}a4${variation.code.slice(to)}`;
  const read = sectionsFromAst(revised);
  if (!read || !("sections" in read)) throw Error("Need a working section grid");
  expect(read.sections.map((s) => s.tag)).toEqual(["call", "reply", "call2", "ending"]);
  const perf = await evalHeadless(revised, 8);
  expect(perf.events.filter((e) => e.track === "mel" && e.onset % 2 > 1.5).map((e) => e.note)).toEqual([
    "d5",
    "d5",
    "a4",
    "d5",
  ]);
  const handwritten = revised
    .replaceAll("melCall2", "melReturn")
    .replace("arrange([2, melCall]", "arrange(\n  [2,melCall]");
  const part = phrasePart(handwritten);
  expect(part).toMatchObject({ returning: { name: "melReturn" }, shared: false, conflict: true });
  expect(handwritten.slice(part?.returning?.from, part?.returning?.to)).toBe("a4");
  expect(varyReturn(revised)).toBeNull();
});

test("a numbered note inside an uneven group is safe to replace without losing the rests and holds", () => {
  const { code } = pick(
    'stones: n("<[0@2 1@2 4@2 ~] [3@2 2@2 1@2 ~]>").scale("D4:minor").s("piano").gain(.65)',
  );
  const plan = varyReturn(code);
  if (!plan) throw Error();
  expect(plan.code.slice(plan.selection.from, plan.selection.to)).toBe("1");
  expect(plan.code.slice(plan.selection.to)).toStartWith("@2 ~]>");
});

test("a bass can answer independently under a handwritten melody, with the original call preserved", async () => {
  const opening = 'mel: note("<c4 d4 e4 f4>").s("piano")\nbass: note("<c3 c3 f2 g2>").s("piano") // support';
  const draft = fourBarAnswer(opening, 0)?.code.replace(
    'melReply = note("<c4 d4 e4 f4>")',
    'melReply = note("<g4 e4 d4 c4>")',
  );
  if (!draft) throw Error();
  expect(arrangedParts(draft, 4).map((p) => [p.name, p.links.length])).toEqual([
    ["mel", 0],
    ["bass", 1],
  ]);
  expect(fourBarPart(draft, "bassCall")).toBeNull();
  const plan = separatePart(draft, 4, "bassCall");
  if (!plan) throw Error();
  expect(plan.edit.reply.name).toBe("bassReply");
  expect(await shape(plan.code)).toEqual(await shape(draft));
  expect(plan.code).toContain("// support");
  const { from, to } = plan.edit.reply;
  expect(plan.code.slice(from, to)).toBe("g2");
  const next = `${plan.code.slice(0, from)}c3${plan.code.slice(to)}`;
  expect(fourBarPart(next, "melCall")?.reply.expr).toContain("g4 e4 d4 c4");
  expect(fourBarPart(next, "bassCall")?.reply.expr).toContain("c3 c3 f2 c3");
  const bass = (await evalHeadless(next, 8)).events.filter((e) => e.track === "bass");
  expect(bass.map((e) => e.note)).toEqual(["c3", "c3", "f2", "g2", "c3", "c3", "f2", "c3"]);
  expect(separatePart(next, 4, "bassCall")).toBeNull();
  expect(separatePart(`${draft}\nextra: bassReply`, 4, "bassCall")).toBeNull();
  expect(
    separatePart(draft.replace("bassReply = bassCall", "bassReply = bassCall.slow(2)"), 4, "bassCall"),
  ).toBeNull();
});

test("separating another part keeps a custom reply and lets the learner vary just its return", async () => {
  const draft = pick(`${melody}\n${beat}`).code.replace(
    "drumsReply = drumsCall",
    'drumsReply = s("bd ~ hh ~")',
  );
  const changes = arrangedParts(draft, 2).find((p) => p.name === "drums");
  expect(changes?.links.map((x) => x.name)).toEqual(["drumsEnding"]);
  const plan = separatePart(draft, 2, "drumsCall");
  if (!plan) throw Error();
  expect(plan.code).toContain('drumsReply = s("bd ~ hh ~")');
  expect(await shape(plan.code)).toEqual(await shape(draft));
  const next = varyReturn(plan.code, "drumsCall");
  if (!next) throw Error();
  expect(await shape(next.code)).toEqual(await shape(draft));
  expect(next.selection.name).toBe("drumsCall2");
  expect(phrasePart(next.code, "melCall")?.shared).toBe(true);
  expect(phrasePart(next.code, "drumsCall")?.shared).toBe(false);
});
