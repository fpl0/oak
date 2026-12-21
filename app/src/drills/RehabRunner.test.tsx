import { describe, expect, test } from "bun:test";
import { DrillTrialRecordSchema, type Trial } from "@oak/api";
import { createRegistry, DEFAULT_PROFILE } from "@oak/drills";
import { renderToStaticMarkup } from "react-dom/server";
import { decks, families } from "../../../content/families.ts";
import { answerForRehabChoice, RehabRunner } from "./RehabRunner.tsx";
import type { DrillData } from "./use-drill-data.ts";

describe("RehabRunner", () => {
  test("renders Stage 1 same-root A/B compare with distinguishing note and no exclamation marks", () => {
    const registry = createRegistry(families, decks);
    const def = families.find((f) => f.id === "fam.chd.quality-7th")!;
    const data = {
      registry,
      defs: new Map(families.map((f) => [f.id, f])),
      states: new Map(),
      cards: new Map(),
      profile: DEFAULT_PROFILE,
      reviewTimeZone: "UTC",
      solfege: "numbers",
      voice: null,
      completed: new Set<string>(),
      content: { families, decks },
    } as unknown as DrillData;

    const html = renderToStaticMarkup(
      <RehabRunner def={def} data={data} level={2} pair={["m7b5", "m7"]} onDone={() => {}} />,
    );
    expect(html).toContain('data-testid="rehab-runner"');
    expect(html).toContain('data-stage="compare"');
    expect(html).toContain('data-testid="rehab-compare-a"');
    expect(html).toContain('data-testid="rehab-compare-b"');
    expect(html).toContain('data-testid="rehab-diff-note"');
    expect(html).toContain("♭5");
    expect(html).not.toContain("!");
  });

  test("answerForRehabChoice produces schema-valid DrillTrialRecord answers for every answer shape", () => {
    const mk = (expected: Trial["expected"]) => ({ expected }) as Trial;
    expect(answerForRehabChoice(mk({ choice: ["dorian"] }), "minor")).toEqual({ choice: ["minor"] });
    expect(answerForRehabChoice(mk({ qualities: ["m7b5"] }), "dim7")).toEqual({ qualities: ["dim7"] });
    expect(answerForRehabChoice(mk({ degrees: ["3"] }), "4")).toEqual({ degrees: ["4"] });
    expect(answerForRehabChoice(mk({ rn: ["IV"] }), "V")).toEqual({ rn: ["V"] });
    expect(answerForRehabChoice(mk({ text: ["F4"] }), "G4")).toEqual({ text: ["G4"] });
    expect(answerForRehabChoice(mk({ grouping: [2, 2, 3] }), "3+2+2")).toEqual({ grouping: [3, 2, 2] });

    const parsed = DrillTrialRecordSchema.parse({
      idx: 0,
      familyId: "fam.chd.quality-7th",
      seed: 42,
      level: 2,
      category: "m7b5",
      params: {},
      response: {
        answer: answerForRehabChoice(mk({ qualities: ["m7b5"] }), "dim7"),
        taps: null,
        sung: null,
        skipped: false,
      },
      credit: 0,
      correct: false,
      rtMs: 500,
      replays: 0,
      confusion: ["m7b5", "dim7"],
      centsError: null,
      at: "2026-12-20T12:00:00.000Z",
    });
    expect(parsed.response.answer).toEqual({ qualities: ["dim7"] });
  });
});
