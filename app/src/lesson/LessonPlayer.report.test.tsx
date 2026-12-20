import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { LessonDef } from "@oak/api";
import { createActor } from "xstate";
import { lessonMachine } from "./machine.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module("@tanstack/react-router", () => ({ Link: () => null }));
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  graderHost: async () => ({}),
  analyzeCode: async () => ({}),
  gradeInBrowser: async () => ({}),
  lintInBrowser: async () => ({ ok: true, locked: [], diagnostics: [] }),
  disposeGraderHost: async () => {},
}));
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: undefined }),
}));
mock.module(new URL("../lib/oak.ts", import.meta.url).pathname, () => ({
  peekOak: () => null,
  getOak: async () => null,
}));
mock.module(new URL("../toolbox/UnlockMoment.tsx", import.meta.url).pathname, () => ({
  UnlockMoment: () => null,
}));
mock.module(new URL("../workbench/Workbench.tsx", import.meta.url).pathname, () => ({
  Workbench: () => null,
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { ReportDialog } = await import("./screens.tsx");
const { ServicesGate } = await import("../workbench/ServicesGate.tsx");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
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

test("ReportDialog displays an inline alert error when saving a report fails", () => {
  act(() => {
    root.render(
      <ReportDialog
        open
        onClose={() => {}}
        onSend={() => {}}
        busy={false}
        error="The report could not be saved."
      />,
    );
  });

  const alert = container.querySelector('[data-testid="report-error"]');
  expect(alert?.getAttribute("role")).toBe("alert");
  expect(alert?.textContent).toBe("The report could not be saved.");

  act(() => {
    root.render(<ReportDialog open onClose={() => {}} onSend={() => {}} busy={false} error={null} />);
  });
  expect(container.querySelector('[data-testid="report-error"]')).toBeNull();
});

test("lessonMachine returns to loading on RETRY and re-enters active on LOADED", () => {
  const lesson: LessonDef = {
    id: "U01.L01",
    version: 1,
    title: "Pulse",
    unit: "U01",
    key: "C major",
    meter: "4/4",
    bpm: 100,
    steps: [
      {
        id: "S1",
        kind: "see",
        title: "Listen",
        ui: { panels: { roll: false, staff: false } },
      },
    ],
  } as unknown as LessonDef;

  const actor = createActor(lessonMachine, {
    input: {
      lessonId: lesson.id,
      target: 20,
      sessionId: null,
      deps: {
        postAttempt: async () => {
          throw new Error("unused");
        },
        hint: async () => {
          throw new Error("unused");
        },
        newSeries: async () => {
          throw new Error("unused");
        },
        finish: async () => {
          throw new Error("unused");
        },
        quickSketch: async () => {
          throw new Error("unused");
        },
        position: () => {},
      },
    },
  }).start();

  actor.send({ type: "LOADED", lesson, resumeStep: null, splitPart: null, reachedStep: null, gate: null });
  expect(actor.getSnapshot().matches("active")).toBe(true);

  actor.send({ type: "FAILED", message: "boom" });
  expect(actor.getSnapshot().matches("error")).toBe(true);

  actor.send({ type: "RETRY" });
  expect(actor.getSnapshot().matches("loading")).toBe(true);
  expect(actor.getSnapshot().context.error).toBeNull();

  actor.send({ type: "LOADED", lesson, resumeStep: null, splitPart: null, reachedStep: null, gate: null });
  expect(actor.getSnapshot().matches("active")).toBe(true);

  actor.stop();
});

test("ServicesGate with blocking=false renders children immediately without remounting when services resolve", async () => {
  let resolveLoad!: (v: unknown) => void;
  const load = () =>
    new Promise((r) => {
      resolveLoad = r;
    }) as Promise<never>;
  let mounts = 0;
  function QuizChild() {
    const { useEffect } = require("react") as typeof import("react");
    useEffect(() => {
      mounts++;
    }, []);
    return <div data-testid="quiz-step">Quiz ready</div>;
  }

  await act(async () => {
    root.render(
      <ServicesGate load={load} auto blocking={false}>
        <QuizChild />
      </ServicesGate>,
    );
  });
  expect(container.querySelector('[data-testid="services-gate"]')).toBeNull();
  expect(container.querySelector('[data-testid="quiz-step"]')?.textContent).toBe("Quiz ready");
  expect(mounts).toBe(1);

  await act(async () => {
    resolveLoad({ oak: {}, grader: {} });
    await Promise.resolve();
  });
  expect(container.querySelector('[data-testid="quiz-step"]')?.textContent).toBe("Quiz ready");
  expect(mounts).toBe(1);
});
