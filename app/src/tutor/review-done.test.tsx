// Verifies ReviewCard and ReviewView share "Mark done" revision state via useReviewDone without stale overwrites.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: null }),
}));
mock.module(new URL("./CodeCard.tsx", import.meta.url).pathname, () => ({
  CodeCard: () => null,
}));

import type { CapstoneReview, SubjectRef } from "@oak/api";
import type { TutorSubject } from "./context.ts";
import type { TokenContext } from "./music-tokens.ts";

const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { ReviewCard } = await import("../capstone/ReviewCard.tsx");
const { ReviewView } = await import("./ReviewView.tsx");
const { migrateDone, readDone, writeDone } = await import("./review-done.ts");
const { settledReviewEntryId } = await import("./Timeline.tsx");

const THREAD: SubjectRef = { subjectKind: "capstone", subjectId: "C2" };
const SUBJECT: TutorSubject = {
  thread: THREAD,
  title: "Capstone C2",
  tutorOpen: true,
  capstoneId: "C2",
};
const CTX: TokenContext = { terms: [], introduced: null, tools: [], unlocked: null };
const REVIEW: CapstoneReview = {
  strengths: [{ text: "Steady bass groove.", bars: [1, 4] }],
  revisions: [
    {
      title: "Land on the tonic",
      bars: [7, 8],
      why: "Ending on degree 1 settles the phrase.",
      tryCode: 'bass: n("0").scale("C2:major")',
      skills: ["H02"],
    },
    {
      title: "Thin the hats in bar 4",
      bars: [4, 4],
      why: "Gives the turnaround room to breathe.",
      tryCode: 'drums: s("bd ~ sd ~")',
      skills: ["R02"],
    },
  ],
  listeningQuestion: "Does bar 8 feel settled?",
  linerNote: "A steady four-bar groove.",
};

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
beforeEach(() => {
  localStorage.clear();
  writeDone("conv-sync-1", []);
});
afterEach(() => {
  act(() => root?.unmount());
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("useReviewDone pub/sub sync", () => {
  test("ticking in ReviewView immediately updates ReviewCard and second tick in ReviewCard preserves the first", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    root = createRoot(container);
    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <ReviewCard review={REVIEW} doneId="conv-sync-1" />
          <ReviewView
            data={{ reviewKind: "capstone", review: REVIEW }}
            subject={SUBJECT}
            thread={THREAD}
            ctx={CTX}
            id="conv-sync-1"
          />
        </QueryClientProvider>,
      );
    });

    const card = container.querySelector('[data-testid="review-card"]') as HTMLElement;
    const view = container.querySelector('[data-testid="review"]') as HTMLElement;
    const cardBtns = () => card.querySelectorAll<HTMLButtonElement>('[data-testid="review-mark-done"]');
    const viewBtns = () => view.querySelectorAll<HTMLButtonElement>('[data-testid="review-mark-done"]');

    // Tick revision 0 in ReviewView (TutorPanel): ReviewCard (BriefPanel) reflects it immediately.
    act(() => {
      viewBtns()[0]?.click();
    });
    expect(viewBtns()[0]?.getAttribute("aria-pressed")).toBe("true");
    expect(cardBtns()[0]?.getAttribute("aria-pressed")).toBe("true");
    expect(readDone("conv-sync-1")).toEqual([0]);

    // Tick revision 1 in ReviewCard: revision 0 stays ticked (no stale overwrite).
    act(() => {
      cardBtns()[1]?.click();
    });
    expect(cardBtns()[0]?.getAttribute("aria-pressed")).toBe("true");
    expect(cardBtns()[1]?.getAttribute("aria-pressed")).toBe("true");
    expect(viewBtns()[0]?.getAttribute("aria-pressed")).toBe("true");
    expect(viewBtns()[1]?.getAttribute("aria-pressed")).toBe("true");
    expect(readDone("conv-sync-1")).toEqual([0, 1]);

    // Cross-tab storage event updates both views.
    act(() => {
      localStorage.setItem("oak.review-done.conv-sync-1", JSON.stringify([1]));
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "oak.review-done.conv-sync-1",
          newValue: JSON.stringify([1]),
        }),
      );
    });
    expect(cardBtns()[0]?.getAttribute("aria-pressed")).toBe("false");
    expect(cardBtns()[1]?.getAttribute("aria-pressed")).toBe("true");
    expect(viewBtns()[0]?.getAttribute("aria-pressed")).toBe("false");
    expect(viewBtns()[1]?.getAttribute("aria-pressed")).toBe("true");
  });

  test("migrateDone transfers live turn ticks to settled history entry id and clears the temporary live key", () => {
    writeDone("live-42", [0]);
    writeDone("conv-7-3", [1]);
    migrateDone("live-42", "conv-7-3");
    expect(readDone("conv-7-3")).toEqual([0, 1]);
    expect(readDone("live-42")).toEqual([]);
    expect(localStorage.getItem("oak.review-done.live-42")).toBeNull();

    const matched = settledReviewEntryId(
      {
        startedAt: Date.parse("2026-12-20T12:00:00Z"),
        state: {
          review: { reviewKind: "capstone", review: REVIEW },
          meta: { conversationId: "conv-7" },
        } as never,
      },
      [
        {
          conversationId: "conv-7",
          seq: 1,
          role: "user",
          review: null,
          at: "2026-12-20T12:00:00Z",
        },
        {
          conversationId: "conv-7",
          seq: 2,
          role: "assistant",
          review: { reviewKind: "capstone", review: REVIEW },
          at: "2026-12-20T12:00:05Z",
        },
      ],
    );
    expect(matched).toBe("conv-7-2");
  });
});
