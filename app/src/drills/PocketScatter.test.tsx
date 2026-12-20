import { describe, expect, test } from "bun:test";
import { microtimingSummary } from "@oak/drills";
import { renderToStaticMarkup } from "react-dom/server";
import { PocketScatter } from "./PocketScatter.tsx";

describe("PocketScatter", () => {
  test("renders accessible SVG dots and rushing/dragging headline", () => {
    const summary = microtimingSummary(
      [
        { targets: [0, 0.5, 1.0, 1.5], taps: [0.002, 0.498, 0.978, 1.505] },
        { targets: [0, 0.5, 1.0, 1.5], taps: [0.004, 0.502, 0.98, 1.499] },
      ],
      { meter: "4/4", cps: 0.5 },
    );
    const html = renderToStaticMarkup(<PocketScatter summary={summary} />);
    expect(html).toContain('data-testid="pocket-scatter"');
    expect(html).toContain('role="img"');
    expect(html).toContain('data-testid="pocket-dot"');
    expect(html.toLowerCase()).toContain("rushing");
    expect(html).toContain("beat 3");
  });

  test("returns empty markup when there are no matched points", () => {
    const summary = microtimingSummary([{ targets: [0, 0.5], taps: [] }], { meter: "4/4", cps: 0.5 });
    expect(renderToStaticMarkup(<PocketScatter summary={summary} />)).toBe("");
  });
});
