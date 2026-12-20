// Isolated DOM checks for the recording controls. No file, device, server or learner is used.
import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { TranscriptionDetail } from "@oak/api";
import type { ReactNode } from "react";
import type { TransportState } from "./transport.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const writes: unknown[] = [];
const mutation = () => ({
  isPending: false,
  mutate: (input: unknown) => writes.push(input),
});
const mic = Promise.withResolvers<unknown>();
const openMic = mock(() => mic.promise);
mock.module(new URL("../lib/mic.ts", import.meta.url).pathname, () => ({ openMic }));
mock.module(new URL("../lib/oak.ts", import.meta.url).pathname, () => ({
  getOak: async () => ({ unlock: async () => {} }),
  onAudioStop: () => () => {},
  stopAllAudio: () => {},
}));
mock.module(new URL("../ui/kit/Dialog.tsx", import.meta.url).pathname, () => ({
  Dialog: ({ children, footer }: { children: ReactNode; footer: ReactNode }) => (
    <>
      {children}
      {footer}
    </>
  ),
}));
mock.module(new URL("../lib/queries.ts", import.meta.url).pathname, () => ({
  useProfile: () => ({}),
  useTranscriptionSettings: mutation,
  useTranscriptionPatch: mutation,
  audioUrl: () => "",
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { ChecklistCard, NotesCard, RecordingCues, TempoCard } = await import("./OwnAudioPanel.tsx");
const { PitchMatch } = await import("./PitchMatch.tsx");
const { HumDialog } = await import("./HumDialog.tsx");
const { useRememberSettings } = await import("./use-transport.ts");
const { driftCheck } = await import("./recording.ts");
const project = {
  id: "tr-example",
  meter: "4/4",
  key: null,
  downbeatS: 0.5,
  bpm: 120,
  status: "in_progress",
  settings: { notes: "" },
  checklist: {},
} as TranscriptionDetail;
const grid = { barSec: 2, downbeatS: 0.5 };
let box: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  writes.length = 0;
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

function change(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value");
  descriptor?.set?.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

test("closing the humming dialog while permission is pending releases the late session without listening", async () => {
  const close = mock(() => {});
  const onFrame = mock(() => {});
  act(() =>
    root.render(
      <HumDialog
        open
        quiet={false}
        code=""
        onClose={() => {}}
        onUse={() => {}}
        plan={{
          bpm: 120,
          meter: "4/4",
          key: { tonic: "C", mode: "major" },
          target: "melody",
          bars: 2,
          recording: { rate: 0.75, keyOpen: true },
        }}
      />,
    ),
  );
  expect(box.textContent).toContain("75%");
  await act(async () => (box.querySelector('[data-testid="hum-start"]') as HTMLButtonElement).click());
  expect(openMic).toHaveBeenCalledTimes(1);
  act(() => root.render(null));
  await act(async () => mic.resolve({ close, onFrame }));
  expect(close).toHaveBeenCalledTimes(1);
  expect(onFrame).not.toHaveBeenCalled();
});

test("a typed tempo keeps partial digits, and Use this keeps the first beat of the recording", () => {
  const applied: unknown[] = [];
  act(() =>
    root.render(
      <TempoCard
        project={project}
        grid={grid}
        taps={[4.5, 5, 5.5]}
        durationS={17}
        onApply={(update) => applied.push(update)}
        onClearTaps={() => {}}
        onTap={() => {}}
        playing={false}
        swing={false}
        onSwing={() => {}}
      />,
    ),
  );
  const field = box.querySelector('[data-testid="bpm-input"]') as HTMLInputElement;
  for (const value of ["1", "12", "124", "124.5"]) {
    act(() => change(field, value));
    expect(field.value).toBe(value);
  }
  expect(applied).toEqual([]);
  act(() => {
    field.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  });
  expect(applied).toEqual([{ bpm: 124.5 }]);
  act(() => (box.querySelector('[data-testid="use-taps"]') as HTMLButtonElement).click());
  expect(applied.at(-1)).toEqual({ bpm: 120, downbeatS: 0.5 });
});

test("accepting a drift correction preserves the mark and returns to a two-bar phrase at the new tempo", () => {
  const check = driftCheck(grid, 17);
  let bpm = 0;
  let restored = null;
  let sought = 0;
  act(() =>
    root.render(
      <RecordingCues
        project={project}
        grid={grid}
        state={{ time: 14.75, durationS: 17, playing: false, rate: 1 } as TransportState}
        busy={false}
        check={check}
        checking={{ restore: { startS: 0.5, endS: 4.5 } }}
        onMark={() => {}}
        onTempo={(value) => {
          bpm = value;
        }}
        onListen={() => {}}
        onPause={() => {}}
        onSeek={(value) => {
          sought = value;
        }}
        onStop={(loop) => {
          restored = loop;
        }}
        onRate={() => {}}
      />,
    ),
  );
  expect(box.textContent).toContain("250 ms late");
  const slider = box.querySelector("input") as HTMLInputElement;
  act(() => change(slider, "100"));
  expect(sought).toBeCloseTo(14.6);
  act(() => (box.querySelector('[data-testid="fit-tempo"]') as HTMLButtonElement).click());
  expect(bpm).toBe(117.9);
  expect(restored).toEqual({ startS: 0.5, endS: 0.5 + 480 / bpm });
});

test("a failed version save never marks a project done, a successful save does", async () => {
  let ok = false;
  act(() => root.render(<ChecklistCard project={project} saving={false} saveBeforeDone={async () => ok} />));
  const done = box.querySelector('[data-testid="mark-done"]') as HTMLButtonElement;
  expect(done.textContent).toContain("Save version and mark done");
  await act(async () => done.click());
  expect(writes).toEqual([]);
  ok = true;
  await act(async () => done.click());
  expect(writes).toEqual([{ params: { id: project.id }, body: { status: "done" } }]);
});

test("leaving immediately sends both the reflection and the latest loop once", () => {
  function Visit({ rate }: { rate: number }) {
    useRememberSettings(project.id, {
      rate,
      semitones: 0,
      cents: 0,
      loop: { startS: 0.5, endS: 4.5 },
    } as TransportState);
    return <NotesCard project={project} />;
  }
  act(() => root.render(<Visit rate={1} />));
  act(() => root.render(<Visit rate={0.75} />));
  const notes = box.querySelector("textarea") as HTMLTextAreaElement;
  act(() => change(notes, "Bar 2"));
  act(() => change(notes, "Bar 2 comes in late"));
  expect(writes).toEqual([]);
  act(() => root.render(null));
  expect(writes).toHaveLength(2);
  expect(writes).toContainEqual({ params: { id: project.id }, body: { notes: "Bar 2 comes in late" } });
  expect(writes).toContainEqual({
    params: { id: project.id },
    body: {
      rate: 0.75,
      semitones: 0,
      fineTuneCents: 0,
      loop: { startS: 0.5, endS: 4.5 },
    },
  });
});

test("switching projects flushes the previous project and never overwrites the next project", () => {
  function Visit({ id, state }: { id: string; state: TransportState | null }) {
    useRememberSettings(id, state);
    return null;
  }
  const makeState = (rate: number) => ({ rate, semitones: 0, cents: 0, loop: null }) as TransportState;

  act(() => root.render(<Visit id="tr-a" state={makeState(1)} />));
  act(() => root.render(<Visit id="tr-a" state={makeState(0.5)} />));
  expect(writes).toEqual([]);
  // Switch to project B while state briefly lags or loads fresh: A's edit flushes to A, nothing writes to B.
  act(() => root.render(<Visit id="tr-b" state={makeState(0.5)} />));
  act(() => root.render(<Visit id="tr-b" state={null} />));
  act(() => root.render(<Visit id="tr-b" state={makeState(1)} />));
  act(() => root.render(null));
  expect(writes).toEqual([
    {
      params: { id: "tr-a" },
      body: { rate: 0.5, semitones: 0, fineTuneCents: 0, loop: null },
    },
  ]);
});

test("TempoCard offers mode-aware tonics, keeps out-of-set enharmonics selectable, and updates canonical tonic on mode switch", () => {
  const applied: unknown[] = [];
  const renderCard = (key: TranscriptionDetail["key"]) =>
    act(() =>
      root.render(
        <TempoCard
          project={{ ...project, key }}
          grid={grid}
          taps={[]}
          durationS={17}
          onApply={(update) => applied.push(update)}
          onClearTaps={() => {}}
          onTap={() => {}}
          playing={false}
          swing={false}
          onSwing={() => {}}
        />,
      ),
    );

  // Minor mode offers C# and G#, not Db and Ab.
  renderCard({ tonic: "C#", mode: "minor" });
  const tonicSelect = () => box.querySelector('[data-testid="key-tonic"]') as HTMLSelectElement;
  const optionValues = () => [...tonicSelect().options].map((o) => o.value);
  expect(optionValues()).toContain("C#");
  expect(optionValues()).toContain("G#");
  expect(optionValues()).not.toContain("Db");
  expect(optionValues()).not.toContain("Ab");
  expect(tonicSelect().value).toBe("C#");

  // An existing project saved with an enharmonic outside the canonical 12 stays selectable.
  renderCard({ tonic: "Gb", mode: "major" });
  expect(optionValues()).toContain("F#");
  expect(optionValues()).toContain("Gb");
  expect(tonicSelect().value).toBe("Gb");

  // Switching mode from Db major -> minor updates the canonical tonic to C# minor.
  renderCard({ tonic: "Db", mode: "major" });
  const modeSelect = box.querySelector('select[aria-label="Key: mode"]') as HTMLSelectElement;
  act(() => {
    modeSelect.value = "minor";
    modeSelect.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(applied.at(-1)).toEqual({ key: { tonic: "C#", mode: "minor" } });
});

test("PitchMatch compares tonics by pitch class so enharmonic keys highlight as Current key", () => {
  const transport = {
    state: {
      playing: false,
      side: "source",
      ready: true,
      loop: null,
      semitones: 0,
      cents: 0,
    } as TransportState,
    pause: () => {},
    setDraftShift: () => {},
    setRecordingMix: () => {},
  } as never;

  const renderMatch = (currentKey: TranscriptionDetail["key"]) =>
    act(() =>
      root.render(
        <PitchMatch
          transport={transport}
          state={
            {
              playing: false,
              side: "source",
              ready: true,
              loop: null,
              semitones: 0,
              cents: 0,
            } as TransportState
          }
          currentKey={currentKey}
          code=""
          read={() => ""}
          write={() => {}}
          setKey={() => {}}
          busy={false}
          gridReady
          onListen={() => {}}
        />,
      ),
    );

  // Saved with Db minor (enharmonic of C# minor): PitchMatch highlights it as Current key.
  renderMatch({ tonic: "Db", mode: "minor" });
  const details = box.querySelector('[data-testid="pitch-match"]') as HTMLDetailsElement;
  act(() => {
    details.open = true;
    details.dispatchEvent(new Event("toggle"));
  });
  expect(box.textContent).toContain("Current key");
  const useBtn = [...box.querySelectorAll("button")].find((b) => b.textContent?.includes("as home"));
  expect(useBtn?.disabled).toBe(true);
});
