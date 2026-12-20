import { afterAll, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { SessionSummary } from "@oak/api";
import { fixturePlan, fixtureSummary } from "../fixtures.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let finishCalls = 0;
let liveSummary: SessionSummary | null = null;
let unlockItems: { itemId: string; seen: boolean }[] = [];
let registeredHotkeys: {
  id: string;
  keys: string;
  when?: (c: { onControl: boolean; inEditable: boolean }) => boolean;
  run(): void;
}[] = [];

const realReactQuery = await import("@tanstack/react-query");
mock.module("@tanstack/react-query", () => ({
  ...realReactQuery,
  useQuery: () => ({ data: undefined, isPending: false, isError: false }),
  useQueryClient: () => ({ invalidateQueries: async () => {} }),
}));
mock.module("@tanstack/react-router", () => ({
  Link: ({ children, ...props }: { children?: unknown; [k: string]: unknown }) => (
    <a href={String(props.to ?? "#")}>{children as never}</a>
  ),
  useNavigate: () => () => Promise.resolve(),
}));
mock.module(new URL("../../lib/nav.ts", import.meta.url).pathname, () => ({
  usePageTitle: () => {},
}));
mock.module(new URL("../../ui/shell/focus-header.ts", import.meta.url).pathname, () => ({
  useFocusHeaderContent: () => {},
}));
mock.module(new URL("../../drills/LeechStrip.tsx", import.meta.url).pathname, () => ({
  LeechStrip: () => null,
}));
mock.module(new URL("../../lib/content.ts", import.meta.url).pathname, () => ({
  useContent: () => ({
    isPending: false,
    data: {
      syllabus: { units: [] },
      toolbox: [{ id: "tb.s", kind: "tool", code: 's("bd")', catalog: { summary: "Plays sounds" } }],
      skills: { nodes: [] },
      candos: [],
      lessons: [],
      families: [],
    },
  }),
}));
const realQueries = await import("../../lib/queries.ts");
mock.module(new URL("../../lib/queries.ts", import.meta.url).pathname, () => ({
  ...realQueries,
  useBootstrap: () => ({ data: { day: "2026-11-11" }, isError: false }),
  useTodayPlan: () => ({ data: fixturePlan(), isPending: false, isError: false }),
  useSessionDay: () => ({ data: undefined, isPending: false, isError: false }),
  useSessionSummary: () => ({ data: undefined, isPending: false, isError: false }),
  useSkillMap: () => ({ data: undefined }),
  useCourseProgress: () => ({ data: undefined }),
  useCanDo: () => ({ data: { items: [] } }),
  useProgressReport: () => ({ data: undefined }),
  useGymPlan: () => ({ data: undefined }),
  useSideLessons: () => ({ data: undefined }),
  useUnlocks: () => ({
    data: { items: unlockItems },
    isFetching: false,
    isError: false,
    refetch: async () => ({ data: { items: unlockItems } }),
  }),
}));
mock.module(new URL("../../goals/GoalGlance.tsx", import.meta.url).pathname, () => ({
  GoalLink: () => null,
  useGoals: () => ({ data: { items: [] } }),
}));
mock.module(new URL("../../goals/ProjectPrompt.tsx", import.meta.url).pathname, () => ({
  ProjectPrompt: () => null,
}));
mock.module(new URL("../../lesson/checkpoint/PracticePlacements.tsx", import.meta.url).pathname, () => ({
  PracticePlacements: () => null,
}));
mock.module(new URL("../../song/SongGrew.tsx", import.meta.url).pathname, () => ({
  SongGrew: () => null,
  SongRelease: () => null,
  songReleasedBy: () => null,
}));
mock.module(new URL("../../tutor/context.ts", import.meta.url).pathname, () => ({
  askListeningNote: () => {},
  useTutorContext: () => false,
  useTutorName: () => "Tutor",
}));
mock.module(new URL("../../ui/keys/KeymapProvider.tsx", import.meta.url).pathname, () => ({
  IS_MAC: false,
  keyScope: () => ({}),
  useHotkeys: (list: typeof registeredHotkeys) => {
    registeredHotkeys = list;
  },
}));
mock.module(new URL("../day-hooks.ts", import.meta.url).pathname, () => ({
  useCapstoneDef: () => null,
  useCompletionWhen: () => ({ data: undefined }),
}));
mock.module(new URL("../hooks.ts", import.meta.url).pathname, () => ({
  useRunnerNavigator: () => {},
  useLastEnded: () => null,
  useRunnerView: (
    sel: (v: {
      status: string;
      summary: SessionSummary | null;
      endError: null;
      starting: boolean;
    }) => unknown,
  ) => sel({ status: "coda", summary: liveSummary, endError: null, starting: false }),
}));
mock.module(new URL("../live.ts", import.meta.url).pathname, () => ({
  sessionRunner: {
    active: () => false,
    finish: () => {
      finishCalls++;
    },
    resume: async () => {},
    retryEnd: () => {},
    start: async () => {},
  },
}));
mock.module(new URL("../today/Glance.tsx", import.meta.url).pathname, () => ({
  useNextUnlockList: () => ({ items: [] }),
}));
mock.module(new URL("../today/WeeklyRhythm.tsx", import.meta.url).pathname, () => ({
  WeeklyRhythm: () => null,
}));
mock.module(new URL("./CodaWave4.tsx", import.meta.url).pathname, () => ({
  LadderCard: () => null,
  OwnAudioCard: () => null,
  ReleaseCard: () => null,
}));
mock.module(new URL("./CodaWave6.tsx", import.meta.url).pathname, () => ({
  CanNow: () => null,
  CftOpenedCard: () => null,
  Finale: () => null,
  GatesOpenedCard: () => null,
}));
mock.module(new URL("./CodaWave7.tsx", import.meta.url).pathname, () => ({
  CodaCourseFinale: () => null,
  PlannerNext: ({ next }: { next: { line: string } }) => <p data-testid="planner-next">{next.line}</p>,
}));
mock.module(new URL("./CodaUnlock.tsx", import.meta.url).pathname, () => ({
  CodaUnlock: ({ onDone }: { toolIds: readonly string[]; onDone(): void }) => (
    <section data-testid="coda-unlock-moment">
      <button type="button" data-testid="unlock-continue" onClick={onDone}>
        See the rest of today
      </button>
    </section>
  ),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { CodaPage } = await import("./CodaPage.tsx");

let container: HTMLDivElement;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
beforeEach(() => {
  finishCalls = 0;
  registeredHotkeys = [];
  liveSummary = null;
  unlockItems = [];
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("CodaPage Enter hotkey & focus guard during CodaUnlock", () => {
  test("blocks coda-done Enter and doneRef auto-focus while CodaUnlock is mounted, and re-enables after onDone", () => {
    liveSummary = fixtureSummary({
      unlocks: [{ itemId: "tb.s", unlockedAt: "2026-11-11T09:15:00.000Z" } as never],
      sketchesSaved: [],
    });
    unlockItems = [{ itemId: "tb.s", seen: false }];

    const root = createRoot(container);
    act(() => root.render(<CodaPage />));

    // Ceremony is mounted; done-for-today must NOT be focused and Enter hotkey must be disabled.
    expect(container.querySelector('[data-testid="coda-unlock-moment"]')).not.toBeNull();
    const doneBtn = container.querySelector<HTMLButtonElement>('[data-testid="done-for-today"]');
    expect(doneBtn).not.toBeNull();
    expect(document.activeElement).not.toBe(doneBtn);

    const enterHotkey = registeredHotkeys.find((h) => h.id === "coda-done");
    expect(enterHotkey).toBeDefined();
    expect(enterHotkey?.when?.({ onControl: false, inEditable: false })).toBe(false);

    // Finish the unlock ceremony.
    const continueBtn = container.querySelector<HTMLButtonElement>('[data-testid="unlock-continue"]');
    expect(continueBtn).not.toBeNull();
    act(() => continueBtn?.click());

    expect(container.querySelector('[data-testid="coda-unlock-moment"]')).toBeNull();
    const afterHotkey = registeredHotkeys.find((h) => h.id === "coda-done");
    expect(afterHotkey?.when?.({ onControl: false, inEditable: false })).toBe(true);
    afterHotkey?.run();
    expect(finishCalls).toBe(1);

    act(() => root.unmount());
  });

  test("Wave 7 planned next session renders PlannerNext even when core summary.teaser is also set", () => {
    liveSummary = fixtureSummary({
      sketchesSaved: [],
      teaser: { mapItemId: "U01.L02" as never, title: "Core Teaser" },
      next: {
        kind: "lesson",
        mapItemId: "J01.L01" as never,
        title: "Jazz voicings",
        goal: "Voice a ii-V-I",
        opens: null,
      } as never,
    });

    const root = createRoot(container);
    act(() => root.render(<CodaPage />));

    expect(container.querySelector('[data-testid="planner-next"]')?.textContent).toContain("Jazz voicings");
    expect(container.querySelector('[data-testid="coda-tomorrow"]')).toBeNull();

    act(() => root.unmount());
  });
});
