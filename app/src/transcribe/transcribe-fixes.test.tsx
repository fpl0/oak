import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { TransportBar } from "../ui/kit/Transport.tsx";
import { AnalysisStage } from "./AnalysisStage.tsx";
import { BarTimeline } from "./SourceView.tsx";
import { TransportControls } from "./TransportControls.tsx";
import type { TranscribeTransport, TransportState } from "./transport.ts";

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

const baseState = (over: Partial<TransportState> = {}): TransportState => ({
  ready: true,
  playing: false,
  time: 0,
  durationS: 8,
  rate: 1,
  semitones: 0,
  cents: null,
  loop: null,
  side: "source",
  mine: { kind: "none" },
  mineBlocked: null,
  realism: 0,
  realismApplied: true,
  sourceTracks: [],
  kind: "pattern",
  ...over,
});

const fakeTransport = (onLoop: (l: { startS: number; endS: number } | null) => void): TranscribeTransport =>
  ({
    state: baseState(),
    canSeek: true,
    subscribe: () => () => {},
    play: async () => {},
    pause: () => {},
    toggle: async () => {},
    seek: () => {},
    setRate: () => {},
    setSemitones: () => {},
    setCents: () => {},
    setLoop: onLoop,
    setSide: () => {},
    setMineCode: async () => {},
    setSourceMutes: () => {},
    dispose: () => {},
  }) as unknown as TranscribeTransport;

