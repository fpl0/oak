// Real notes, Dialog and usePreview. Drive the adapter's audible clock without waiting for a two-minute song.
import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { EditorHandle, PatternPlayer } from "@oak/strudel";
import { draftStamp, FINAL_LISTEN_PREFIX, NO_NOTES, readNotes } from "./final-listen.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let position = 0;
let ready = true;
let active = false;
let loaded: Parameters<PatternPlayer["load"]> | null = null;
let end: number | null = null;
let warming = Promise.resolve();
const oak = {
  unlock: async () => true,
  recorder: { recording: false },
  coordinator: {
    get: () => ({ activeId: "test", kind: "pattern-player" }),
    subscribe: () => () => {},
  },
  stopAll: () => {},
  transport: { activeEditorId: "test", audibleCycle: () => position },
  createPatternPlayer: () => ({
    load: async (...args: Parameters<PatternPlayer["load"]>) => {
      loaded = args;
      // The player warms its excerpt during load. Keep Cancel available until it settles.
      await warming;
      return { ok: ready, diagnostics: [] };
    },
    setEnd: (at: number) => {
      end = at;
    },
    play: async () => {
      active = true;
    },
    stop: () => {
      active = false;
    },
    get playing() {
      return active;
    },
    dispose: () => {
      active = false;
    },
  }),
};
mock.module(new URL("../lib/oak.ts", import.meta.url).pathname, () => ({ getOak: async () => oak }));
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { FinalListen } = await import("./FinalListen.tsx");
const { useShell } = await import("../lib/shell-store.ts");

