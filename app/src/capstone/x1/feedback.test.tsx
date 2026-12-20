import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { GradeResult } from "@oak/api";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module(
  `${new URL("../../../../packages/audio/src/worklets/pitch.worklet.ts", import.meta.url).pathname}?worker&url`,
  () => ({ default: "/pitch.worklet.js" }),
);
mock.module(new URL("../../lib/grader-client.ts", import.meta.url).pathname, () => ({
  graderHost: async () => null,
  analyzeCode: async () => null,
  gradeInBrowser: async () => null,
  lintInBrowser: async () => ({ ok: true, diagnostics: [] }),
  disposeGraderHost: async () => {},
}));
mock.module(new URL("./songs.ts", import.meta.url).pathname, () => ({
  songSlug: (id: string) => id.replace(/^song\./, ""),
  loadSong: async () => null,
  songQuery: () => ({ queryKey: ["song", null], queryFn: async () => null }),
  useSong: () => ({ data: null, isPending: false, isError: false }),
  songWritten: () => false,
  loadPhrase1Rhythm: async () => null,
  usePhrase1Rhythm: () => ({ data: null }),
}));
mock.module(new URL("../../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({ toolbox: [], skills: { nodes: [] } }),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({ toolbox: [], skills: { nodes: [] } }) },
  useContent: () => ({ data: { toolbox: [], skills: { nodes: [] } } }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { FeedbackView } = await import("./X1Workspace.tsx");

const ROW = {
  key: "bass-1",
  id: "bass-1",
  session: "CF-T.S1",
  layer: "bass" as const,
  stage: "bass" as const,
  phrase: 1,
  bars: [1, 8] as [number, number],
  pass: 0.9,
  open: true,
  passed: false,
  revealed: false,
  attempts: 1,
  score: 0.5,
  lastCheck: null,
  after: [],
  waitingOn: null,
};

const FAIL_RESULT = (rung: 0 | 1 | 2 | 3 | 4): GradeResult => ({
  exerciseId: "CF-T/bass-1",
  exerciseVersion: 1,
  attemptNo: rung === 0 ? 1 : 2,
  firstAttempt: rung === 0,
  mode: "capstone",
  status: "fail",
  score: 0.5,
  adjustedScore: 0.5,
  dims: {},
  constraints: [],
  diagnostics: [],
  messages: [
    { id: "harmony.rn" as never, text: "Bar 3: expected Gm7, got F.", where: { bar: 3 } },
    { id: "harmony.rn" as never, text: "Bar 6: expected Abo7, got Am7.", where: { bar: 6 } },
  ],
  assist: { rung, tutorHints: 0, extraReplays: 0, revealed: false },
});

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot> | null = null;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("FeedbackView attempt-1 answer gating", () => {
  test("on attempt 1 fail (rung 0), shows bar pointers and Loop bar buttons while gating detailed expected notes behind a closed disclosure", () => {
    const looped: number[] = [];
    root = createRoot(container);
    act(() =>
      root?.render(
        <FeedbackView
          fb={{ key: "bass-1", version: 1, code: "", passed: false, result: FAIL_RESULT(0) }}
          rows={[ROW as never]}
          sections={["A", "A", "B", "A"]}
          edited={false}
          onBar={(b) => looped.push(b)}
          onDismiss={() => {}}
        />,
      ),
    );
    const fb = container.querySelector('[data-testid="x1-feedback"]') as HTMLElement;
    expect(fb.textContent).toContain("Listen again to bars 3, 6");
    const buttons = [...fb.querySelectorAll("button")].map((b) => b.textContent);
    expect(buttons).toContain("Loop bar 3");
    expect(buttons).toContain("Loop bar 6");
    const details = fb.querySelector("details") as HTMLDetailsElement;
    expect(details).not.toBeNull();
    expect(details.open).toBe(false);
    expect(details.querySelector("summary")?.textContent).toBe("Show corrections");
    // Expected chord corrections live inside the closed disclosure, not outside it.
    const outsideDetails = [...fb.querySelectorAll("ul")].filter((ul) => !details.contains(ul));
    expect(outsideDetails).toHaveLength(0);
  });

  test("at rung >= 2, detailed corrections render directly without a closed disclosure", () => {
    root = createRoot(container);
    act(() =>
      root?.render(
        <FeedbackView
          fb={{ key: "bass-1", version: 2, code: "", passed: false, result: FAIL_RESULT(2) }}
          rows={[ROW as never]}
          sections={["A", "A", "B", "A"]}
          edited={false}
          onBar={() => {}}
          onDismiss={() => {}}
        />,
      ),
    );
    const fb = container.querySelector('[data-testid="x1-feedback"]') as HTMLElement;
    expect(fb.querySelector("details")).toBeNull();
    expect(fb.querySelector("ul")?.textContent).toContain("expected Gm7");
  });
});
