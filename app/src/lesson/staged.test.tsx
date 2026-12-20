import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { Exercise, GradeResult, LessonDef, StepDef } from "@oak/api";
import type { ReactNode } from "react";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  graderHost: async () => ({}),
  analyzeCode: async () => ({}),
  gradeInBrowser: async () => ({}),
  lintInBrowser: async () => ({ ok: true, locked: [], diagnostics: [] }),
  disposeGraderHost: async () => {},
}));

mock.module(new URL("./inputs.tsx", import.meta.url).pathname, () => ({
  useAnswerEnvFor: () => ({}),
}));

mock.module(new URL("./source-player.tsx", import.meta.url).pathname, () => ({
  SourcePlayer: () => null,
}));

mock.module(new URL("../answers/dictation/StagedDictation.tsx", import.meta.url).pathname, () => ({
  StagedDictation: (p: {
    value: Record<string, unknown>;
    feedback: Record<string, { state: string }>;
    onChange(v: Record<string, unknown>): void;
    onCheckStage(stage: string): void;
  }) => (
    <div>
      <button
        type="button"
        data-testid="fill-bass"
        onClick={() => p.onChange({ ...p.value, bass: ["1", "5"] })}
      >
        Fill bass
      </button>
      <button type="button" data-testid="fill-rn" onClick={() => p.onChange({ ...p.value, rn: ["I", "V"] })}>
        Fill rn
      </button>
      <button
        type="button"
        data-testid="stage-check-bass"
        disabled={p.feedback.bass?.state === "pending"}
        onClick={() => p.onCheckStage("bass")}
      >
        Check bass
      </button>
      <span data-testid="bass-state">{p.feedback.bass?.state ?? "idle"}</span>
    </div>
  ),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { StepHostContext } = await import("./frame.tsx");
const { StagedRenderer } = await import("./staged.tsx");

import type { StepHost } from "./frame.tsx";

const baseExercise = (flow: "sequential" | "together"): Exercise =>
  ({
    id: "ex.staged.1",
    version: 1,
    kind: "ear-identify",
    prompt: "Listen and answer",
    stimulus: { src: "code", code: 'note("c3 g3")', bars: 2 },
    stages: ["bass", "rn"],
    stageFlow: flow,
    stageAnswers: {
      bass: { ui: "degree-pad", degrees: ["1", "4", "5"], sequenceLen: 2 },
      rn: { ui: "rn-palette", choices: ["I", "IV", "V"], slots: 2 },
    },
    expected: { bass: ["1", "5"], rn: ["I", "V"] },
    hints: null,
  }) as unknown as Exercise;

const lesson: LessonDef = {
  id: "U06.L01",
  version: 1,
  title: "Staged test",
  unit: "U06",
  key: "C major",
  meter: "4/4",
  bpm: 100,
  steps: [],
} as unknown as LessonDef;

const stepOf = (ex: Exercise): StepDef =>
  ({
    id: "S2",
    kind: "practice",
    title: "Dictation",
    graded: true,
    ui: { panels: { roll: false, staff: false } },
    exercise: ex,
  }) as unknown as StepDef;

function makeHost(opts: {
  mode: "lesson" | "checkpoint";
  exercise: Exercise;
  grade?: StepHost["grade"];
  gradeQuiet?: StepHost["gradeQuiet"];
}): StepHost {
  const step = stepOf(opts.exercise);
  return {
    mode: opts.mode,
    lesson,
    step,
    exercise: opts.exercise,
    index: 0,
    total: 1,
    params: {},
    seriesNo: 0,
    state: null,
    result: null,
    rung: 0,
    passed: false,
    checking: false,
    review: false,
    locked: false,
    retake: 0,
    env: {
      key: "C major",
      meter: "4/4",
      bpm: 100,
      unlocked: new Set(),
      allowPreview: false,
      profile: {} as StepHost["env"]["profile"],
    },
    voice: { quiet: false, labels: null },
    workbench: {} as StepHost["workbench"],
    preview: () => {},
    setCheck: () => {},
    trial: null,
    trials: [],
    code: null,
    setCode: () => {},
    grade: opts.grade ?? (async () => ({ status: "pass", score: 1, checks: [], summary: "ok" })),
    gradeQuiet: opts.gradeQuiet ?? (async () => ({ status: "pass", score: 1, checks: [], summary: "ok" })),
    markDone: () => {},
    prose: null,
    banner: null,
    renderFooter: (actions: ReactNode) => <div data-testid="footer">{actions}</div>,
  } as StepHost;
}

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  sessionStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

test("together mode keeps Save answer disabled until all stages are complete", async () => {
  const ex = baseExercise("together");
  let submitted = 0;
  const host = makeHost({
    mode: "checkpoint",
    exercise: ex,
    grade: async () => {
      submitted += 1;
      return { status: "pass", score: 1, checks: [], summary: "ok" } as GradeResult;
    },
  });

  act(() => {
    root.render(
      <StepHostContext value={host}>
        <StagedRenderer
          lesson={lesson}
          step={host.step}
          index={0}
          total={1}
          state={null}
          params={{}}
          target={20}
          sessionId={null}
          review={false}
          exercise={ex}
          lastResult={null}
          checking={false}
          answerWidgetFor={() => () => null}
          onCheck={() => {}}
          onHint={() => {}}
          onNewSeries={() => {}}
          onContinue={() => {}}
          onCode={() => {}}
        />
      </StepHostContext>,
    );
  });

  const footerBtn = () => container.querySelector<HTMLButtonElement>('[data-testid="check-stage"]');
  expect(footerBtn()?.disabled).toBe(true);

  // Fill only the first stage (`bass`): in `together` mode the footer Save button must stay disabled.
  act(() => container.querySelector<HTMLButtonElement>('[data-testid="fill-bass"]')?.click());
  expect(footerBtn()?.disabled).toBe(true);

  // Fill the second stage (`rn`): now every stage is complete, so Save answer enables and submits.
  act(() => container.querySelector<HTMLButtonElement>('[data-testid="fill-rn"]')?.click());
  expect(footerBtn()?.disabled).toBe(false);

  await act(async () => {
    footerBtn()?.click();
    await Promise.resolve();
  });
  expect(submitted).toBe(1);
});

test("sequential mode resets pending feedback when gradeQuiet throws so the stage button is not locked", async () => {
  const ex = baseExercise("sequential");
  let calls = 0;
  const host = makeHost({
    mode: "lesson",
    exercise: ex,
    gradeQuiet: async () => {
      calls += 1;
      if (calls === 1) throw new Error("grader crashed");
      return { status: "pass", score: 1, checks: [], summary: "ok" } as GradeResult;
    },
  });

  act(() => {
    root.render(
      <StepHostContext value={host}>
        <StagedRenderer
          lesson={lesson}
          step={host.step}
          index={0}
          total={1}
          state={null}
          params={{}}
          target={20}
          sessionId={null}
          review={false}
          exercise={ex}
          lastResult={null}
          checking={false}
          answerWidgetFor={() => () => null}
          onCheck={() => {}}
          onHint={() => {}}
          onNewSeries={() => {}}
          onContinue={() => {}}
          onCode={() => {}}
        />
      </StepHostContext>,
    );
  });

  act(() => container.querySelector<HTMLButtonElement>('[data-testid="fill-bass"]')?.click());

  await act(async () => {
    container.querySelector<HTMLButtonElement>('[data-testid="stage-check-bass"]')?.click();
    await Promise.resolve();
  });

  // After rejection, state must NOT stay "pending" and the button must remain enabled for retry.
  expect(container.querySelector('[data-testid="bass-state"]')?.textContent).toBe("idle");
  expect(container.querySelector<HTMLButtonElement>('[data-testid="stage-check-bass"]')?.disabled).toBe(
    false,
  );
  expect(container.querySelector<HTMLButtonElement>('[data-testid="check-stage"]')?.disabled).toBe(false);

  // Retrying succeeds.
  await act(async () => {
    container.querySelector<HTMLButtonElement>('[data-testid="stage-check-bass"]')?.click();
    await Promise.resolve();
  });
  expect(calls).toBe(2);
  expect(container.querySelector('[data-testid="bass-state"]')?.textContent).toBe("correct");
});