let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;
beforeEach(() => {
  position = 0;
  loaded = null;
  ready = true;
  end = null;
  active = false;
  warming = Promise.resolve();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  for (const id of ["c7", "other"]) localStorage.removeItem(FINAL_LISTEN_PREFIX + id);
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const code = 'setcpm(112/4)\nmel: arrange([32, note("d4 f4")], [8, note("e4 g4")])';
function draw(text = code, bars: number | null = 40, sketchId = "c7", editorText = text) {
  const editor = () =>
    ({
      recordingSource: () => ({
        code: editorText,
        lessonCtx: { key: null, meter: "4/4", defaultBpm: 104, loopBars: 4 },
        lint: { profile: "graded", allowPreview: false, unlocked: new Set(), meter: "4/4", key: null },
        band: null,
      }),
    }) as EditorHandle;
  act(() =>
    root.render(
      <FinalListen
        key={sketchId}
        project={sketchId === "c7" ? "C7" : "CF-A"}
        sketchId={sketchId}
        code={text}
        bars={bars}
        sections={[
          { text: "Chorus", label: "chorus", startBar: 0, bars: 32 },
          { text: "Bridge", label: "bridge", startBar: 32, bars: 8 },
        ]}
        editor={editor}
      />,
    ),
  );
}
function button(label: string) {
  const b = [...container.querySelectorAll("button")].find((item) => item.textContent?.includes(label));
  if (!b) throw new Error(`Missing ${label}`);
  return b;
}
const click = (label: string) =>
  act(async () => {
    button(label).click();
  });
const dialog = () => container.querySelector("dialog[open]");
const write = (which: number, value: string) => {
  const el = container.querySelectorAll("input,textarea")[which];
  if (!el) throw new Error("Missing field");
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")?.set?.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const advance = (to: number) =>
  act(async () => {
    position = to;
    await Bun.sleep(75);
  });

test("C7 hides the guides, marks a bar by ear and keeps the learner’s change through reopening and edits", async () => {
  draw();
  await click("Final listen");
  write(0, "I want my last chorus to surprise me.");
  write(2, "I let the bass arrive late.");
  expect(readNotes("c7").bar).toBe("");
  await click("Listen without guides");
  expect(active).toBe(true);
  expect(end).toBe(40);
  expect(loaded).toMatchObject([
    code,
    {
      bars: 40,
      cps: 0,
      band: null,
      lessonCtx: { defaultBpm: 104, meter: "4/4" },
      lint: { profile: "graded", allowPreview: false },
    },
  ]);
  await advance(32.25);
  expect(dialog()?.textContent).not.toMatch(/33|bar|bass|chorus/i);
  await click("Mark this moment");
  expect(readNotes("c7").bar).toBe("33");
  expect(readNotes("c7").played).toBeNull();
  expect(dialog()?.textContent).not.toContain("33");
  await advance(40);
  expect(active).toBe(false);
  expect(dialog()).toBeNull();
  expect(readNotes("c7")).toMatchObject({
    intention: "I want my last chorus to surprise me.",
    bar: "33",
    revision: "I let the bass arrive late.",
    played: draftStamp(code),
  });
  expect(localStorage.getItem(`${FINAL_LISTEN_PREFIX}c7`)).not.toContain("arrange");
  draw(code, 40, "other");
  expect(readNotes("other")).toEqual(NO_NOTES);
  draw();
  expect(container.textContent).toContain("Played to the end");
  expect(container.querySelector("input")?.value).toBe("33");
  const edit = code.replace("d4", "c4");
  draw(edit);
  expect(container.textContent).toContain("edited the draft");
  await click("Final listen");
  expect(container.textContent).toContain("still the right spot");
  await click("Keep this bar");
  expect(container.textContent).not.toContain("still the right spot");
  draw(edit.replace("32", "16"), 24);
  expect(container.textContent).toContain("ends at bar 24");
  expect(container.querySelector("input")?.value).toBe("33");
  write(1, "19");
  expect(container.textContent).not.toContain("ends at bar 24");
  expect(readNotes("c7").revision).toContain("bass");
});

test("CF-A can play past bar 64. Early stops, interruptions and draft edits never count as a full pass", async () => {
  const longer = code.replace("32", "72");
  draw(longer, 80, "other");
  await click("Listen without guides");
  expect(end).toBe(80);
  await advance(67.99);
  await click("Mark this moment");
  await click("Stop");
  expect(readNotes("other")).toMatchObject({ bar: "68", played: null });
  await click("Listen without guides");
  act(() => useShell.getState().nowPlaying?.stop());
  expect(dialog()).toBeNull();
  await click("Listen without guides");
  draw(`${longer} `, null, "other");
  expect(active).toBe(false);
  expect(button("Listen without guides").disabled).toBe(true);
  expect(readNotes("other").played).toBeNull();
});

test("an unsynchronised editor, a failed load or cancellation never starts a stale pass", async () => {
  draw(code, 40, "c7", "silence");
  await click("Listen without guides");
  expect(loaded).toBeNull();
  expect(container.textContent).toContain("editor");
  draw();
  ready = false;
  await click("Listen without guides");
  expect(container.textContent).toContain("could not be played");
  ready = true;
  let wake!: () => void;
  warming = new Promise((resolve) => {
    wake = resolve;
  });
  await click("Listen without guides");
  await click("Cancel");
  await act(async () => {
    wake();
  });
  expect(active).toBe(false);
  expect(dialog()).toBeNull();
  expect(readNotes("c7").played).toBeNull();
});

test("invalid saved notes are safe to replace. Bar 0 is never a location in the song", async () => {
  localStorage.setItem(`${FINAL_LISTEN_PREFIX}c7`, '{"bar":false}');
  draw();
  await click("Final listen");
  write(1, "0");
  expect(container.textContent).toContain("Start counting at bar 1");
  write(1, "3");
  expect(readNotes("c7").bar).toBe("3");
});

test("a blind transition marks the actual song bar but never claims a full listen", async () => {
  draw(code, 40, "single");
  await click("Final listen");
  await click("Play without guides");
  expect(end).toBe(4);
  expect(loaded?.[1]).toMatchObject({ fromBar: 30, bars: 4 });
  await advance(2.1);
  expect(dialog()?.textContent).not.toMatch(/33|bar|bridge|chorus/i);
  await click("Mark this moment");
  await advance(4);
  expect(readNotes("single")).toMatchObject({ bar: "33", played: null });
  expect(container.textContent).toContain("starts at bar 33");
  draw(`${code} `, 40, "single");
  expect(container.textContent).not.toContain("starts at bar 33");
});
