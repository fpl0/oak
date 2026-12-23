import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { createCoordinator } from "../../../packages/strudel/src/coordinator.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let coordinator = createCoordinator();
let startedSources: { stop: ReturnType<typeof mock>; onended: (() => void) | null }[] = [];
let analysisGate: Promise<void> | null = null;

function fakeCtx() {
  return {
    currentTime: 0,
    createBuffer: () => ({ copyToChannel: () => {} }),
    createGain: () => ({
      gain: { value: 1 },
      connect: () => {},
      disconnect: () => {},
    }),
    createBufferSource: () => {
      const src = {
        buffer: null as unknown,
        loop: false,
        onended: null as (() => void) | null,
        connect: (dest: unknown) => dest,
        start: () => {},
        stop: mock(() => {}),
      };
      startedSources.push(src);
      return src;
    },
  };
}

let fakeOak = {
  coordinator,
  ctx: fakeCtx(),
  master: { input: {} },
  unlock: async () => true,
};

mock.module("@oak/strudel/offline", () => ({
  renderPiece: async () => ({
    left: new Float32Array(44100).fill(0.1),
    right: new Float32Array(44100).fill(0.1),
    sampleRate: 44100,
    cps: 0.5,
    bars: 2,
    durationS: 4,
    tailS: 0,
  }),
  PieceRenderError: class PieceRenderError extends Error {
    code = "aborted";
  },
}));
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  analyzeCode: async () => {
    if (analysisGate) await analysisGate;
    return { ok: false };
  },
  graderHost: async () => ({}),
  gradeInBrowser: async () => ({}),
  lintInBrowser: async () => ({ ok: true, diagnostics: [] }),
  disposeGraderHost: async () => {},
}));
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: undefined, isPending: false, isError: false }),
}));
mock.module(new URL("../workbench/services.tsx", import.meta.url).pathname, () => ({
  useWorkbenchServices: () => ({ oak: fakeOak }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { MatchedCompare } = await import("./MatchedCompare.tsx");

const SIDES = [
  {
    id: "a",
    label: "Draft 1",
    code: 'drums: s("bd")',
    band: null,
    key: null,
    meter: "4/4" as const,
    loopBars: 2,
  },
  {
    id: "b",
    label: "Draft 2",
    code: 'drums: s("sd")',
    band: null,
    key: null,
    meter: "4/4" as const,
    loopBars: 2,
  },
];

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});

afterEach(() => {
  act(() => root?.unmount());
  coordinator = createCoordinator();
  startedSources = [];
  analysisGate = null;
  fakeOak = {
    coordinator,
    ctx: fakeCtx(),
    master: { input: {} },
    unlock: async () => true,
  };
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const byTest = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe("MatchedCompare coordinator integration", () => {
  test("cancel restores the controls before a slow length check returns and a late failure stays cancelled", async () => {
    const gate = Promise.withResolvers<void>();
    analysisGate = gate.promise;
    const sides = SIDES.map(({ loopBars: _, ...s }) => s);
    root = createRoot(container);
    act(() => root.render(<MatchedCompare sides={sides} />));
    await act(async () => byTest("compare-a")?.click());
    const cancel = byTest("compare-progress")?.querySelector("button");
    expect(cancel).toBeDefined();
    act(() => cancel?.click());
    expect(coordinator.get().activeId).toBeNull();
    expect(byTest("compare-progress")).toBeNull();
    expect(byTest("compare-a")?.hasAttribute("disabled")).toBe(false);
    await act(async () => gate.reject(new Error("late failure")));
    expect(container.querySelector("[role=alert]")).toBeNull();
    expect(startedSources).toHaveLength(0);
    analysisGate = null;
    await act(async () => byTest("compare-b")?.click());
    expect(byTest("compare-b")?.getAttribute("aria-pressed")).toBe("true");
  });

  test("a successful retry clears the previous output error even when it reuses both renders", async () => {
    root = createRoot(container);
    act(() => root.render(<MatchedCompare sides={SIDES} />));
    fakeOak.unlock = async () => false;
    await act(async () => byTest("compare-a")?.click());
    expect(coordinator.get().activeId).toBeNull();
    expect(container.querySelector("[role=alert]")?.textContent).toContain("Try starting");
    fakeOak.unlock = async () => true;
    await act(async () => byTest("compare-b")?.click());
    expect(byTest("compare-b")?.getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelector("[role=alert]")).toBeNull();
  });

  test("claims oak.coordinator on play, stops when an editor claims, and releases on stop/end/unmount", async () => {
    root = createRoot(container);
    act(() => root.render(<MatchedCompare sides={SIDES} />));

    await act(async () => {
      byTest("compare-a")?.click();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(coordinator.get().kind).toBe("external");
    expect(coordinator.get().activeId).toMatch(/^matched-compare-/);
    expect(startedSources).toHaveLength(1);
    expect(byTest("compare-a")?.getAttribute("aria-pressed")).toBe("true");

    // Another source (e.g. adjacent Workbench editor) claims the coordinator -> stops MatchedCompare cleanly.
    let releaseEditor = () => {};
    act(() => {
      releaseEditor = coordinator.claim({ id: "editor-1", kind: "editor", stop: () => {} });
    });
    expect(startedSources[0]?.stop).toHaveBeenCalledTimes(1);
    expect(byTest("compare-a")?.getAttribute("aria-pressed")).toBe("false");
    releaseEditor();

    // Start again and let playback end naturally -> releases coordinator.
    await act(async () => {
      byTest("compare-b")?.click();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(coordinator.get().kind).toBe("external");
    act(() => {
      startedSources[1]?.onended?.();
    });
    expect(coordinator.get().activeId).toBeNull();

    // Start again and unmount -> stops source and releases coordinator.
    await act(async () => {
      byTest("compare-a")?.click();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(coordinator.get().kind).toBe("external");
    act(() => root.unmount());
    expect(startedSources[2]?.stop).toHaveBeenCalledTimes(1);
    expect(coordinator.get().activeId).toBeNull();
  });
});
