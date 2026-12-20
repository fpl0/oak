import { describe, expect, test } from "bun:test";
import { R } from "@oak/content-kit";
import { notate, parseNoteList, staffHostInput, toNoteList } from "@oak/notation";
import { METERS } from "@oak/theory";
import { checkAbc } from "../../../packages/notation/corpus/harness.ts";
import { checkedScore } from "./score-passage.ts";

const C = { tonic: "C", mode: "major" } as const;
const G = { tonic: "G", mode: "major" } as const;
const D = { tonic: "D", mode: "major" } as const;
function print(p: ReturnType<typeof checkedScore>) {
  return notate(
    staffHostInput(
      {
        events: p.events,
        bars: p.bars,
        meter: METERS[p.meter],
        key: p.keySpec,
        staff: "treble",
        ...p.excerpt,
      },
      { swing: p.swing },
    ),
    { barNumbers: true, barsPerLine: 4 },
  );
}
describe("the checked part of a score", () => {
  test("a middle phrase starts on its pickup, not on beat 1, and keeps its source bar numbers", () => {
    const events = parseNoteList(
      "C4:1 | D4:1 | E4:1 | F4:1 | A4:2. G4:4 | C5:1 | A4:1 | G4:1 | F#4:2. B4:4 | C4:1",
    );
    const p = checkedScore(
      events,
      { meter: "4/4", key: C, bars: 12, pickup: { units: [1, 1] } },
      [5, 8],
      true,
    );
    // No A4 on beat 1 of bar 4. No B4 in the following phrase.
    expect(p.events.map((e) => R.str(e.onset))).toEqual(["19/4", "5", "6", "7", "8"]);
    const { score, abc } = print(p);
    expect(score.pickup).toBe(true);
    expect(score.warnings).toEqual([]);
    expect(abc.idMap.map((e) => [e.bar, e.beat])).toEqual([
      [4, 4],
      [5, 1],
      [6, 1],
      [7, 1],
      [8, 1],
    ]);
    expect(checkAbc(abc.abc).barTotals[0]?.[0]).toEqual([1 / 4, 1, 1, 1, 3 / 4]);
    expect(checkAbc(abc.abc).barNumbers).toEqual([4]);
  });
  test("the opening and final bars balance in a waltz, including a half-beat pickup", () => {
    const events = parseNoteList("r:2 r:8 G4:8 | C5:2. | C5:2 C5:8 G4:8", { meter: METERS["3/4"] });
    const p = checkedScore(
      events,
      { meter: "3/4", key: C, bars: 4, pickup: { units: [1, 2] } },
      [1, 2],
      true,
    );
    const { abc } = print(p);
    expect(abc.idMap[0]?.beat).toBe(3.5);
    expect(abc.idMap[0]?.bar).toBe(0);
    expect(checkAbc(abc.abc).barTotals[0]?.[0]).toEqual([1 / 8, 3 / 4, 5 / 8]);
  });
  test("a held note reaches the next excerpt and the key signature follows the song", () => {
    const events = parseNoteList("C4:1 | F#4:1~ | F#4:2 G4:2 | D4:1 | C4:1");
    const p = checkedScore(
      events,
      {
        meter: "4/4",
        key: C,
        bars: 5,
        keyPlan: [
          { bar: 2, key: G },
          { bar: 4, key: D },
        ],
      },
      [3, 4],
      true,
    );
    expect(p.keySpec).toEqual(G);
    expect(p.excerpt.endsPiece).toBe(false);
    const { score, abc } = print(p);
    expect(toNoteList(score)).toBe("F#4:2 G4:2 | D4:1");
    expect(abc.abc).toContain("[K:D]");
    expect(abc.idMap.map((e) => e.bar)).toEqual([3, 3, 4]);
  });
});
