// Real Coda and preview lifecycle. Let the adapter's sample load and audible position
// move independently, as they do on a cold visit.
import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { PatternPlayer } from "@oak/strudel";
import { toolbox } from "../../../content/toolbox.ts";
import { ARPEGGIO_LEAD_MS } from "../session/ceremony-model.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const seen: string[] = [];
const notes: number[] = [];
const played: string[] = [];
let warm = Promise.resolve();
let awake = true;
let end: number | null;
let pos = 0;
let done = 0;
const oak = {
  unlock: async () => true,
  soundsIn: () => [],
  preload: () => warm,
  ui: { play: (tone: { midi: number }[]) => notes.push(...tone.map((t) => t.midi)) },
  recorder: { recording: false },
  coordinator: { get: () => ({ activeId: "hidden" }) },
  stopAll: () => {},
  transport: { activeEditorId: "hidden", audibleCycle: () => pos },
  createPatternPlayer() {
    let code = "";
    let playing = false;
    return {
      async load(...args: Parameters<PatternPlayer["load"]>) {
        code = args[0];
        return { ok: true, diagnostics: [] };
      },
      setEnd(value: number) {
        end = value;
      },
      async play() {
        playing = true;
        played.push(code);
      },
      get playing() {
        return playing;
      },
      stop() {
        playing = false;
      },
      dispose() {
        playing = false;
      },
    };
  },
};

mock.module("@tanstack/react-router", () => ({ Link: () => null }));
mock.module(new URL("../lib/oak.ts", import.meta.url).pathname, () => ({
  peekOak: () => (awake ? oak : null),
  getOak: async () => oak,
}));
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  useContent: () => ({ data: { toolbox } }),
}));
mock.module(new URL("../lib/queries.ts", import.meta.url).pathname, () => ({
  useUnlocks: () => ({ data: { items: [{ itemId: "tb.setcpm", seen: false }] } }),
  useUnlockSeen: () => ({ mutate: (v: { params: { id: string } }) => seen.push(v.params.id) }),
}));
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { CodaUnlock } = await import("../session/coda/CodaUnlock.tsx");
const { useUnlockPreview } = await import("./use-unlock-preview.ts");
const { useShell } = await import("../lib/shell-store.ts");

let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;
beforeEach(() => {
  seen.length = notes.length = played.length = 0;
  end = null;
  done = pos = 0;
  awake = true;
  warm = Promise.resolve();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  expect(useShell.getState().nowPlaying).toBeNull();
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

function draw() {
  act(() => root.render(<CodaUnlock toolIds={["tb.setcpm"]} onDone={() => done++} />));
}
function skip() {
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  });
}
const wait = (ms: number) =>
  act(async () => {
    await Bun.sleep(ms);
  });

test("Escape cancels the queued notes and the pending example, marking the unlock only once", async () => {
  draw();
  skip();
  await wait(ARPEGGIO_LEAD_MS + 60);
  expect(notes).toEqual([]);
  expect(played).toEqual([]);
  expect(seen).toEqual(["tb.setcpm"]);
  expect(done).toBe(1);
});

test("the tempo unlock shows the tempo itself and stops at two audible bars", async () => {
  draw();
  await wait(ARPEGGIO_LEAD_MS + 65);
  expect(container.querySelector("mark")?.textContent).toBe("setcpm(120/4)");
  expect(notes).toEqual([60, 64, 67, 65, 69, 72, 67, 71, 74, 72]);
  expect(end).toBe(2);
  expect(played).toHaveLength(1);
  expect(played[0]).toContain("setcpm(120/4)");
  expect(seen).toEqual(["tb.setcpm"]);
  pos = 2;
  await wait(75);
  expect(container.querySelector("[data-phase]")?.getAttribute("data-phase")).toBe("done");
  expect(useShell.getState().nowPlaying).toBeNull();
  skip();
  expect(seen).toEqual(["tb.setcpm"]);
  expect(done).toBe(1);
});

function Buttons() {
  const player = useUnlockPreview();
  const t = toolbox.find((t) => t.id === "tb.s");
  if (!t) throw new Error("Missing tb.s");
  return (
    <button type="button" onClick={() => player.play(t)}>
      {player.loading ? "Loading" : "Hear it"}
    </button>
  );
}

test("a manual listen works on a sleeping route and is cancellable before preload finishes", async () => {
  awake = false;
  const deferred = Promise.withResolvers<void>();
  warm = deferred.promise;
  act(() => root.render(<Buttons />));
  const click = () =>
    act(async () => {
      container.querySelector("button")?.click();
    });
  await click();
  expect(container.textContent).toBe("Loading");
  await act(async () => {
    useShell.getState().nowPlaying?.stop();
    deferred.resolve();
  });
  expect(played).toEqual([]);
  await click();
  expect(played).toHaveLength(1);
  expect(end).toBe(2);
});
