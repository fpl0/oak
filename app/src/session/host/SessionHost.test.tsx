import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let todayRetried = 0;

mock.module("@tanstack/react-router", () => ({
  useNavigate: () => () => Promise.resolve(),
}));
mock.module(new URL("../../lib/nav.ts", import.meta.url).pathname, () => ({
  usePageTitle: () => {},
}));
mock.module(new URL("../../lib/content.ts", import.meta.url).pathname, () => ({
  useContent: () => ({ data: undefined }),
  loadContent: async () => ({}),
}));
const realQueries = await import("../../lib/queries.ts");
mock.module(new URL("../../lib/queries.ts", import.meta.url).pathname, () => ({
  ...realQueries,
  useBootstrap: () => ({ data: { day: "2026-11-10" }, isError: false, error: null, refetch: async () => {} }),
  useTodayPlan: () => ({
    data: undefined,
    isError: true,
    error: new Error("plan unavailable"),
    refetch: async () => {
      todayRetried++;
    },
  }),
  useSessionDay: () => ({ data: undefined, isPending: false }),
}));
mock.module(new URL("../../lesson/public.ts", import.meta.url).pathname, () => ({
  useLessonPublic: () => false,
}));
mock.module(new URL("../day-hooks.ts", import.meta.url).pathname, () => ({
  useCapstoneDay: () => null,
  useCapstoneDaySettled: () => true,
  useCapstoneDef: () => null,
  useCftDay: () => null,
}));
mock.module(new URL("../hooks.ts", import.meta.url).pathname, () => ({
  useRunnerNavigator: () => {},
  useRunnerView: () => false,
}));
mock.module(new URL("../../ui/keys/KeymapProvider.tsx", import.meta.url).pathname, () => ({
  IS_MAC: false,
  keyScope: () => ({}),
  useHotkeys: () => {},
}));
let lessonViewMounted = 0;
let sketchBlockProps: { mode: string; lessonId?: string | null }[] = [];

mock.module(new URL("./BlockViews.tsx", import.meta.url).pathname, () => ({
  CapstoneView: () => null,
  CheckpointView: () => null,
  LessonView: () => {
    lessonViewMounted++;
    return <div data-testid="mock-lesson-view" />;
  },
  WarmupView: () => <div data-testid="mock-warmup-view" />,
}));
mock.module(new URL("./CapstoneResume.tsx", import.meta.url).pathname, () => ({
  CapstoneResume: () => null,
}));
mock.module(new URL("./GymBlock.tsx", import.meta.url).pathname, () => ({
  GymBlock: () => null,
}));
mock.module(new URL("./RecapCard.tsx", import.meta.url).pathname, () => ({
  RecapCard: () => null,
}));
mock.module(new URL("./SketchBlock.tsx", import.meta.url).pathname, () => ({
  SketchBlock: (props: { mode: string; lessonId?: string | null }) => {
    sketchBlockProps.push(props);
    return <div data-testid={`mock-sketch-block-${props.mode}`} />;
  },
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { fixtureSession, PLANS } = await import("../fixtures.ts");
const { useSession } = await import("../store.ts");
const { SessionHost } = await import("./SessionHost.tsx");

let container: HTMLDivElement;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("SessionHost error handling", () => {
  test("renders ErrorState with retry when today plan fails to load", () => {
    useSession.getState().reset();
    todayRetried = 0;
    const root = createRoot(container);
    act(() => root.render(<SessionHost />));
    expect(container.textContent).toContain("plan unavailable");
    expect(container.textContent).not.toContain("Opening your session");
    const retry = container.querySelector("button") as HTMLButtonElement;
    expect(retry).not.toBeNull();
    act(() => retry.click());
    expect(todayRetried).toBe(1);
    act(() => root.unmount());
  });

  test("an early wrap never marks an unplayed checkpoint as done", () => {
    const plan = PLANS.checkpoint;
    useSession.getState().begin(plan, fixtureSession());
    useSession.getState().wrapUp();
    const root = createRoot(container);
    act(() => root.render(<SessionHost />));
    const setlist = () => container.querySelector('ol[aria-label="Today\'s setlist"]');
    expect(setlist()?.textContent).toContain("Warm-up · unfinished");
    expect(setlist()?.textContent).toContain("Checkpoint · unfinished");
    expect(setlist()?.querySelector("svg")).toBeNull();
    expect(setlist()?.textContent).not.toContain(", done");
    act(() => {
      useSession.getState().begin(plan, fixtureSession());
      for (const item of plan.warmup.items) {
        useSession.getState().reportBlockDone({
          block: "warmup",
          source: "drills",
          warmupItemId: item.id,
          drillSessionId: null,
          meanCredit: 1,
        });
      }
      useSession.getState().wrapUp();
    });
    expect(setlist()?.textContent).toContain("Warm-up, done");
    expect(setlist()?.querySelectorAll("svg")).toHaveLength(1);
    expect(setlist()?.textContent).toContain("Checkpoint · unfinished");
    act(() => root.unmount());
    useSession.getState().reset();
  });

  test("wrapping up directly from warmup renders SketchBlock instead of starting LessonView", () => {
    lessonViewMounted = 0;
    sketchBlockProps = [];
    useSession.getState().begin(PLANS.lesson, fixtureSession());
    expect(useSession.getState().block).toBe("warmup");
    useSession.getState().wrapUp();
    expect(useSession.getState().block).toBe("make");
    expect(useSession.getState().wrappedFrom).toBe("warmup");

    const root = createRoot(container);
    act(() => root.render(<SessionHost />));
    expect(lessonViewMounted).toBe(0);
    expect(container.querySelector('[data-testid="mock-lesson-view"]')).toBeNull();
    expect(container.querySelector('[data-testid="mock-sketch-block-quick"]')).not.toBeNull();
    expect(sketchBlockProps).toEqual([{ mode: "quick", lessonId: null }]);
    act(() => root.unmount());
    useSession.getState().reset();
  });

  test("wrapping up from New keeps LessonView mounted and cancelWrap returns cleanly to New", () => {
    lessonViewMounted = 0;
    sketchBlockProps = [];
    useSession.getState().begin(PLANS.noWarmup, fixtureSession());
    expect(useSession.getState().block).toBe("new");
    useSession.getState().wrapUp();
    expect(useSession.getState().block).toBe("make");
    expect(useSession.getState().wrappedFrom).toBe("new");

    const root = createRoot(container);
    act(() => root.render(<SessionHost />));
    expect(lessonViewMounted).toBeGreaterThan(0);
    expect(container.textContent).toContain("New · unfinished");
    expect(container.querySelector('[data-testid="mock-lesson-view"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="mock-sketch-block-quick"]')).toBeNull();

    act(() => useSession.getState().cancelWrap());
    expect(useSession.getState().block).toBe("new");
    expect(useSession.getState().wrap).toBe("none");
    expect(container.querySelector('[data-testid="mock-lesson-view"]')).not.toBeNull();
    act(() => root.unmount());
    useSession.getState().reset();
  });
});
