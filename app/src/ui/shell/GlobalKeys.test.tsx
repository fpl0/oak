import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let isLarge = true;
const listeners = new Set<() => void>();
const setLarge = (next: boolean) => {
  isLarge = next;
  for (const fn of listeners) fn();
};

mock.module(new URL("../../lib/use-media.ts", import.meta.url).pathname, () => ({
  useIsLarge: () => {
    const [, setTick] = useState(0);
    useEffect(() => {
      const fn = () => setTick((t) => t + 1);
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    }, []);
    return isLarge;
  },
}));
const navigateCalls: unknown[] = [];
mock.module("@tanstack/react-router", () => ({
  useNavigate: () => (arg: unknown) => {
    navigateCalls.push(arg);
    return Promise.resolve();
  },
  useRouter: () => ({ navigate: () => Promise.resolve() }),
  useRouterState: () => false,
}));
const realQueries = await import("../../lib/queries.ts");
mock.module(new URL("../../lib/queries.ts", import.meta.url).pathname, () => ({
  ...realQueries,
  apiQuery: () => ({ queryKey: ["api"], queryFn: async () => ({}) }),
  useCourseProgress: () => ({ data: undefined }),
  useHealth: () => ({ data: undefined }),
}));
mock.module(new URL("../../lib/content.ts", import.meta.url).pathname, () => ({
  useContent: () => ({ data: undefined }),
  loadContent: async () => ({}),
}));
mock.module(new URL("../../lib/unlocked.ts", import.meta.url).pathname, () => ({
  useUnlockedSet: () => ({ unlocked: new Set(), ready: true }),
}));
mock.module(new URL("../kit/Dialog.tsx", import.meta.url).pathname, () => ({
  Dialog: () => null,
}));

const { act, useEffect, useState } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { useCommandStore } = await import("../../lib/commands.ts");
const { useShell } = await import("../../lib/shell-store.ts");
const { usePrefs } = await import("../theme/prefs.ts");
const { KeymapProvider } = await import("../keys/KeymapProvider.tsx");
const { GlobalKeys } = await import("./GlobalKeys.tsx");
const { resetTurns, useTurns } = await import("../../tutor/turns.ts");

let container: HTMLDivElement;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("GlobalKeys act:tutor command", () => {
  test("toggles tutor open AND closed and respects viewport breakpoint changes", () => {
    usePrefs.setState({ tutorOpen: false });
    useShell.setState({ tutorDrawerOpen: false });
    isLarge = true;

    const root = createRoot(container);
    act(() =>
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <KeymapProvider focusRoute={() => false}>
            <GlobalKeys />
          </KeymapProvider>
        </QueryClientProvider>,
      ),
    );

    const runTutor = () => {
      const cmd = useCommandStore
        .getState()
        .sources.get("global")
        ?.find((c) => c.id === "act:tutor");
      expect(cmd).toBeDefined();
      act(() => cmd?.run());
    };

    // Large viewport: toggles docked tutorOpen on and off.
    runTutor();
    expect(usePrefs.getState().tutorOpen).toBe(true);
    runTutor();
    expect(usePrefs.getState().tutorOpen).toBe(false);

    // Narrow viewport: toggles tutorDrawerOpen on and off.
    act(() => setLarge(false));
    runTutor();
    expect(useShell.getState().tutorDrawerOpen).toBe(true);
    runTutor();
    expect(useShell.getState().tutorDrawerOpen).toBe(false);

    act(() => root.unmount());
  });

  test("Escape does not leave focus mode while a tutor turn is streaming", () => {
    navigateCalls.length = 0;
    resetTurns();
    const root = createRoot(container);
    act(() =>
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <KeymapProvider focusRoute={() => true}>
            <GlobalKeys />
          </KeymapProvider>
        </QueryClientProvider>,
      ),
    );

    // While a turn is streaming, Escape must NOT trigger leave-focus navigation.
    useTurns.setState({
      turns: [
        {
          id: 1,
          thread: { subjectKind: "lesson", subjectId: "U03.L01" },
          kind: "chat",
          label: "Help",
          request: {
            kind: "chat",
            thread: { subjectKind: "lesson", subjectId: "U03.L01" },
            userText: "Help",
          } as never,
          state: { status: "streaming" } as never,
          startedAt: Date.now(),
          finishedAt: null,
        },
      ],
    });
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(navigateCalls).toHaveLength(0);

    // Once streaming stops, Escape leaves focus mode as normal.
    resetTurns();
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(navigateCalls).toHaveLength(1);

    act(() => root.unmount());
  });
});
