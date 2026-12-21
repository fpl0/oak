// Verifies ResizeHandle cleans up window pointermove listeners on pointercancel and on unmount.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: null }),
}));
mock.module(new URL("./TutorChat.tsx", import.meta.url).pathname, () => ({
  TutorChat: () => <div data-testid="mock-tutor-chat" />,
}));
mock.module(new URL("./dev-hook.ts", import.meta.url).pathname, () => ({
  installTutorDevHook: () => {},
}));

const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { KeymapProvider } = await import("../ui/keys/KeymapProvider.tsx");
const { TutorPanel } = await import("../ui/shell/TutorPanel.tsx");
const { usePrefs } = await import("../ui/theme/prefs.ts");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const origMatchMedia = window.matchMedia;

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
  container = document.createElement("div");
  document.body.appendChild(container);
});

beforeEach(() => {
  usePrefs.setState({ tutorWidth: 360, tutorOpen: true });
});

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
});

afterAll(async () => {
  window.matchMedia = origMatchMedia;
  await GlobalRegistrator.unregister();
});

async function mountPanel() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  root = createRoot(container);
  await act(async () => {
    root.render(
      <QueryClientProvider client={qc}>
        <KeymapProvider>
          <TutorPanel />
        </KeymapProvider>
      </QueryClientProvider>,
    );
  });
  return container.querySelector('[data-testid="tutor-resize"]') as HTMLDivElement;
}

describe("TutorPanel ResizeHandle", () => {
  test("pointercancel stops resizing and removes window pointermove listener", async () => {
    const handle = await mountPanel();
    expect(handle).not.toBeNull();
    act(() => {
      handle.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: 500, pointerId: 1 }));
    });
    act(() => {
      window.dispatchEvent(new PointerEvent("pointermove", { clientX: 460 }));
    });
    expect(usePrefs.getState().tutorWidth).toBe(400);

    act(() => {
      window.dispatchEvent(new PointerEvent("pointercancel"));
    });
    act(() => {
      window.dispatchEvent(new PointerEvent("pointermove", { clientX: 400 }));
    });
    expect(usePrefs.getState().tutorWidth).toBe(400);
  });

  test("unmounting mid-drag removes window pointermove listener", async () => {
    const handle = await mountPanel();
    expect(handle).not.toBeNull();
    act(() => {
      handle.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: 500, pointerId: 1 }));
    });
    act(() => {
      window.dispatchEvent(new PointerEvent("pointermove", { clientX: 470 }));
    });
    expect(usePrefs.getState().tutorWidth).toBe(390);

    // Unmount mid-drag (e.g., collapsing panel or closing view).
    act(() => {
      root.unmount();
    });
    act(() => {
      window.dispatchEvent(new PointerEvent("pointermove", { clientX: 350 }));
    });
    expect(usePrefs.getState().tutorWidth).toBe(390);
  });
});
