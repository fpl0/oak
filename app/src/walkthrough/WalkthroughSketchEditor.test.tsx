import { afterAll, afterEach, beforeAll, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { SketchDetail, WalkthroughStatus } from "@oak/api";
import * as core from "@strudel/core";
import * as mini from "@strudel/mini";
import { transpiler } from "@strudel/transpiler";
import * as webaudio from "@strudel/webaudio";
import { SAMPLE_WALKTHROUGH } from "../../../content/walkthroughs/_sample/def.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { act, createElement } = await import("react");
const { createRoot } = await import("react-dom/client");
const def = {
  ...SAMPLE_WALKTHROUGH,
  helper: { file: "helper.strudel", repo: "fixture", commit: "fixture", names: ["acidenv"], stubs: [] },
};
const helper = "register('acidenv', (x, pat) => pat.lpf(x * 2000));";
mock.module(new URL("../../../content/walkthroughs/index.ts", import.meta.url).pathname, () => ({
  walkthroughs: [def],
}));
let rows: WalkthroughStatus[] = [];
mock.module(new URL("./queries.ts", import.meta.url).pathname, () => ({
  useWalkthroughs: () => ({ data: rows, isPending: false, isError: false }),
  readWalkthroughFile: async () => helper,
}));
const stop = mock(() => {});
mock.module(new URL("../lib/oak.ts", import.meta.url).pathname, () => ({
  getOak: async () => ({ stopAll: stop }),
}));
let editorProps: Record<string, unknown> | undefined;
mock.module(new URL("../studio/SketchEditor.tsx", import.meta.url).pathname, () => ({
  SketchEditor: (props: Record<string, unknown>) => {
    editorProps = props;
    return createElement("div", {}, "editor");
  },
}));
const { WalkthroughSketchEditor } = await import("./WalkthroughSketchEditor.tsx");
const { scopeFingerprint } = await import("../../../packages/strudel/src/walkthrough-scope.ts");
let root: ReturnType<typeof createRoot> | null = null;
const sketch = { id: "sk_walk" } as SketchDetail;
beforeAll(async () => {
  await core.evalScope(core, mini, webaudio);
  webaudio.registerSynthSounds();
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  editorProps = undefined;
});
afterAll(() => GlobalRegistrator.unregister());
const status = (): WalkthroughStatus => ({
  id: def.id,
  fetched: true,
  corrupt: [],
  missing: [],
  progress: { sketchId: sketch.id, step: 1, finishedAt: null },
  trackId: null,
});
async function mount() {
  const container = document.createElement("div");
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(WalkthroughSketchEditor, { sketch }));
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  return container;
}

test("opening a walkthrough sketch installs its real helper, passes tutor/prelude/names, and restores scope on leaving", async () => {
  rows = [status()];
  const baseline = scopeFingerprint();
  await mount();
  expect(editorProps).toMatchObject({
    tutorSubject: { subjectKind: "walkthrough", subjectId: def.id },
    extraNames: ["acidenv"],
    prelude: expect.stringContaining("acidenv"),
  });
  const { pattern } = await core.evaluate('s("sine").acidenv(0.5)', transpiler);
  expect(core.isPattern(pattern)).toBe(true);
  expect(pattern.queryArc(0, 1)[0]?.value.cutoff).toBe(1000);
  await act(async () => root?.unmount());
  root = null;
  expect(stop).toHaveBeenCalled();
  expect(scopeFingerprint()).toBe(baseline);
  await expect(core.evaluate('s("sine").acidenv(0.5)', transpiler)).rejects.toThrow(/acidenv/);
});

test("ordinary sketch keeps the original editor props", async () => {
  rows = [];
  await mount();
  expect(editorProps).toEqual({ sketch });
});

test("missing walkthrough files block evaluation and explain fetching", async () => {
  rows = [{ ...status(), fetched: false }];
  const container = await mount();
  expect(editorProps).toBeUndefined();
  expect(container.textContent).toContain(`bun run walkthrough:fetch ${def.id}`);
});
