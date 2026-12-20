import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { GraderHost } from "@oak/grader";
import type { AnalysisOptions, AnalysisState } from "./use-analysis.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { useAnalysis } = await import("./use-analysis.ts");

let container: HTMLDivElement;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const baseOpts = (overrides: Partial<AnalysisOptions> = {}): AnalysisOptions => ({
  bars: 4,
  meter: "4/4",
  key: { tonic: "C", mode: "major" },
  lint: { profile: "lesson", allowPreview: false, unlocked: new Set() },
  band: null,
  staff: false,
  staffLabels: "none",
  debounceMs: 40,
  ...overrides,
});

interface PendingCall {
  code: string;
  signal: AbortSignal | undefined;
  resolve: (r: unknown) => void;
}

describe("useAnalysis duplicate-run and abort guards", () => {
  test("cancels pending debounce on shape change or analyzeNow and clears pending on abort with no replacement", async () => {
    const calls: PendingCall[] = [];
    const grader = {
      analyze: (code: string, _opts: unknown, signal?: AbortSignal) =>
        new Promise((resolve) => {
          calls.push({ code, signal, resolve });
        }),
    } as unknown as GraderHost;

    let latest!: AnalysisState & { analyzeNow(code: string): void };
    function Harness({ g, code, opts }: { g: GraderHost | null; code: string; opts: AnalysisOptions }) {
      latest = useAnalysis(g, code, opts);
      return null;
    }

    const root = createRoot(container);
    // 1. Mount runs immediately once (no duplicate debounced run).
    act(() => root.render(<Harness g={grader} code='note("c4")' opts={baseOpts()} />));
    expect(calls).toHaveLength(1);
    expect(latest.pending).toBe(true);

    // Wait past debounceMs: still only 1 call.
    await act(async () => new Promise((r) => setTimeout(r, 70)));
    expect(calls).toHaveLength(1);

    // Resolve initial run cleanly.
    await act(async () => {
      calls[0]?.resolve({
        ok: false,
        error: { kind: "syntax", message: "test" },
      });
      await Promise.resolve();
    });
    expect(latest.pending).toBe(false);

    // 2. Code change schedules debounce, then shape change runs immediately and clears debounce timer.
    act(() => root.render(<Harness g={grader} code='note("d4")' opts={baseOpts()} />));
    expect(calls).toHaveLength(1); // still debouncing
    act(() => root.render(<Harness g={grader} code='note("d4")' opts={baseOpts({ bars: 8 })} />));
    expect(calls).toHaveLength(2);
    expect(calls[1]?.code).toBe('note("d4")');
    // Waiting past debounceMs must NOT fire a duplicate run for the same code+shape.
    await act(async () => new Promise((r) => setTimeout(r, 70)));
    expect(calls).toHaveLength(2);

    // 3. Code change followed by analyzeNow clears the pending debounce timer.
    act(() => root.render(<Harness g={grader} code='note("e4")' opts={baseOpts({ bars: 8 })} />));
    expect(calls).toHaveLength(2);
    act(() => latest.analyzeNow('note("e4")'));
    expect(calls).toHaveLength(3);
    expect(calls[1]?.signal?.aborted).toBe(true);
    await act(async () => new Promise((r) => setTimeout(r, 70)));
    expect(calls).toHaveLength(3);

    // 4. Clearing grader while in-flight aborts run 3 and clears pending: false.
    expect(latest.pending).toBe(true);
    act(() => root.render(<Harness g={null} code='note("e4")' opts={baseOpts({ bars: 8 })} />));
    expect(calls[2]?.signal?.aborted).toBe(true);
    expect(latest.pending).toBe(false);

    act(() => root.unmount());
  });

  test("forwards meter into bandCodeFor so 3/4 learner tempo fills Band {{bpm}} accurately", async () => {
    const seenBand: string[] = [];
    const grader = {
      analyze: (_code: string, opts: { band?: string }) => {
        if (opts.band) seenBand.push(opts.band);
        return Promise.resolve({ ok: false, error: { kind: "syntax", message: "noop" } });
      },
    } as unknown as GraderHost;

    function Harness() {
      useAnalysis(
        grader,
        'setcpm(90/3)\nnote("c4")',
        baseOpts({
          meter: "3/4",
          band: {
            band: "band.test",
            flavour: "flavour.test",
            code: 'setcpm({{bpm}}/3)\ndrums: s("hh")',
            followsLearnerKey: false,
            tracks: ["drums"],
          },
        }),
      );
      return null;
    }

    const root = createRoot(container);
    act(() => root.render(<Harness />));
    expect(seenBand).toHaveLength(1);
    expect(seenBand[0]).toContain("setcpm(90/3)");
    act(() => root.unmount());
  });
});
