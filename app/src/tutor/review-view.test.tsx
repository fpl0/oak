// Verifies ReviewView renders a capstone review's `answer` first (in both Tutor Panel and compact Album views),
// matching ReviewCard, and hides strengths when empty.
import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test";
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
import type { ReactNode } from "react";
import type { TutorSubject } from "./context.ts";
import type { TokenContext } from "./music-tokens.ts";

const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { ReviewView } = await import("./ReviewView.tsx");

const THREAD: SubjectRef = { subjectKind: "capstone", subjectId: "C2" };
const SUBJECT: TutorSubject = {
  thread: THREAD,
  title: "Capstone C2",
  tutorOpen: true,
  capstoneId: "C2",
};
const CTX: TokenContext = { terms: [], introduced: null, tools: [], unlocked: null };
const BASE: CapstoneReview = {
  strengths: [{ text: "Steady bass groove.", bars: [1, 4] }],
  revisions: [
    {
      title: "Land on the tonic",
      bars: [7, 8],
      why: "Ending on degree 1 settles the phrase.",
      tryCode: 'bass: n("0").scale("C2:major")',
      skills: ["H02"],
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
const byTest = (id: string) => container.querySelector(`[data-testid="${id}"]`);
const before = (a: Element, b: Element) =>
  (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

describe("ReviewView", () => {
  test("renders capstone review answer first in both full and compact views", () => {
    const answer = "Yes, [[bars:7-8]] settle cleanly when the bass returns to [[deg:1]].";
    for (const compact of [false, true]) {
      render(
        <ReviewView
          data={{ reviewKind: "capstone", review: { ...BASE, answer } }}
          subject={SUBJECT}
          thread={THREAD}
          ctx={CTX}
          id={`r-${compact}`}
          compact={compact}
        />,
      );
      const ans = byTest("review-answer");
      const strengths = byTest("review-strengths");
      const revisions = byTest("review-revisions");
      expect(ans).not.toBeNull();
      expect(container.textContent).toContain("Your question, answered");
      expect(ans?.textContent).toContain("bars 7–8");
      expect(ans && strengths && before(ans, strengths)).toBe(true);
      expect(ans && revisions && before(ans, revisions)).toBe(true);
      act(() => root.unmount());
    }
  });

  test("omits review-answer when absent, null or blank, and omits strengths when empty", () => {
    for (const answer of [undefined, null, "   "]) {
      const review: CapstoneReview =
        answer === undefined ? { ...BASE, strengths: [] } : { ...BASE, strengths: [], answer };
      render(
        <ReviewView
          data={{ reviewKind: "capstone", review }}
          subject={SUBJECT}
          thread={THREAD}
          ctx={CTX}
          id="r-none"
        />,
      );
      expect(byTest("review-answer")).toBeNull();
      expect(byTest("review-strengths")).toBeNull();
      expect(byTest("review-revisions")).not.toBeNull();
      act(() => root.unmount());
    }
  });
});