describe("Transcribe transport & BarTimeline UX fixes", () => {
  test("clicking the , and . speed buttons steps speed down from 100 % and back up", () => {
    const changes: number[] = [];
    act(() => {
      root.render(
        <TransportBar
          label="Transport"
          playing={false}
          onPlayToggle={() => {}}
          rate={{ value: 1, min: 0.25, max: 1, keys: [",", "."], onChange: (v) => changes.push(v) }}
        />,
      );
    });
    const slower = box.querySelector<HTMLButtonElement>('button[aria-label="Slower (,)"]');
    const faster = box.querySelector<HTMLButtonElement>('button[aria-label="Faster (.)"]');
    expect(slower).not.toBeNull();
    expect(faster).not.toBeNull();
    expect(slower?.disabled).toBe(false);
    expect(faster?.disabled).toBe(true); // already at 100 %
    // High-contrast enabled styling with clearly distinct disabled styling on , and . buttons.
    expect(slower?.className).toContain("text-text");
    expect(slower?.className).toContain("bg-control");
    expect(slower?.className).toContain("border-control-border");
    expect(faster?.className).toContain("disabled:text-text-3");
    expect(faster?.className).toContain("disabled:bg-surface-2");

    act(() => slower?.click());
    expect(changes).toEqual([0.95]);
  });

  test("TransportControls displays inline loopNotice status when [ or ] cannot set a loop edge", () => {
    act(() => {
      root.render(
        <TransportControls
          onPlay={() => {}}
          onSide={() => {}}
          state={baseState()}
          grid={null}
          loopNotice="Play or move the playhead past A before pressing ], or press L to loop one bar."
          onRate={() => {}}
          onSemitones={() => {}}
          onCents={() => {}}
          onToggleLoop={() => {}}
          onSetPoint={() => {}}
        />,
      );
    });
    const notice = box.querySelector('[data-testid="loop-notice"]');
    expect(notice?.getAttribute("role")).toBe("status");
    expect(notice?.textContent).toContain("press L to loop one bar");
    expect(box.querySelector('[data-testid="tr-ab"]')).not.toBeNull();
  });

  test("TransportControls omits AbSwitch when onSide is not provided", () => {
    act(() => {
      root.render(
        <TransportControls
          onPlay={() => {}}
          state={baseState()}
          grid={null}
          onRate={() => {}}
          onSemitones={() => {}}
          onCents={() => {}}
          onToggleLoop={() => {}}
          onSetPoint={() => {}}
        />,
      );
    });
    expect(box.querySelector('[data-testid="tr-ab"]')).toBeNull();
  });

  test("BarTimeline places feel/clave labels in a non-overlapping row above marks and toggles off a single-bar loop on click", () => {
    const loops: ({ startS: number; endS: number } | null)[] = [];
    const transport = fakeTransport((l) => loops.push(l));

    // Render with bar 2 (cycle 1: 2s..4s in 8s 4-bar piece) already looped, plus section marks and swing/clave labels.
    act(() => {
      root.render(
        <BarTimeline
          transport={transport}
          state={baseState({ loop: { startS: 2, endS: 4 } })}
          bars={4}
          pickup={false}
          marks={[
            { cycle: 0, text: "A", kind: "section" },
            { cycle: 3, text: "Turnaround", kind: "section" },
          ]}
          meter="4/4"
          feel="swing"
          clave={{ family: "son", direction: "3-2" }}
        />,
      );
    });

    // feelLabel and claveLabel are in a non-absolute flex row separate from the relative marks row.
    const swing = box.querySelector<HTMLElement>('[data-testid="swing-label"]');
    const clave = box.querySelector<HTMLElement>('[data-testid="clave-label"]');
    expect(swing?.textContent).toBe("Swing 8ths");
    expect(clave?.textContent).toContain("3-2");
    expect(swing?.parentElement?.className).not.toContain("absolute");

    // Clicking the already-looped single bar (bar index 1 = x at 37.5% of timeline width) clears the loop.
    const timeline = box.querySelector<HTMLDivElement>('[data-testid="bar-timeline"]');
    expect(timeline).not.toBeNull();
    if (timeline) {
      timeline.setPointerCapture = () => {};
      timeline.getBoundingClientRect = () =>
        ({
          left: 0,
          top: 0,
          width: 400,
          height: 112,
          right: 400,
          bottom: 112,
          x: 0,
          y: 0,
          toJSON() {},
        }) as DOMRect;
      act(() => {
        timeline.dispatchEvent(
          new PointerEvent("pointerdown", { clientX: 150, pointerId: 1, bubbles: true }),
        );
        timeline.dispatchEvent(new PointerEvent("pointerup", { clientX: 150, pointerId: 1, bubbles: true }));
      });
    }
    expect(loops).toEqual([null]);
  });

  test("BarTimeline labels 4/4 swing16 as Swing 16ths (never compound) and sizes 2-bar marks from next mark span", () => {
    act(() => {
      root.render(
        <BarTimeline
          transport={fakeTransport(() => {})}
          state={baseState({ durationS: 16 })}
          bars={8}
          pickup={false}
          marks={[
            { cycle: 0, text: "A", kind: "section" },
            { cycle: 2, text: "B", kind: "section" },
            { cycle: 6, text: "C", kind: "section" },
          ]}
          meter="4/4"
          feel="swing16"
        />,
      );
    });

    const feel = box.querySelector<HTMLElement>('[data-testid="swing-label"]');
    expect(feel?.textContent).toBe("Swing 16ths (2:1)");
    expect(feel?.textContent).not.toContain("each in three");

    const marks = [...box.querySelectorAll<HTMLElement>('[data-testid="timeline-marks"] .relative > span')];
    expect(marks.map((el) => el.style.maxWidth)).toEqual(["25%", "50%", "25%"]);
  });

  test("AnalysisStage reveal clears stale form error marks and formText", () => {
    act(() => {
      root.render(
        <AnalysisStage
          source={{
            key: { tonic: "C", mode: "major" },
            bars: 8,
            chords: [{ bar: 1, beat: 0, symbol: "Dm7", numeral: "ii7" }],
            iiVs: [],
            sections: [
              { label: "A", bars: [1, 4] },
              { label: "B", bars: [5, 8] },
            ],
          }}
        />,
      );
    });

    const checkBtn = box.querySelector<HTMLButtonElement>('[data-testid="analysis-check"]');
    expect(checkBtn).not.toBeNull();
    act(() => checkBtn?.click());
    expect(box.querySelector('[data-testid="analysis-form-text"]')).not.toBeNull();

    const revealBtn = box.querySelector<HTMLButtonElement>('[data-testid="analysis-reveal"]');
    expect(revealBtn).not.toBeNull();
    act(() => revealBtn?.click());
    expect(box.querySelector('[data-testid="analysis-form-text"]')).toBeNull();
    expect(box.querySelector('[data-mark="issue"]')).toBeNull();
  });
});
