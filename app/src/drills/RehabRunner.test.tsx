import { describe, expect, test } from "bun:test";
import { DrillTrialRecordSchema, type Trial } from "@oak/api";
import {
  createRegistry,
  DEFAULT_PROFILE,
  generateRehabContrastTrials,
  gradeTrial,
  planRehabContrastSet,
} from "@oak/drills";
import { renderToStaticMarkup } from "react-dom/server";
import { decks, families } from "../../../content/families.ts";
import {
  answerForRehabChoice,
  canRunRehabButtons,
  RehabRunner,
  rehabChoicesForTrial,
} from "./RehabRunner.tsx";
import type { DrillData } from "./use-drill-data.ts";

describe("RehabRunner", () => {
  test("renders Stage 1 same-root A/B compare with distinguishing note and no exclamation marks", () => {
    const registry = createRegistry(families, decks);
    const def = families.find((f) => f.id === "fam.chd.quality-7th");
    if (!def) throw new Error("Missing fam.chd.quality-7th");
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

  test("answerForRehabChoice produces schema-valid DrillTrialRecord answers and normalizes deg.*/meter tokens", () => {
    const mk = (expected: Trial["expected"]) => ({ expected }) as Trial;
    expect(answerForRehabChoice(mk({ choice: ["dorian"] }), "minor")).toEqual({ choice: ["minor"] });
    expect(answerForRehabChoice(mk({ choice: ["2+3"] }), "5/4:2+3")).toEqual({ choice: ["2+3"] });
    expect(answerForRehabChoice(mk({ qualities: ["m7b5"] }), "dim7")).toEqual({ qualities: ["dim7"] });
    expect(answerForRehabChoice(mk({ degrees: ["3"] }), "4")).toEqual({ degrees: ["4"] });
    expect(answerForRehabChoice(mk({ degrees: ["#4"] }), "deg.s4")).toEqual({ degrees: ["#4"] });
    expect(answerForRehabChoice(mk({ degrees: ["b3"] }), "deg.b3")).toEqual({ degrees: ["b3"] });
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

  test("canRunRehabButtons gates all 65 families accurately across every level", () => {
    const registry = createRegistry(families, decks);
    const byKey = new Map<string, boolean>();

    for (const def of families) {
      if (def.generator.startsWith("mix.")) continue;
      const rt = registry.family(def.id);
      for (let li = 0; li < def.levels.length; li++) {
        const lvl = li + 1;
        const cats = def.levels[li]?.categories ?? [];
        const pair: [string, string] | null =
          cats.length >= 2 && cats[0] && cats[1] ? [cats[0], cats[1]] : null;
        const plan = planRehabContrastSet(rt, {
          setId: `rehab:check:${def.id}:${lvl}`,
          categories: pair,
          level: lvl,
          openCategories: cats,
          profile: DEFAULT_PROFILE,
        });
        const trials = generateRehabContrastTrials(rt, plan, DEFAULT_PROFILE, cats);
        const usable = canRunRehabButtons(rt, plan, trials, cats, DEFAULT_PROFILE);
        byKey.set(`${def.id}:${lvl}`, usable);

        if (usable) {
          for (const trial of trials) {
            const choices = rehabChoicesForTrial(def, plan, cats, trial);
            const credits = choices.map(
              (c) =>
                gradeTrial(
                  rt,
                  trial,
                  { answer: answerForRehabChoice(trial, c), rtMs: 500, replays: 0 },
                  DEFAULT_PROFILE,
                ).credit,
            );
            expect(credits.some((cr) => cr >= 0.8)).toBe(true);
            expect(credits.some((cr) => cr < 0.8)).toBe(true);
          }
        }
      }
    }

    // Button-compatible categorical contrast families.
    for (const key of [
      "fam.chd.quality-7th:2",
      "fam.key.mode:1",
      "fam.deg.fet-major:1",
      "fam.deg.fet-major:2",
      "fam.deg.fet-major:3",
      "fam.deg.fet-major:4",
      "fam.deg.fet-chromatic:1",
      "fam.rhy.odd-grouping:1",
      "fam.int.isolated:1",
      "fam.har.cadence:1",
      "fam.har.cadence:2",
      "fam.har.cadence:3",
    ]) {
      expect({ key, usable: byKey.get(key) }).toEqual({ key, usable: true });
    }

    // Non-button families must delegate to DrillRunner.
    for (const key of [
      "fam.rhy.echo:1",
      "fam.deg.sing:1",
      "fam.not.read:1",
      "fam.deg.fet-major:5",
      "fam.deg.fet-major:6",
      "fam.rhy.count:1",
    ]) {
      expect({ key, usable: byKey.get(key) }).toEqual({ key, usable: false });
    }
  });
});
