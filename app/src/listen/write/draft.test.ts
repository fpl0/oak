import { expect, test } from "bun:test";
import {
  changeBrief,
  completeMatch,
  finishPhrasing,
  freshLine,
  nextLine,
  nextTake,
  readLine,
  readVisit,
  saveLine,
  showStarter,
  switchReply,
  takeLine,
  withSupports,
} from "./draft.ts";
import { writingStudies } from "./pieces.ts";

function store() {
  const values = new Map<string, string>();
  return {
    getItem: (id: string) => values.get(id) ?? null,
    setItem: (id: string, value: string) => values.set(id, value),
    values,
  } as unknown as Storage & { values: Map<string, string> };
}
test("a new visit prefers unchecked material even after extra takes, but keeps unfinished music", () => {
  expect(nextLine(6, 1, [1, 2, 3])).toBe(4);
  expect(nextLine(6, 5, [0, 5])).toBe(1);
  expect(nextLine(6, 3, [0, 1, 2, 4, 5])).toBe(4);
  expect(nextLine(6, 4, [0, 1, 2, 3, 4, 5])).toBe(5);
  const memory = store();
  const study = writingStudies.get("U02");
  if (!study) throw Error("No study");
  const next = () => readLine(study, 1, "today", memory, [1, 2, 3]);
  expect(next().take).toBe(4);
  saveLine(study, { ...freshLine(study, 1), line: "my phrase" }, "yesterday", memory);
  expect(next()).toMatchObject({ take: 2, line: "my phrase" });
});

const reviewStudy = {
  unit: "synthetic",
  name: "Test part",
  part: "melody",
  lines: ['note("g4 d4")', 'note("c4 f4")', 'note("g3 a4")'],
  starter: 'note("~")',
  cue: "",
  hint: "",
  reply: "",
};

test("due reviews rotate through all six recorded takes, including one previously guided", () => {
  const study = { ...reviewStudy, lines: [...reviewStudy.lines, ...reviewStudy.lines] };
  const memory = store();
  const attempted = [0, 1, 2, 3, 4, 5];
  let current = 5;
  for (const [expected, day] of [34, 35, 38, 45, 59, 73].entries()) {
    const visit = readVisit(study, { previous: current, day: String(day), attempted, due: true }, memory);
    expect(visit.draft.take).toBe(expected);
    expect(visit.draft).toMatchObject({ helped: false, supports: [], reply: null, line: study.starter });
    const matched = completeMatch(
      { ...visit.draft, line: study.lines[expected] as string },
      {
        unit: "U01",
        firstDay: "2026-03-01",
        matchedDay: "2026-03-01",
        result: expected === 5 ? "guided" : "independent",
        take: expected,
        supports: expected === 5 ? ["tip"] : [],
      },
    );
    expect(matched).toMatchObject({ helped: false, supports: [], replay: true });
    saveLine(study, { ...matched, reply: "a different idea" }, String(day), memory);
    const resumed = readLine(study, expected, String(day), memory);
    expect(resumed).toMatchObject({ take: expected, replay: true, reply: "a different idea" });
    current = expected;
  }
});

test("the saved first match keeps earlier support without importing it into a later replay", () => {
  const draft = {
    ...freshLine(reviewStudy),
    line: "my line",
    setup: "blank" as const,
    supports: ["solo" as const],
  };
  const prior = {
    unit: "U02",
    take: draft.take,
    firstDay: "2026-10-12",
    matchedDay: null,
    result: "retry" as const,
    setup: "starter" as const,
    supports: ["example" as const],
  };
  expect(completeMatch(draft, prior)).toMatchObject({
    reply: draft.line,
    setup: "starter",
    helped: true,
    supports: ["solo", "example"],
  });
  const saved = { ...prior, result: "guided" as const, matchedDay: "2026-10-12" };
  expect(completeMatch(draft, saved)).toEqual({ ...draft, reply: draft.line, replay: true });
  expect(completeMatch(draft, { ...prior, take: draft.take + 1 })).toEqual({ ...draft, reply: draft.line });
  const { setup: _setup, supports: _supports, ...legacy } = prior;
  const older = completeMatch(draft, legacy);
  expect(older.helped).toBe(true);
  expect(older.setup).toBeUndefined();
  expect(older.supports).toBeUndefined();
});

