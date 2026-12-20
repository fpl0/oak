import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReleasedTrack } from "./illustrated/IllustratedOakMap.tsx";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const navigated: unknown[] = [];
let capturedOnOpenTrack: ((trackId: string) => void) | undefined;

mock.module("@tanstack/react-router", () => ({
  Link: () => null,
  useNavigate: () => (opts: unknown) => {
    navigated.push(opts);
    return Promise.resolve();
  },
}));

mock.module(new URL("../lib/api.ts", import.meta.url).pathname, () => ({
  callApi: async () => ({
    tracks: [
      {
        id: "trk-42",
        title: "First Groove",
        capstoneId: "C1",
        createdAt: "2026-01-01T00:00:00Z",
      } as ReleasedTrack,
    ],
  }),
  callDestructive: async () => null,
  apiUrl: () => "",
}));

mock.module(new URL("./use-oak.ts", import.meta.url).pathname, () => ({
  useOak: () => ({
    content: { isError: false, data: { families: [], decks: [], cards: [] } },
    map: { isPending: false, isError: false },
    families: { data: undefined },
    model: {
      graph: { nodes: [{ id: "R01", unit: "U01", title: "Pulse" }], edges: [] },
      layout: { nodes: [{ id: "R01" }], byId: new Map([["R01", { id: "R01" }]]) },
      states: new Map(),
      next: { sessionId: null, kind: "lesson", targets: [], written: false, grows: false },
      units: new Map(),
      openUnits: new Map(),
      lessonStatus: new Map(),
      lessonTitle: new Map(),
      authored: new Set(),
      reviveSec: 0,
      quiet: { on: false },
      core: "active",
      course: "active",
      tracks: [],
    },
  }),
}));

mock.module(new URL("./illustrated/index.ts", import.meta.url).pathname, () => ({
  IllustratedOakMap: (p: { onOpenTrack?: (id: string) => void; releasedTracks?: ReleasedTrack[] }) => {
    capturedOnOpenTrack = p.onOpenTrack;
    const t = p.releasedTracks?.[0];
    return t ? (
      <a
        href={`/album/${t.id}`}
        data-testid="acorn-link"
        onClick={(e) => {
          if (p.onOpenTrack) {
            e.preventDefault();
            p.onOpenTrack(t.id);
          }
        }}
      >
        {t.title}
      </a>
    ) : null;
  },
}));

mock.module(new URL("../ui/keys/KeymapProvider.tsx", import.meta.url).pathname, () => ({
  useHotkeys: () => {},
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { apiKey } = await import("../lib/queries.ts");
const { OakTree } = await import("./OakTree.tsx");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let qc: QueryClient;

beforeEach(() => {
  navigated.length = 0;
  capturedOnOpenTrack = undefined;
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(apiKey("album.get"), {
    tracks: [
      {
        id: "trk-42",
        title: "First Groove",
        capstoneId: "C1",
        createdAt: "2026-01-01T00:00:00Z",
      },
    ],
  });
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

test("OakTree passes onOpenTrack to OakMap so clicking a released acorn uses SPA navigation", () => {
  act(() => {
    root.render(
      <QueryClientProvider client={qc}>
        <OakTree />
      </QueryClientProvider>,
    );
  });

  expect(typeof capturedOnOpenTrack).toBe("function");
  const link = container.querySelector<HTMLAnchorElement>('[data-testid="acorn-link"]');
  expect(link).toBeTruthy();

  const ev = new MouseEvent("click", { bubbles: true, cancelable: true });
  act(() => {
    link?.dispatchEvent(ev);
  });

  expect(ev.defaultPrevented).toBe(true);
  expect(navigated).toEqual([{ to: "/album/$trackId", params: { trackId: "trk-42" } }]);
});
