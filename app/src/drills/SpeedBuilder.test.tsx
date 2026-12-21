import { describe, expect, test } from "bun:test";
import { createRegistry, DEFAULT_PROFILE } from "@oak/drills";
import { renderToStaticMarkup } from "react-dom/server";
import { decks, families } from "../../../content/families.ts";
import { SpeedBuilder } from "./SpeedBuilder.tsx";
import type { DrillData } from "./use-drill-data.ts";

describe("SpeedBuilder", () => {
  test("renders unrated practice ramp badge at 70% tempo with step controls and calm copy", () => {
    const registry = createRegistry(families, decks);
    const def = families.find((f) => f.id === "fam.rhy.echo")!;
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

    const html = renderToStaticMarkup(<SpeedBuilder def={def} data={data} level={1} startPct={0.7} />);
    expect(html).toContain('data-testid="speed-builder"');
    expect(html).toContain("70% tempo");
    expect(html).toContain('data-testid="speed-builder-bpm"');
    expect(html).toContain('data-testid="speed-builder-unrated"');
    expect(html).toContain("Practice ramp — counts toward mastery at 100%");
    expect(html).toContain("+5%");
    expect(html).toContain("+10%");
    expect(html).not.toContain("!");
  });

  test("renders multi-bar slice controls for fam.rhy.pulse", () => {
    const registry = createRegistry(families, decks);
    const def = families.find((f) => f.id === "fam.rhy.pulse")!;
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

    const html = renderToStaticMarkup(<SpeedBuilder def={def} data={data} level={1} startPct={0.7} />);
    expect(html).toContain('data-testid="speed-slice-all"');
    expect(html).toContain('data-testid="speed-slice-1"');
    expect(html).toContain('data-testid="speed-slice-4"');
  });
});
