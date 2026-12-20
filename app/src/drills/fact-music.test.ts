import { describe, expect, test } from "bun:test";
import { parseRat, R } from "@oak/content-kit";
import { gradeFactCard } from "@oak/drills";
import { lintOak } from "@oak/grader";
import { evalHeadless } from "@oak/grader/testing";
import { parseNoteList } from "@oak/notation";
import { METERS } from "@oak/theory";
import { STAFF_NAMES } from "../../../content/decks/index.ts";
import { DIVISIONS, SUSPENSIONS } from "../../../content/decks/reading.ts";
import { toolbox } from "../../../content/toolbox.ts";
import { factMusic, staffPosition } from "./fact-music.ts";

describe("Read the beat", () => {
  for (const card of DIVISIONS.cards)
    test(card.id, async () => {
      const example = card.example;
      const music = factMusic(card);
      if (!example?.score || !music) throw Error("A division card needs a readable question");
      expect(music.abc).toContain(`M:${example.meter}`);
      expect(music.abc.includes("(3:2:3")).toBe(example.meter === "4/4");
      const meter = METERS[example.meter];
      const written = parseNoteList(example.score, { meter });
      const { events } = await evalHeadless(example.code, 1);
      const played = events.filter((e) => e.track === "mel");
      const pulses = events.filter((e) => e.track === "hats");
      expect(pulses.map((e) => R.toNum(parseRat(e.begin)))).toEqual(
        Array.from({ length: meter.unitsPerBar }, (_, i) => i / meter.unitsPerBar),
      );
      expect(played.map((e) => [e.midi, parseRat(e.begin), parseRat(e.end)])).toEqual(
        written.map((e) => [e.midi, e.onset, R.add(e.onset, e.dur)]),
      );
      for (const e of played) expect(music.sounding(R.toNum(parseRat(e.begin)))).toHaveLength(1);
      expect(music.sounding(1)).toEqual([]);
      if (card.id.endsWith("last-entry")) {
        expect(music.sounding(0.55)).toEqual([]);
        expect(music.sounding(0.72)).toHaveLength(1);
      }
      const half = written.map((e) => R.toNum(e.onset) * meter.unitsPerBar);
      const hits = pulses.map((_, b) => half.filter((t) => Math.floor(t) === b).length);
      const answer: Record<string, number> = {
        "first-three": hits.indexOf(3) + 1,
        "two-groups": meter.unitsPerBar,
        "held-at-end": hits[2] ?? -1,
        "two-not-three": hits.indexOf(2) + 1,
        "long-short": R.toNum(written[0]?.dur ?? [0, 1]) * 6,
        rest: hits.findIndex((_, b) => !half.includes(b)) + 1,
        "count-groups": hits.filter((n) => n === 3).length,
        "last-entry": Math.round((half[1] ?? 0) * 3) + 1,
      };
      expect(card.answer.text).toEqual([String(answer[card.id.slice("fact.division.".length)])]);
    });
});

describe("Suspended or added?", () => {
  for (const card of SUSPENSIONS.cards)
    test(card.id, async () => {
      const ex = card.example;
      if (!ex) throw Error("A fourth needs a matching example");
      const { events } = await evalHeadless(ex.code, 1);
      const notes = (t: number) =>
        events
          .filter((e) => R.toNum(parseRat(e.begin)) === t)
          .map((e) => Number(e.midi))
          .sort((a, b) => a - b);
      const [a, b] = [notes(0), notes(0.5)];
      expect(a.length).toBeGreaterThanOrEqual(3);
      const root = Number(a[0]);
      expect(b[0]).toBe(root);
      for (const voicing of [a, b]) expect(voicing).toContain(root + 7);
      expect(a.includes(root + 4)).toBe(!b.includes(root + 4));
      expect([...a, ...b]).toContain(root + 5);
      const answer = card.answer.text?.[0] ?? "";
      if (["sus", "add"].includes(answer)) {
        expect(a).toContain(root + 5);
        expect(b).toContain(root + 5);
        expect(answer).toBe(a.includes(root + 4) ? "add" : "sus");
        expect(gradeFactCard(card, { text: [answer.toUpperCase()] }, 0).correct).toBe(true);
        expect(gradeFactCard(card, { text: [answer === "sus" ? "add" : "sus"] }, 0).correct).toBe(false);
      } else {
        const changed = [...a, ...b].filter((m) => a.includes(m) !== b.includes(m));
        const pc = Number(parseNoteList(`${answer}4:1`)[0]?.midi) % 12;
        expect(changed.map((m) => m % 12)).toContain(pc);
      }
    });
});

test("staff names are accessible by position, with no printed answer on failure", () => {
  expect(staffPosition("treble", "C4")).toBe("first ledger line below");
  expect(staffPosition("bass", "C4")).toBe("first ledger line above");
  expect(staffPosition("bass", "G2")).toBe("line 1 from the bottom");
  expect(staffPosition("treble", "F5")).toBe("line 5 from the bottom");
  const descriptions = STAFF_NAMES.cards.map((c) => factMusic(c)?.description);
  expect(descriptions).not.toContain(undefined);
  expect(new Set(descriptions).size).toBe(STAFF_NAMES.cards.length);
});

test("every audible answer runs with the same checks as its Play button", () => {
  for (const card of [...DIVISIONS.cards, ...SUSPENSIONS.cards]) {
    if (!card.example) throw Error(card.id);
    const example = card.example;
    const lint = lintOak(
      example.code,
      { profile: "content", meter: example.meter, key: null, allowPreview: true, unlocked: new Set() },
      toolbox,
    );
    expect(lint.ok, card.id).toBe(true);
  }
});

test("factMusic names whole, half, dotted and sixteenth values cleanly with a safe fallback", () => {
  const mk = (score: string) =>
    factMusic({
      id: "fact.test",
      prompt: { text: "Test" },
      answer: { text: ["1"] },
      example: { code: 'note("c4")', meter: "4/4", bars: 1, score },
    } as never);
  expect(mk("C4:1")?.description).toBe("4/4. C4 whole");
  expect(mk("C4:2 r:2")?.description).toBe("4/4. C4 half, half rest");
  expect(mk("C4:2. C4:8 r:16 r:16")?.description).toBe(
    "4/4. C4 dotted half, C4 eighth, sixteenth rest, sixteenth rest",
  );
  expect(mk("C4:4")?.description).not.toContain("undefined");
});
