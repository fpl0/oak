// Verifies CodeCard renders card.explanation through InlineMarkdown (so music tokens become playable chips and
// inline formatting renders) and displays Strudel angle-bracket titles like `<C F G C>` literally.
import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module("@tanstack/react-router", () => ({
  Link: ({ children, ...rest }: { children?: unknown; [k: string]: unknown }) => (
    <a {...rest}>{children as never}</a>
  ),
  useNavigate: () => async () => {},
}));
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: null }),
}));
mock.module(new URL("../lib/use-preview.ts", import.meta.url).pathname, () => ({
  usePreview: () => ({
    playing: null,
    loading: false,
    error: null,
    toggle: async () => {},
    stop: () => {},
  }),
}));

import type { CardData, SubjectRef } from "@oak/api";
import type { ReactNode } from "react";
import { registerTutorHost, type TutorSubject } from "./context.ts";
import type { TokenContext } from "./music-tokens.ts";

const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { CodeCard } = await import("./CodeCard.tsx");

const THREAD: SubjectRef = { subjectKind: "lesson", subjectId: "U05.L01" };
const SUBJECT: TutorSubject = {
  thread: THREAD,
  title: "Chords",
  tutorOpen: true,
  lessonId: "U05.L01",
};
const CTX: TokenContext = {
  terms: [],
  introduced: null,
  tools: [],
  unlocked: null,
  key: { tonic: "C", mode: "major" },
};

const BASE_CARD: CardData = {
  cardId: "card-1",
  toolUseId: "tu-1",
  kind: "example",
  title: "Cycle through <C F G C>",
  code: 'chords: chord("<C F G C>").voicing().s("piano")',
  explanation: "Hear **[[chord:G/B]]** lead into [[chord:C]] in [[bars:1-2]] using `chord()`.",
  bars: 4,
  apply: "preview_only",
  applyAllowed: false,
  lockedTools: [],
};

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterEach(() => {
  act(() => root?.unmount());
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

function render(node: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  root = createRoot(container);
  act(() => root.render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>));
}

describe("CodeCard", () => {
  test("renders angle-bracket titles literally and explanation via InlineMarkdown with music token chips", () => {
    render(<CodeCard card={BASE_CARD} subject={SUBJECT} thread={THREAD} ctx={CTX} />);

    const heading = container.querySelector("h4");
    expect(heading?.textContent).toBe("Cycle through <C F G C>");

    const chips = [...container.querySelectorAll("[data-token]")];
    expect(chips.map((el) => [el.getAttribute("data-token"), el.textContent])).toEqual([
      ["chord", "G/B"],
      ["chord", "C"],
      ["bars", "bars 1–2"],
    ]);
    expect(container.querySelector("strong")?.textContent).toBe("G/B");
    expect(container.querySelector("p code")?.textContent).toBe("chord()");
    expect(container.textContent).not.toContain("[[chord:");
    expect(container.textContent).not.toContain("[[bars:");
  });

  test("renders a disabled Apply button with meter-mismatch tooltip when editor meter differs from card meter", () => {
    let unregister = () => {};
    act(() => {
      unregister = registerTutorHost({ thread: THREAD, applyCode: () => true });
    });
    try {
      const card: CardData = {
        ...BASE_CARD,
        cardId: "card-waltz",
        code: 'setcpm(90/3)\nmel: note("c4 e4 g4").s("piano")',
        bars: 1,
        music: { meter: "3/4", key: "C:major", bpm: 90 },
        apply: "applicable",
        applyAllowed: true,
      };
      const subject: TutorSubject = {
        ...SUBJECT,
        editor: { slug: "test-ed", meter: "4/4" },
      };
      render(<CodeCard card={card} subject={subject} thread={THREAD} ctx={CTX} />);

      const applyBtn = [...container.querySelectorAll<HTMLButtonElement>("button")].find(
        (b) => b.textContent?.trim() === "Apply",
      );
      expect(applyBtn).toBeDefined();
      expect(applyBtn?.disabled).toBe(true);
      expect(applyBtn?.title).toBe("Different meter — use Apply to new sketch");
    } finally {
      act(() => unregister());
    }
  });
});
