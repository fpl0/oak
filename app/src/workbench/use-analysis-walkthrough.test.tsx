import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { createBunGraderHost } from "@oak/grader/host/bun";
import { walkthroughPrelude } from "../../../packages/strudel/src/walkthrough-scope.ts";
import { type AnalysisState, useAnalysis } from "./use-analysis.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { act, createElement } = await import("react");
const { createRoot } = await import("react-dom/client");
setDefaultTimeout(60_000);
const host = createBunGraderHost({ backend: "bun-worker", toolbox: [], spare: false });
const code = 'note("c4").s("sine").acidenv(0.5)';
const prelude = walkthroughPrelude({
  publicRoot: "/api/walkthroughs/wt.sample/files/",
  sampleMaps: [],
  helperSource: "register('acidenv', (x, pat) => pat.lpf(x * 2000));",
  helperStubs: [],
});
let state: AnalysisState | undefined;
function Probe({ prelude }: { prelude?: string }) {
  state = useAnalysis(host, code, {
    bars: 1,
    meter: "4/4",
    key: null,
    band: null,
    staff: false,
    staffLabels: "none",
    debounceMs: 0,
    lint: {
      profile: "studio",
      unlocked: new Set(),
      allowPreview: true,
      meter: "4/4",
      key: null,
      extraNames: ["acidenv"],
    },
    ...(prelude === undefined ? {} : { prelude }),
  });
  return null;
}
afterAll(async () => {
  await host.dispose();
  await GlobalRegistrator.unregister();
});

test("workbench analysis switches its helper realm when prelude changes, with code unchanged", async () => {
  const root = createRoot(document.createElement("div"));
  const settle = async () => {
    for (let i = 0; i < 100 && (!state || state.pending); i++)
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
    expect(state?.pending).toBe(false);
  };
  try {
    await act(async () => root.render(createElement(Probe, {})));
    await settle();
    expect(state?.error?.message).toContain("acidenv");
    await act(async () => root.render(createElement(Probe, { prelude })));
    await settle();
    expect(state?.error).toBeNull();
    expect(state?.model).not.toBeNull();
    await act(async () => root.render(createElement(Probe, {})));
    await settle();
    expect(state?.error?.message).toContain("acidenv");
  } finally {
    await act(async () => root.unmount());
  }
});
