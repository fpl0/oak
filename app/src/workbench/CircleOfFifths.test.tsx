import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { CircleOfFifths } from "./CircleOfFifths.tsx";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let box: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  box = document.createElement("div");
  document.body.appendChild(box);
  root = createRoot(box);
});

afterEach(() => {
  act(() => root.unmount());
  box.remove();
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("CircleOfFifths SVG framing & hub label fit", () => {
  test("uses padded viewBox and overflow:visible so outer ring and cardinal 3px strokes never clip", () => {
    act(() => {
      root.render(
        <CircleOfFifths
          current={{ tonic: "C", mode: "major" }}
          keys={[{ tonic: "C", mode: "major" }]}
          preview={null}
        />,
      );
    });
    const svg = box.querySelector<SVGSVGElement>("svg.oak-circle-svg");
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute("viewBox")).toBe("-4 -4 256 256");

    const css = readFileSync(join(import.meta.dir, "workbench.css"), "utf8");
    expect(css).toMatch(/\.oak-circle-svg\s*\{[^}]*overflow:\s*visible/s);
  });

  test("compacts longer mode hub labels and clamps very long labels inside the hub circle", () => {
    act(() => {
      root.render(
        <CircleOfFifths
          current={{ tonic: "F#", mode: "minor pentatonic" as never }}
          keys={[]}
          preview={null}
        />,
      );
    });
    const hub = box.querySelector<SVGTextElement>("text.oak-circle-center");
    expect(hub?.textContent).toBe("F♯ m pent");
    expect(hub?.getAttribute("class")).toContain("is-compact");
    expect(Number(hub?.getAttribute("textLength"))).toBeLessThanOrEqual(80);
    expect(hub?.getAttribute("lengthAdjust")).toBe("spacingAndGlyphs");
  });

  test("Workbench guards text input, Transcribe limits editor height and clears only the saved draft, SketchEditor reports errors", () => {
    const wb = readFileSync(join(import.meta.dir, "Workbench.tsx"), "utf8");
    expect(wb).toContain("if (!ab || !can.ab || textField || ev.repeat) return;");

    const css = readFileSync(join(import.meta.dir, "workbench.css"), "utf8");
    expect(css).toMatch(
      /\[data-testid="transcribe-project"\] \.oak-wb-editor \.cm-scroller\s*\{[^}]*max-height:/s,
    );

    const projectPage = readFileSync(join(import.meta.dir, "../transcribe/ProjectPage.tsx"), "utf8");
    expect(projectPage).toContain("setRegionDraft((current) => (current === next ? null : current))");

    const sketchEditor = readFileSync(join(import.meta.dir, "../studio/SketchEditor.tsx"), "utf8");
    expect(sketchEditor).toContain('toast.error("Couldn\'t rename the sketch", errorWords(e))');
    expect(sketchEditor).toContain('"Couldn\'t archive the sketch"');
  });
});
