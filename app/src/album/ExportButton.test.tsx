import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

interface Deferred<T> {
  promise: Promise<T>;
  resolve(v: T): void;
  reject(e: unknown): void;
}
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

let renderGate: Deferred<{ wavBlob(): Blob; durationS: number; tailS: number }> = deferred();
let lastSignal: AbortSignal | undefined;
const renderPieceMock = mock((req: { signal?: AbortSignal }) => {
  lastSignal = req.signal;
  return renderGate.promise;
});
const fetchQueryMock = mock(async () => ({
  fileName: "test-track-v1.wav",
  code: 'drums: s("bd")',
  meter: "4/4" as const,
  loopBars: 4,
  bpm: 100,
  key: null,
  band: null,
  mutes: [],
  songRelease: null,
}));

mock.module("@oak/strudel/offline", () => ({
  renderPiece: renderPieceMock,
  PieceRenderError: class PieceRenderError extends Error {
    code = "aborted";
  },
}));
mock.module("@tanstack/react-query", () => ({
  useQueryClient: () => ({ fetchQuery: fetchQueryMock }),
}));
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  analyzeCode: async () => ({ ok: true, events: [] }),
  graderHost: async () => ({}),
  gradeInBrowser: async () => ({}),
  lintInBrowser: async () => ({ ok: true, diagnostics: [] }),
  disposeGraderHost: async () => {},
}));
mock.module(new URL("../capstone/content.ts", import.meta.url).pathname, () => ({
  bandKeyText: (k: { tonic: string; mode: string }) => `${k.tonic}4:${k.mode}`,
  bandSetupFor: () => null,
  bandTracksFor: () => [],
  useCapstoneContent: () => ({
    data: { bands: [], capstones: [] },
    refetch: async () => ({ data: { bands: [], capstones: [] } }),
  }),
}));
mock.module(new URL("../lib/queries.ts", import.meta.url).pathname, () => ({
  apiQuery: (name: string, opts: unknown) => ({ queryKey: [name, opts] }),
  useCourseProgress: () => ({ data: undefined }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { ExportButton } = await import("./ExportButton.tsx");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const origCreateObjectURL = URL.createObjectURL;
const origRevokeObjectURL = URL.revokeObjectURL;
const createdUrls: string[] = [];

beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  URL.createObjectURL = () => {
    const u = `blob:test-${createdUrls.length + 1}`;
    createdUrls.push(u);
    return u;
  };
  URL.revokeObjectURL = () => {};
});

afterEach(() => {
  act(() => root?.unmount());
  createdUrls.length = 0;
  renderPieceMock.mockClear();
  fetchQueryMock.mockClear();
  lastSignal = undefined;
  renderGate = deferred();
});

afterAll(async () => {
  URL.createObjectURL = origCreateObjectURL;
  URL.revokeObjectURL = origRevokeObjectURL;
  await GlobalRegistrator.unregister();
});

const byTest = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe("ExportButton cancellation & version switch", () => {
  test("switching version mid-export aborts without clobbering the new version's idle state or saving a file", async () => {
    root = createRoot(container);
    act(() => root.render(<ExportButton trackId="tr_1" version={1} />));

    act(() => byTest("export-wav")?.click());
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(byTest("export-cancel")).not.toBeNull();
    expect(lastSignal?.aborted).toBe(false);

    // Switch to version 2 while version 1's render is still pending.
    act(() => root.render(<ExportButton trackId="tr_1" version={2} />));
    expect(lastSignal?.aborted).toBe(true);
    expect(byTest("export-done")).toBeNull();
    expect(byTest("export-error")).toBeNull();

    // Even if renderPiece resolves or rejects late after abort, it must neither save nor clobber v2's state.
    await act(async () => {
      renderGate.resolve({ wavBlob: () => new Blob(["wav"]), durationS: 4, tailS: 0 });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(createdUrls).toEqual([]);
    expect(byTest("export-done")).toBeNull();
    expect(byTest("export-error")).toBeNull();
  });

  test("cancelling right as renderPiece resolves skips saveBlob and shows the cancel message", async () => {
    root = createRoot(container);
    act(() => root.render(<ExportButton trackId="tr_1" version={1} />));

    act(() => byTest("export-wav")?.click());
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(byTest("export-cancel")).not.toBeNull();

    act(() => byTest("export-cancel")?.click());
    expect(lastSignal?.aborted).toBe(true);

    // Simulate renderPiece resolving instead of throwing AbortError after abort was requested.
    await act(async () => {
      renderGate.resolve({ wavBlob: () => new Blob(["wav"]), durationS: 4, tailS: 0 });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(createdUrls).toEqual([]);
    expect(byTest("export-done")?.textContent).toContain("The export was cancelled. Nothing was saved.");
  });
});
