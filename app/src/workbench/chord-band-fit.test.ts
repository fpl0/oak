import { describe, expect, test } from "bun:test";
import { fitsChordRegion, measureChordBand } from "./PianoRoll.tsx";

interface FakeChild {
  cls: string;
  rect: { right: number; width: number; height: number };
}

function fakeRegion(opts: {
  clientWidth: number;
  boxRight: number;
  boxWidth?: number;
  children: FakeChild[];
  byFit?: Record<string, { scrollWidth: number; childRight: Record<string, number> }>;
}) {
  const dataset: Record<string, string> = {};
  const childObjs = opts.children.map((c) => ({
    cls: c.cls,
    getBoundingClientRect() {
      const fit = dataset.fit ?? "all";
      const hidden =
        fit === "none" ||
        ((fit === "numeral" || fit === "numeral-compact") && c.cls !== "oak-chord-rn") ||
        (fit === "compact" && c.cls !== "oak-chord-symbol") ||
        (fit === "symbol" && c.cls !== "oak-chord-symbol");
      if (hidden) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
      const override = opts.byFit?.[fit]?.childRight[c.cls];
      return {
        left: 0,
        top: 0,
        right: override ?? c.rect.right,
        bottom: c.rect.height,
        width: c.rect.width,
        height: c.rect.height,
      };
    },
  }));
  const li = {
    dataset,
    clientWidth: opts.clientWidth,
    get scrollWidth() {
      const fit = dataset.fit ?? "all";
      return opts.byFit?.[fit]?.scrollWidth ?? opts.clientWidth;
    },
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      right: opts.boxRight,
      bottom: 20,
      width: opts.boxWidth ?? opts.clientWidth,
      height: 20,
    }),
    children: childObjs,
    querySelector(sel: string) {
      const cls = sel.replace(/^\./, "");
      return childObjs.find((c) => c.cls === cls) ?? null;
    },
  };
  return li as unknown as HTMLElement;
}

describe("fitsChordRegion", () => {
  test("rejects scrollWidth > clientWidth even by 0.5px", () => {
    const li = fakeRegion({
      clientWidth: 40,
      boxRight: 140,
      children: [{ cls: "oak-chord-rn", rect: { right: 135, width: 35, height: 14 } }],
      byFit: { all: { scrollWidth: 40.5, childRight: {} } },
    });
    li.dataset.fit = "all";
    expect(fitsChordRegion(li)).toBe(false);
  });

  test("rejects child glyph overhang within 2px of region right edge even when scrollWidth <= clientWidth", () => {
    const li = fakeRegion({
      clientWidth: 40,
      boxRight: 140,
      children: [{ cls: "oak-chord-rn", rect: { right: 139, width: 39, height: 14 } }],
    });
    expect(fitsChordRegion(li)).toBe(false);

    const ok = fakeRegion({
      clientWidth: 40,
      boxRight: 140,
      children: [{ cls: "oak-chord-rn", rect: { right: 138, width: 38, height: 14 } }],
    });
    expect(fitsChordRegion(ok)).toBe(true);
  });
});

describe("measureChordBand", () => {
  test("numeral-only mode steps down to numeral-compact instead of jumping straight to blank", () => {
    const li = fakeRegion({
      clientWidth: 36,
      boxRight: 136,
      children: [{ cls: "oak-chord-rn", rect: { right: 136, width: 36, height: 14 } }],
      byFit: {
        all: { scrollWidth: 44, childRight: { "oak-chord-rn": 144 } },
        rn: { scrollWidth: 40, childRight: { "oak-chord-rn": 140 } },
        numeral: { scrollWidth: 38, childRight: { "oak-chord-rn": 138 } },
        "numeral-compact": { scrollWidth: 32, childRight: { "oak-chord-rn": 132 } },
      },
    });
    const ul = { querySelectorAll: () => [li] } as unknown as HTMLElement;
    measureChordBand(ul, { symbols: false, romans: true });
    expect(li.dataset.fit).toBe("numeral-compact");
  });

  test("falls back to none when even numeral-compact overflows", () => {
    const li = fakeRegion({
      clientWidth: 20,
      boxRight: 120,
      children: [{ cls: "oak-chord-rn", rect: { right: 125, width: 25, height: 14 } }],
      byFit: {
        all: { scrollWidth: 36, childRight: { "oak-chord-rn": 136 } },
        rn: { scrollWidth: 32, childRight: { "oak-chord-rn": 132 } },
        numeral: { scrollWidth: 28, childRight: { "oak-chord-rn": 128 } },
        "numeral-compact": { scrollWidth: 24, childRight: { "oak-chord-rn": 124 } },
      },
    });
    const ul = { querySelectorAll: () => [li] } as unknown as HTMLElement;
    measureChordBand(ul, { symbols: false, romans: true });
    expect(li.dataset.fit).toBe("none");
  });
});
