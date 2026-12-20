import { describe, expect, test } from "bun:test";
import { createRegistry, DEFAULT_PROFILE } from "@oak/drills";
import { renderToStaticMarkup } from "react-dom/server";
import { decks, families } from "../../../content/families.ts";
import { RehabRunner } from "./RehabRunner.tsx";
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
});
