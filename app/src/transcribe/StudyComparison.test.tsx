import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { TranscriptionDetail } from "@oak/api";
import type { NEvent } from "@oak/content-kit";
import type { SongGiven } from "./song.ts";
import { type Study, songStudyMarks, standardStudyMarks } from "./study.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
mock.module(new URL("./ReferenceView.tsx", import.meta.url).pathname, () => ({
  ReferenceStaff: ({ events }: { events: NEvent[] }) => (
    <span data-testid="staff">{events.map((e) => `${e.track}@${e.onset.join("/")}`).join(",")}</span>
  ),
}));
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { StudyComparison } = await import("./StudyComparison.tsx");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const loop = mock((_span: readonly [number, number]) => {});
const sample: Study = {
  style: "Folk",
  listenFor: "Sing the ending.",
  passed: [],
  shown: [],
  phrases: [
    [1, 4],
    [5, 8],
  ],
};
const given = { pickupBeats: null, meter: "4/4", key: null, swing: false } as SongGiven;
const draw = (study: Study) => {
  const project = {
    study,
    stimulus: {
      events: [
        { track: "bass", onset: [0, 1], dur: [1, 4] },
        { track: "chords", onset: [1, 4], dur: [1, 4] },
        { track: "mel", onset: [2, 1], dur: [1, 4] },
        { track: "mel", onset: [9, 2], dur: [1, 4] },
        { track: "mel", onset: [8, 1], dur: [1, 4] },
      ],
    },
  } as TranscriptionDetail;
  act(() => root.render(<StudyComparison project={project} given={given} onLoopSpan={loop} />));
};
const staff = () => container.querySelector('[data-testid="staff"]')?.textContent;
beforeEach(() => {
  loop.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
afterAll(() => GlobalRegistrator.unregister());

test("an untouched study and a completed form alone never display the notes", () => {
  draw({ ...sample, phrases: [] });
  expect(container.textContent).toBe("");
  draw({ ...sample, passed: ["form"] });
  expect(container.textContent).toBe("");
});

test("checked music is cut to its span and layer, and loop and source use the same project", () => {
  draw({ ...sample, passed: ["p1"] });
  expect(container.querySelector('[data-testid="study-notes"]')?.hasAttribute("open")).toBeFalse();
  expect(staff()).toBe("mel@2/1");
  expect(container.querySelector("pre")).toBeNull();
  act(() => container.querySelector("button")?.click());
  expect(loop).toHaveBeenCalledWith([1, 4]);
  draw({ ...sample, passed: ["p1"], shown: ["p2"], source: 'mel: note("g4")' });
  expect(staff()).toBe("mel@9/2");
  expect(container.querySelector('[data-testid="study-notes"]')?.hasAttribute("open")).toBeTrue();
  expect(container.textContent).toContain("bars 5–8 · shown");
  expect(container.querySelector("pre")?.textContent).toBe('mel: note("g4")');
  expect(container.textContent).toContain("shown answer");
  act(() => container.querySelector("button")?.click());
  expect(loop).toHaveBeenCalledWith([5, 8]);
  const select = container.querySelector("select");
  if (!select) throw Error("Missing comparison picker");
  act(() => {
    select.value = "p1";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(staff()).toBe("mel@2/1");
});

test("a bass pass gives only the bass, the chart adds chords, and neither gives the melody", () => {
  draw({ ...sample, passed: ["bass"] });
  expect(staff()).toBe("bass@0/1");
  draw({ ...sample, passed: ["bass", "changes"] });
  expect(staff()).toBe("bass@0/1,chords@1/4");
  expect(container.querySelector("pre")).toBeNull();
});

test("a resumed chorus restores its checked and shown lines separately", () => {
  expect(songStudyMarks({ ...sample, passed: ["bass", "melody.1"], shown: ["changes", "melody.2"] })).toEqual(
    {
      passed: [],
      revealed: [],
      lines: [1],
      linesRevealed: [2],
      stages: { bass: "passed", changes: "revealed", melody: "revealed" },
    },
  );
  expect(songStudyMarks({ ...sample, passed: ["p1"], shown: ["p2"] })).toMatchObject({
    passed: [1],
    revealed: [2],
    stages: {},
  });
});

test("a revealed form survives reload with its actual repeated labels and assisted stage", () => {
  const marks = standardStudyMarks(
    {
      ...sample,
      phrases: [
        [1, 8],
        [9, 16],
        [17, 24],
        [25, 32],
      ],
      passed: ["bass.1", "bass.2", "bass.4", "changes.1"],
      shown: ["form", "bass.3"],
    },
    32,
    "ABAC",
  );
  expect(marks.form?.labels).toEqual(["A", "B", "A", "C"]);
  expect(marks.stages).toEqual({ form: "revealed", bass: "revealed" });
  expect(marks.sections.bass).toEqual({ passed: [1, 2, 4], revealed: [3] });
  expect(marks.sections.changes).toEqual({ passed: [1], revealed: [] });
});
