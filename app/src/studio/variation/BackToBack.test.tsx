// The real player waits for the audible end of each item. Only the audio engine is fake.
import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { PatternPlayer } from "@oak/strudel";
import { BACK_TO_BACK_WORDS, barSeconds, type SequenceItem } from "./sequence.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
let plays = 0;
let silenced = 0;
let owner = "test";
const recorder = { recording: false };
let failAt = -1;
type LoadOptions = Parameters<PatternPlayer["load"]>[1];
const options: LoadOptions[] = [];
let elapsed = () => 0;
mock.module(new URL("../../lib/oak.ts", import.meta.url).pathname, () => ({
  getOak: async () => ({
    unlock: async () => true,
    preload: async () => {},
    soundsIn: () => [],
    recorder,
    master: { level: () => ({ peak: 0 }) },
    coordinator: {
      get: () => ({ activeId: owner, kind: "pattern-player" }),
      subscribe: () => () => {},
    },
    stopAll: () => {
      silenced++;
    },
    transport: { activeEditorId: "test", audibleCycle: () => elapsed() },
    createPatternPlayer() {
      let seconds = 1;
      return {
        playing: false,
        load: async (code: string, opts: LoadOptions) => {
          options.push(opts);
          seconds = barSeconds(code, opts.lessonCtx?.meter ?? "4/4", opts.lessonCtx?.defaultBpm);
          return { ok: plays++ !== failAt, diagnostics: [] };
        },
        play() {
          this.playing = true;
          const start = Date.now();
          elapsed = () => (Date.now() - start) / (seconds * 1000);
        },
        setEnd() {},
        stop() {
          this.playing = false;
        },
        dispose() {
          this.playing = false;
        },
      };
    },
  }),
}));
const { BackToBack } = await import("./BackToBack.tsx");
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const completed: [SequenceItem, number][] = [];
const current: (number | null)[] = [];
beforeEach(() => {
  plays = 0;
  silenced = 0;
  owner = "test";
  recorder.recording = false;
  options.length = 0;
  failAt = -1;
  completed.length = 0;
  current.length = 0;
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
const sleep = (ms: number) =>
  act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
const click = async (id: string) => {
  const button = container.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
  expect(button).not.toBeNull();
  await act(async () => button.click());
};
async function mount(bars: number) {
  const items: SequenceItem[] = [0, 1, 2].map((i) => ({
    id: `v${i + 1}`,
    label: `Item ${i + 1}`,
    code: "setcpm(6000/4)",
    bars,
    meter: "4/4",
  }));
  await act(async () =>
    root.render(
      <BackToBack
        items={items}
        playLabel="Play"
        onPlayed={(item, i) => completed.push([item, i])}
        onCurrent={(i) => current.push(i)}
      />,
    ),
  );
  await click("back-to-back-play");
  return items;
}

test("the player changes from the parent's saved verse to the sibling's own pulse", async () => {
  const keys = ["3/4", "6/8"] as const;
  const items = keys.map((meter, i) => {
    const key = { tonic: "F", mode: "major" } as const;
    return {
      id: `v${i + 1}`,
      label: `Version ${i + 1}`,
      code: 'mel: note("f4")',
      bars: 1,
      meter,
      fromBar: i === 0 ? 4 : 0,
      context: {
        lessonCtx: { meter, key, defaultBpm: i === 0 ? 4500 : 3000, loopBars: i === 0 ? 12 : 4 },
        lint: { profile: "studio" as const, meter, key, unlocked: new Set<never>(), allowPreview: true },
        band: null,
      },
    };
  });
  await act(async () => root.render(<BackToBack items={items} playLabel="Play" />));
  await click("back-to-back-play");
  await sleep(250);
  expect(options).toHaveLength(2);
  expect(options[0]).toMatchObject({ fromBar: 4, bars: 1, lessonCtx: items[0]?.context.lessonCtx });
  expect(options[1]).toMatchObject({ bars: 1, lessonCtx: items[1]?.context.lessonCtx });
  expect(options[1]?.fromBar).toBeUndefined();
});

test("AC9: all three completed boundaries report matching items in order", async () => {
  const items = await mount(1);
  await sleep(300);
  expect(completed).toEqual(items.map((item, i) => [item, i]));
  expect(current).toEqual([0, 1, 2, null]);
  expect(silenced).toBe(0);
});
test("AC10: Stop during the second item reports only the first", async () => {
  const items = await mount(25);
  for (let i = 0; i < 30 && !current.includes(1); i++) await sleep(50);
  expect(current.at(-1)).toBe(1);
  await click("back-to-back-stop");
  expect(silenced).toBe(1);
  await sleep(1500);
  expect(completed).toEqual([[items[0], 0]]);
  expect(current.at(-1)).toBeNull();
});
test("AC11: a failed second play reports only the first and explains the stop", async () => {
  failAt = 1;
  const items = await mount(1);
  await sleep(300);
  expect(completed).toEqual([[items[0], 0]]);
  expect(container.querySelector('[data-testid="back-to-back-problem"]')?.textContent).toBe(
    BACK_TO_BACK_WORDS.didNotRun("Item 2"),
  );
  expect(current.at(-1)).toBeNull();
});
test("unmount cancels an unfinished item's boundary", async () => {
  await mount(1);
  act(() => root.unmount());
  root = createRoot(container);
  await sleep(100);
  expect(completed).toEqual([]);
});
test("a new run after Stop never reports the old unfinished item", async () => {
  const items = await mount(1);
  await click("back-to-back-stop");
  await click("back-to-back-play");
  await sleep(300);
  expect(completed).toEqual(items.map((item, i) => [item, i]));
});

test("stopping an older preview leaves the next player and active recordings alone", async () => {
  await mount(25);
  owner = "another";
  await click("back-to-back-stop");
  expect(silenced).toBe(0);
  owner = "test";
  await click("back-to-back-play");
  recorder.recording = true;
  await click("back-to-back-stop");
  expect(silenced).toBe(0);
});

test("changing resetKey stops a playing frozen queue so edits never keep playing stale audio", async () => {
  const items: SequenceItem[] = [0, 1].map((i) => ({
    id: `v${i + 1}`,
    label: `Chord ${i + 1}`,
    code: "setcpm(6000/4)",
    bars: 25,
    meter: "4/4",
  }));
  await act(async () =>
    root.render(
      <BackToBack
        items={items}
        playLabel="Hear A then B"
        resetKey="code-v1|1|C:major"
        onCurrent={(i) => current.push(i)}
        onPlayed={(item, i) => completed.push([item, i])}
      />,
    ),
  );
  await click("back-to-back-play");
  expect(current.at(-1)).toBe(0);
  await act(async () =>
    root.render(
      <BackToBack
        items={items}
        playLabel="Hear A then B"
        resetKey="code-v2|1|C:major"
        onCurrent={(i) => current.push(i)}
        onPlayed={(item, i) => completed.push([item, i])}
      />,
    ),
  );
  expect(silenced).toBe(1);
  expect(current.at(-1)).toBeNull();
  expect(completed).toEqual([]);
});
