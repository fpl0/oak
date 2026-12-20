import { afterAll, afterEach, beforeAll, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { useEffect } from "react";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let warmupMounts = 0;
let warmupUnmounts = 0;

mock.module(new URL("../../lib/grader-client.ts", import.meta.url).pathname, () => ({
  analyzeCode: async () => ({ ok: true, events: [] }),
  graderHost: async () => ({}),
  gradeInBrowser: async () => ({}),
  lintInBrowser: async () => ({ ok: true, diagnostics: [] }),
  disposeGraderHost: async () => {},
}));
mock.module(new URL("../../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: undefined, isPending: false, isError: false }),
}));
mock.module(new URL("./WarmUp.tsx", import.meta.url).pathname, () => ({
  WarmUp: () => {
    useEffect(() => {
      warmupMounts++;
      return () => {
        warmupUnmounts++;
      };
    }, []);
    return <div data-testid="warmup-stub" />;
  },
}));
mock.module(new URL("../write/PartEditor.tsx", import.meta.url).pathname, () => ({
  PartEditor: () => <div data-testid="editor-stub" />,
}));
mock.module(new URL("../../lib/use-preview.ts", import.meta.url).pathname, () => ({
  usePreview: () => ({
    playing: null,
    loading: false,
    bar: 0,
    error: null,
    toggle: async () => {},
    stop: () => {},
    clearError: () => {},
  }),
}));
mock.module(new URL("../../voice/use-voice.ts", import.meta.url).pathname, () => ({
  useVoice: () => ({ quiet: { quiet: false } }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { current, freshBook, nextRound, putRound, saveBook } = await import("./takes.ts");
const { default: FollowLine } = await import("./FollowLine.tsx");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  localStorage.clear();
  warmupMounts = 0;
  warmupUnmounts = 0;
});

afterAll(() => {
  container.remove();
  GlobalRegistrator.unregister();
});

test("WarmUp remounts (stopping preview audio) when switching between parts or rounds", () => {
  // Seed two rounds where Round 1 has its first ("solo") take kept so switching between parts & rounds is enabled.
  let book = freshBook();
  const r0 = current(book);
  r0.solo.heard = true;
  r0.solo.first = { text: 'note("c4 d4 e4")', pitches: [60, 62, 64] };
  book = putRound(book, r0);
  book = nextRound(book);
  book = { ...book, current: 0 };
  expect(saveBook(book)).toBe(true);

  root = createRoot(container);
  act(() => {
    root.render(<FollowLine />);
  });
  expect(warmupMounts).toBe(1);
  expect(warmupUnmounts).toBe(0);

  // Starts on "With the band" (mix) since solo is kept; switch to "Alone" (solo).
  const soloBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Alone"));
  expect(soloBtn).toBeDefined();
  act(() => {
    soloBtn?.click();
  });
  expect(warmupUnmounts).toBe(1);
  expect(warmupMounts).toBe(2);

  // Switch from Round 1 (index 0) to Round 2 (index 1) via the round selector.
  const select = container.querySelector('select[aria-label="Saved melody practice"]') as HTMLSelectElement;
  expect(select).toBeDefined();
  act(() => {
    const setVal = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
    setVal?.call(select, "1");
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(warmupUnmounts).toBe(2);
  expect(warmupMounts).toBe(3);
});