test("a due visit starts a fresh part without replacing the saved replies until the learner writes", () => {
  const s = reviewStudy;
  const memory = store();
  const call = 'note("g4 d4")';
  const a = {
    ...freshLine(s),
    setup: "blank" as const,
    line: call,
    reply: 'note("d4 a4")',
    supports: ["solo" as const],
    reflection: "First ending",
  };
  const b = { ...switchReply(a), reply: 'note("e4 g4")', reflection: "Other ending" };
  saveLine(s, b, "yesterday", memory);
  const open = (due: boolean) => readVisit(s, { previous: 0, day: "today", attempted: [0, 1], due }, memory);
  expect(open(false).draft).toEqual(b);
  const fresh = open(true);
  expect(fresh.draft).toEqual(freshLine(s, 0, [0, 1]));
  expect(fresh.draft.take).toBe(2);
  expect(fresh.previous).toEqual(b);
  expect(open(false).draft).toEqual(b);
  const edited = { ...fresh.draft, line: 'note("f4' };
  saveLine(s, edited, "today", memory, fresh.previous);
  const resumed = open(true);
  expect(resumed.draft).toEqual(edited);
  expect(resumed.previous).toEqual(b);
  if (!resumed.previous) throw Error("Missing prior reply");
  expect(switchReply(resumed.previous)).toMatchObject(a);
  // The learner looked back at an earlier reply, then closed the room mid-review.
  saveLine(s, b, "today", memory, edited);
  expect(open(false).draft).toEqual(b);
  expect(open(true)).toEqual({ draft: edited, previous: b });
  expect(memory.values.get("oak.listening.write.synthetic")).not.toContain(JSON.stringify(s.lines[2]));
});

test("a due visit keeps unfinished edits, including a retry on the last scheduled take and phrasing", () => {
  const s = reviewStudy;
  const memory = store();
  const edited = { ...freshLine(s), line: 'note("g4', helped: true, listenAt: 0.5 };
  const open = () => readVisit(s, { previous: 0, day: "today", attempted: [0], due: true }, memory);
  saveLine(s, edited, "yesterday", memory);
  expect(open().draft).toEqual(edited);
  const work = {
    ...freshLine(s),
    line: 'note("d4")',
    reply: 'note("c4")',
    phrasing: { code: 'note("g', at: 1 },
  };
  saveLine(s, work, "yesterday", memory);
  expect(open().draft).toEqual(work);
});

test("blank attempts cycle through every take once before returning to the first", () => {
  for (const study of writingStudies.values()) {
    let draft = freshLine(study);
    const heard = new Set<string>();
    for (let i = 0; i < study.lines.length; i++) {
      heard.add(takeLine(study, draft));
      draft = nextTake(study, { ...draft, line: "my tune", reply: "my answer", helped: true }, true);
      expect(draft).toMatchObject({ setup: "blank", line: "", reply: null, helped: false });
    }
    expect(heard.size).toBe(study.lines.length);
    expect(draft.take).toBe(0);
  }
});

const study = writingStudies.get("U02");
if (!study) throw Error("No second study");

test("A and B keep independent lengths, work in progress, and reasons within one matched take", () => {
  const s = writingStudies.get("U02");
  if (!s) throw Error();
  const storage = store();
  const line = s.lines[0] ?? "";
  const next = changeBrief(
    { ...freshLine(s), line, reply: 'note("b3")', reflection: "Let the bass take it.", replyBars: 3 },
    true,
  );
  const copy = switchReply(next);
  expect(copy.otherReply?.slot).toBe("A");
  expect(copy.reply).toBe(next.reply);
  expect(copy.replyBars).toBe(3);
  expect(copy.reflection).toBeUndefined();
  expect(copy.ownIdea).toBe(true);
  const changed = {
    ...changeBrief(copy, false),
    reply: 'note("a3',
    replyBars: 0,
    reflection: "Try a pause.",
  };
  saveLine(s, changed, undefined, storage);
  const read = readLine(s, undefined, undefined, storage);
  const a = switchReply(read);
  expect(a).toMatchObject(next);
  expect(a.otherReply).toEqual({ slot: "B", code: changed.reply, length: 0, note: changed.reflection });
  saveLine(s, a, undefined, storage);
  const b = switchReply(readLine(s, undefined, undefined, storage));
  expect(b.reply).toEqual(changed.reply);
  expect(b.reflection).toBe(changed.reflection);
  expect(b.replyBars).toBeUndefined();
  expect(b.ownIdea).toBeUndefined();
  expect(nextTake(s, b, true).otherReply).toBeUndefined();
  expect(nextTake(s, b, true).ownIdea).toBeUndefined();
});

