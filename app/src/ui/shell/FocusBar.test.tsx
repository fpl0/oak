import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module(new URL("../../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: undefined, isPending: false, isError: false }),
}));
mock.module(new URL("../../lib/queries.ts", import.meta.url).pathname, () => ({
  useCourseProgress: () => ({ data: undefined }),
  useDue: () => ({ data: undefined }),
  useHealth: () => ({ data: { tutorBackend: null } }),
}));
mock.module(new URL("../../lib/settings.ts", import.meta.url).pathname, () => ({
  usePreferenceSync: () => {},
}));
mock.module(new URL("../../lib/unlocked.ts", import.meta.url).pathname, () => ({
  useUnlockedSet: () => ({ unlocked: new Set(), ready: true }),
}));
mock.module(new URL("../../tutor/use-tutor-bridge.ts", import.meta.url).pathname, () => ({
  useTutorBridge: () => {},
}));
mock.module(new URL("../../capture/CaptureButton.tsx", import.meta.url).pathname, () => ({
  CaptureButton: () => null,
  CaptureHost: () => null,
}));
mock.module(new URL("../../feedback/FeltOffButton.tsx", import.meta.url).pathname, () => ({
  FeltOffButton: () => null,
}));
mock.module(new URL("../../feedback/FeltOffDialog.tsx", import.meta.url).pathname, () => ({
  FeltOffDialog: () => null,
}));
mock.module(new URL("./CommandPalette.tsx", import.meta.url).pathname, () => ({
  CommandPalette: () => null,
}));
mock.module(new URL("./GlobalKeys.tsx", import.meta.url).pathname, () => ({
  GlobalKeys: () => null,
}));
mock.module(new URL("./TrackCommands.tsx", import.meta.url).pathname, () => ({
  TrackCommands: () => null,
}));
mock.module(new URL("./TutorPanel.tsx", import.meta.url).pathname, () => ({
  TutorPanel: () => null,
}));
mock.module(new URL("./UpdateNotice.tsx", import.meta.url).pathname, () => ({
  UpdateNotice: () => null,
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } = await import(
  "@tanstack/react-router"
);
const { useShell } = await import("../../lib/shell-store.ts");
const { AppShell } = await import("./AppShell.tsx");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  useShell.getState().setNowPlaying(null);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  useShell.getState().setNowPlaying(null);
  await act(async () => root.unmount());
  container.remove();
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

async function renderOnFocusRoute() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const rootRoute = createRootRoute({
    component: () => (
      <AppShell>
        <div>Lesson content</div>
      </AppShell>
    ),
  });
  const lessonRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/learn/$id",
    component: () => null,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([lessonRoute]),
    history: createMemoryHistory({ initialEntries: ["/learn/U01.L01"] }),
  });
  await router.load();
  await act(async () => {
    root.render(
      <QueryClientProvider client={qc}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
  });
}

test("FocusBar renders NowPlaying with a working Stop button on focus routes", async () => {
  await renderOnFocusRoute();
  const focusBar = container.querySelector('[data-oak-chrome="focus"]');
  expect(focusBar).not.toBeNull();
  expect(focusBar?.querySelector('[data-testid="now-playing"]')).toBeNull();

  const stop = mock(() => {
    useShell.getState().setNowPlaying(null);
  });
  act(() => {
    useShell.getState().setNowPlaying({ label: "Midnight Groove", stop });
  });

  const np = focusBar?.querySelector('[data-testid="now-playing"]');
  expect(np).not.toBeNull();
  expect(np?.textContent).toContain("Midnight Groove");

  const stopBtn = focusBar?.querySelector<HTMLButtonElement>('[data-testid="now-playing-stop"]');
  expect(stopBtn).not.toBeNull();
  act(() => {
    stopBtn?.click();
  });

  expect(stop).toHaveBeenCalledTimes(1);
  expect(focusBar?.querySelector('[data-testid="now-playing"]')).toBeNull();
});
