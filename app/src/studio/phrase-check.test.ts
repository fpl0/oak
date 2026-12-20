import { expect, test } from "bun:test";
import { evaluateForGrading, normalize } from "@oak/grader";
import { eightBars, fourBarAnswer, fourBarPart, phrasePart, separatePart } from "./eight-bars.ts";
import { checkGrowth, readArrangement } from "./phrase-check.ts";

async function hear(code: string) {
  const meter = "4/4";
  const ev = await evaluateForGrading(code, { mode: "capstone", bars: 8, lint: null, meter });
  if (!ev.ok) throw Error(ev.error.message);
  return normalize(ev, { meter }).all;
}
async function planFor(code: string, index = 0) {
  const plan = eightBars(code, index);
  if (!plan) throw Error("No suitable line");
  const check = checkGrowth(plan.edit, await hear(code), await hear(plan.code));
  if ("error" in check) throw Error(check.error);
  return { code: plan.code, edit: plan.edit, check };
}
test("a four-bar phrase warns before dropping its second half and selects the last sounding pitch", async () => {
  const { code, edit, check } = await planFor('mel: note("<c4 d4 e4 f4>").s("piano")');
  expect(check.changedAt).toBe(2);
  expect(check.span).toBe(4);
  const { from, to } = check.selection;
  expect(code.slice(from, to)).toBe("d4");
  const unplayed = `${code.slice(0, edit.reply.from)}a4${code.slice(edit.reply.to)}`;
  const bad = phrasePart(unplayed);
  if (!bad) throw Error("no reply");
  expect(readArrangement(bad, await hear(unplayed)).replyChanged).toBe(false);
  const reply = `${code.slice(0, from)}a4${code.slice(to)}`;
  const changed = phrasePart(reply);
  if (!changed) throw Error("no reply");
  const result = readArrangement(changed, await hear(reply));
  expect(result.replyChanged).toBe(true);
  expect(result.returnChanged).toBe(false);
  expect(result.endingChanged).toBe(false);
});
test("tell one bar repeating twice apart from eight notes stretched over two", async () => {
  const line = 'mel: note("c4 d4 e4 g4 a4 g4 e4 d4").s("piano")';
  const repeated = await planFor(line);
  expect(repeated.check.shared).toBe(true);
  expect(repeated.check.changedAt).toBe(-1);
  const stretched = await planFor(`${line}.slow(2)`);
  expect(stretched.check.shared).toBe(false);
  expect(stretched.check.changedAt).toBe(-1);
  const { from, to } = stretched.check.selection;
  expect(stretched.code.slice(from, to)).toBe("d4");
});
test("choose a real note under sound and scale layers, never a duration or unused option", async () => {
  const line =
    'drums: s("bd [~ hh] ~ sd").gain(.5)\nmel: n("<[0@2 1@2 4@2 ~] [3@2 2@2 1@2 ~]>").scale("D4:minor").s("piano")';
  const { code, check } = await planFor(line, 1);
  expect(check.changedAt).toBe(-1);
  const { from, to } = check.selection;
  expect(code.slice(from, to)).toBe("1");
  expect(code.slice(to)).toStartWith("@2 ~]>");
  expect(check.heard.reply.audible).toBe(true);
  const silent = 'mel: note("<~ ~ a4 c4>")';
  const plan = eightBars(silent, 0);
  if (!plan) throw Error();
  expect(checkGrowth(plan.edit, await hear(silent), await hear(plan.code))).toHaveProperty("error");
});
test("a rising four-bar call can turn down through the next four bars over the same bass", async () => {
  const start =
    'setcpm(96/4)\nbass: note("<c2 a1 f1 g1>").s("upright")\nmel: note("<c4 d4 e4 f4>").s("piano")';
  const plan = fourBarAnswer(start, 1);
  if (!plan) throw Error();
  const check = checkGrowth(plan.edit, await hear(start), await hear(plan.code));
  expect(check).toMatchObject({ changedAt: -1, shared: false });
  if ("error" in check) throw Error(check.error);
  expect(plan.code.slice(check.selection.from, check.selection.to)).toBe("f4");
  const second = plan.code.replace('melReply = note("<c4 d4 e4 f4>")', 'melReply = note("<f4 e4 d4 c4>")');
  const ev = await hear(second);
  expect(ev.filter((n) => n.track === "mel").map((e) => e.midi)).toEqual([60, 62, 64, 65, 65, 64, 62, 60]);
  expect(ev.filter((n) => n.track === "bass").map((e) => e.midi)).toEqual([36, 33, 29, 31, 36, 33, 29, 31]);
  const part = fourBarPart(second);
  if (!part) throw Error();
  expect(readArrangement(part, ev).replyChanged).toBe(true);
});
test("a longer pattern in the backing counts too", async () => {
  const { check } = await planFor('mel: note("<c4 e4>")\ndrums: s("<bd sd bd hh>")');
  expect(check.changedAt).toBe(3);
  expect(check.span).toBe(4);
});

test("detaching only the ending selects its last sound even after a silent reply", async () => {
  const { code } = await planFor('mel: note("<e4 f4>")\ndrums: s("<bd sd>")');
  for (const reply of ['s("~")', 's("bd ~ hh ~")']) {
    const before = code.replace("drumsReply = drumsCall", `drumsReply = ${reply}`);
    const plan = separatePart(before, 2, "drumsCall");
    if (!plan) throw Error();
    expect(plan.target).toBe("ending");
    const result = checkGrowth(plan.edit, await hear(before), await hear(plan.code), plan.target);
    if ("error" in result) throw Error(result.error);
    expect(result.changedAt).toBe(-1);
    expect(plan.code.slice(result.selection.from, result.selection.to)).toBe("sd");
    expect(result.selection.from).toBeGreaterThan(plan.code.indexOf("const drumsEnding"));
  }
});