test("the other reply survives overnight when the active reply is back to the original call", () => {
  const memory = store();
  const original = { ...freshLine(s), line, reply: line };
  const a = { ...original, reply: 'note("b3', reflection: "Try a lower answer.", replyBars: 2 };
  const b = { ...switchReply(a), reply: line };
  saveLine(s, b, "today", memory);
  const resumed = readLine(s, b.take, "tomorrow", memory);
  expect(resumed).toEqual(b);
  expect(switchReply(resumed)).toMatchObject(a);
  // Two untouched copies should still make way for a fresh call.
  saveLine(s, switchReply(original), "today", memory);
  expect(readLine(s, b.take, "tomorrow", memory)).toEqual(freshLine(s, b.take));
});

test("a matched rhythm can be restored only for the same recording and unfinished take", () => {
  const s = writingStudies.get("U02");
  if (!s) throw Error("No second study");
  const memory = store();
  const rhythmLine = 'note("c3 c3")';
  const draft = { ...withSupports(freshLine(s), "rhythm"), line: 'note("d4 c3")', rhythmLine };
  saveLine(s, draft, "2026-03-19", memory);
  expect(readLine(s, undefined, "2026-03-19", memory)).toMatchObject(draft);
  expect(readLine({ ...s, lines: ['note("d4")'] }, 0, "2026-03-19", memory)).not.toHaveProperty("rhythmLine");
  expect(nextTake(s, draft)).not.toHaveProperty("rhythmLine");
  saveLine(s, { ...draft, reply: draft.line }, "2026-03-19", memory);
  expect(readLine(s, 0, "2026-03-19", memory)).not.toHaveProperty("rhythmLine");
});
const s = study;
const line = s.lines[0] as string;
test("a private phrasing study keeps the original match, its supports and a separate reply", () => {
  const memory = store();
  const short = `${line}.clip(.2)`;
  const initial = { ...freshLine(s), line: short, reply: short, firstPlay: short };
  const working = { ...initial, phrasing: { code: line, at: 0.75 } };
  saveLine(s, working, "yesterday", memory);
  expect(readLine(s, 0, "today", memory)).toEqual(working);
  expect(withSupports(working, "bar", "correction")).toBe(working);
  expect(finishPhrasing(working, false)).toEqual(initial);
  expect(finishPhrasing(working, true)).toEqual({
    ...initial,
    line,
    reply: line,
    phrasing: "matched",
  });
  const personal = { reply: 'note("e4 ~ a4 a4")', reflection: "A gap gives the last two notes room." };
  const kept = finishPhrasing({ ...working, ...personal }, true);
  expect(kept).toEqual({ ...initial, line, ...personal, phrasing: "matched" });
  saveLine(s, kept, "today", memory);
  expect(readLine(s, 0, "today", memory)).toEqual(kept);
  const changed = { ...s, lines: [s.lines[2] as string, ...s.lines.slice(1)] };
  expect(readLine(changed, 0, "today", memory)).not.toHaveProperty("phrasing");
  expect(nextTake(s, working)).toEqual({ ...freshLine(s, 0), priorMatch: { take: 0, supports: [] } });
});
test("closing the panel keeps the last missed location through a correction, without storing the answer", () => {
  const memory = store();
  const draft = { ...freshLine(s), line: 'note("g4")', helped: true, listenAt: 1.75 };
  saveLine(s, draft, "2026-03-19", memory);
  expect(readLine(s, 0, "2026-03-19", memory)).toEqual(draft);
  expect([...memory.values.values()][0]).not.toContain(JSON.stringify(line));
  expect(readLine(s, 0, "2026-03-20", memory)).toEqual(freshLine(s, 0));
});
test("an original reply survives a change of day and an unfinished edit stays editable", () => {
  const memory = store();
  const draft = {
    ...freshLine(s),
    line,
    replyBars: 3,
    reflection: "Keep a short rest after beat two.",
    reply: 'mel: note("a4',
  };
  saveLine(s, draft, "2026-03-19", memory);
  expect(readLine(s, 0, "2026-03-20", memory)).toEqual(draft);
  saveLine(s, { ...draft, replyBars: 17 }, "2026-03-19", memory);
  expect(readLine(s, 0, "2026-03-19", memory)).not.toHaveProperty("replyBars");
  saveLine(s, { ...draft, reply: line }, "2026-03-19", memory);
  expect(readLine(s, 0, "2026-03-20", memory)).toEqual(freshLine(s, 0));
});
test("an invalid call cannot reopen the composer as a successful match", () => {
  const memory = store();
  const bad = "not a pattern";
  saveLine(s, { ...freshLine(s), line: bad, reply: bad }, "today", memory);
  expect(readLine(s, 0, "today", memory)).toMatchObject({ line: bad, reply: null, helped: true });
  saveLine(s, { ...freshLine(s), line, reply: line }, "today", memory);
  const updated = { ...s, lines: [s.lines[2] as string, ...s.lines.slice(1)] };
  expect(readLine(updated, 0, "today", memory)).toMatchObject({ line, reply: null, helped: true });
  memory.values.set("oak.listening.write.U02", "null");
  expect(readLine(s, 0, "today", memory)).toEqual(freshLine(s, 0));
});

test("when a correction is followed by a fresh independent match, the next take remembers only the later listen", () => {
  const memory = store();
  const first = nextTake(s, { ...freshLine(s), line, reply: line, helped: true, supports: ["correction"] });
  expect(first.priorMatch).toEqual({ take: 0, supports: ["correction"] });
  const second = nextTake(s, { ...first, line, reply: line });
  expect(second.priorMatch).toEqual({ take: 1, supports: [] });
  saveLine(s, second, "day", memory);
  expect(readLine(s, 0, "day", memory).priorMatch).toEqual(second.priorMatch);
  expect(readLine(s, 0, "later", memory).priorMatch).toBeUndefined();
  expect(second.supports).toEqual([]);
});

test("a revised opening keeps existing music, pitch cue and reply together until a fresh take", async () => {
  const { previousLines } = await import("./previous.ts");
  const { openingNote } = await import("./support.ts");
  for (const [unit, lines] of Object.entries(previousLines)) {
    const study = writingStudies.get(unit);
    if (!study) throw new Error(unit);
    for (const [take, old] of lines.entries()) {
      if (!old) continue;
      const previous = { ...study, lines: study.lines.map((l, i) => (take === i ? old : l)) };
      const memory = store();
      const reply = 'mel: note("d4 c4")';
      saveLine(
        previous,
        { ...freshLine(previous), take, line: old, reply, reflection: "I changed the ending." },
        "yesterday",
        memory,
      );
      const draft = readLine(study, take, "today", memory);
      expect(draft.reply).toBe(reply);
      expect(draft.reflection).toBe("I changed the ending.");
      expect(takeLine(study, draft)).toBe(old);
      const fresh = study.lines[take] as string;
      expect(old).not.toBe(fresh);
      if (unit === "U04" && take === 0) {
        expect(openingNote(old)).toBe("g4");
        expect(openingNote(fresh)).toBe("g4");
        expect(takeLine(study, draft)).toContain("a4 ~ e5 c5");
        expect(fresh).toContain("c5 ~ a4 e5");
      } else if (unit !== "J4") expect(openingNote(old)).not.toBe(openingNote(fresh));
      const next = nextTake(study, draft);
      expect(takeLine(study, next)).toBe(study.lines[next.take] as string);
    }
  }
});

test("the first full draft stays with its take and never accompanies a different line to learn", () => {
  const memory = store();
  const firstPlay = 'note("g4 d4")';
  const draft = { ...freshLine(s), line, firstPlay, firstSupports: [], reply: line };
  saveLine(s, draft, "2026-03-19", memory);
  expect(readLine(s, 0, "2026-03-19", memory).firstPlay).toEqual(firstPlay);
  expect(readLine(s, 0, "2026-03-19", memory).firstSupports).toEqual([]);
  expect(readLine({ ...s, lines: ['note("d4")'] }, 0, "2026-03-19", memory).firstPlay).toBeUndefined();
  expect(nextTake(s, draft)).not.toHaveProperty("firstPlay");
});

test("a blank take keeps no notes from the last draft, and optional setup preserves new work", () => {
  const memory = store();
  const prev = { ...freshLine(s), line, reply: line, helped: true };
  const blank = nextTake(s, prev, true);
  expect(blank).toMatchObject({
    take: 1,
    setup: "blank",
    line: "",
    reply: null,
    helped: false,
    supports: [],
  });
  expect(showStarter(s, blank)).toMatchObject({ setup: "starter", line: s.starter });
  const mine = { ...blank, line: 'note("d4 e4")' };
  saveLine(s, mine, "now", memory);
  const resumed = readLine(s, 0, "now", memory);
  expect(resumed).toEqual(mine);
  expect(showStarter(s, resumed)).toEqual({ ...mine, setup: "starter" });
  const next = nextTake(s, { ...resumed, reply: mine.line });
  expect(next.priorMatch).toEqual({ take: 1, supports: [], setup: "blank" });
  expect(next.setup).toBe("starter");
});
