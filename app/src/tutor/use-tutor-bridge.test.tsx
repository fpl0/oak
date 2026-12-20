// Verifies useTurnEffects stays active inside useTutorBridge even when TutorChat is unmounted
// (panel collapsed, drawer closed, or breakpoint changed), and shows the monthly budget toast on notice frames.
import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: null }),
}));

import type { CapstoneReview, TutorTurnRequest } from "@oak/api";
import type { ReactNode } from "react";

const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { reduceTurn, runTutorTurn, startTurn } = await import("../lib/tutor-stream.ts");
const { useToasts } = await import("../ui/kit/Toast.tsx");
const { askReview, reviewRequestOf, setAvailability, useReviewRequests, useTutorContext } = await import(
  "./context.ts"
);
const { resetTurns, sendTurn, setTurnRunner } = await import("./turns.ts");
const { useTurnEffects } = await import("./use-tutor-bridge.ts");

type TurnState = ReturnType<typeof startTurn>;

const USAGE = {
  backend: "anthropic-api" as const,
  requests: 1,
  inputTokens: 100,
  outputTokens: 50,
  cacheReadInputTokens: 0,
  cacheCreationInputTokens: 0,
  cacheCreation1hInputTokens: 0,
  cacheCreation5mInputTokens: 0,
  costUsd: 0.05,
  includedInPlan: false,
  servedBy: ["claude-opus-5-5"],
};

const REVIEW: CapstoneReview = {
  strengths: [{ text: "Steady bass groove.", bars: [1, 4] }],
  revisions: [
    {
      title: "Land on the tonic",
      bars: [7, 8],
      why: "Resolves the phrase.",
      tryCode: 'bass: n("0").scale("C2:major")',
      skills: ["H02"],
    },
  ],
  listeningQuestion: "Does bar 8 feel settled?",
  linerNote: "A steady four-bar groove.",
};

function BridgeHost({ children }: { children?: ReactNode }) {
  useTurnEffects();
  return <>{children}</>;
}

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterEach(() => {
  act(() => root?.unmount());
  resetTurns();
  setTurnRunner(null);
  useReviewRequests.setState({ byThread: {} });
  useTutorContext.setState({ queue: [], notice: null });
  useToasts.setState({ items: [] });
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("useTurnEffects hoisted in useTutorBridge", () => {
  test("review completion and query invalidations still run when the panel collapses mid-stream", async () => {
    const qc = new QueryClient();
    const invalidated: string[][] = [];
    const origInvalidate = qc.invalidateQueries.bind(qc);
    qc.invalidateQueries = (async (filters?: { queryKey?: readonly unknown[] }) => {
      if (filters?.queryKey) invalidated.push(filters.queryKey.map(String));
      return origInvalidate(filters);
    }) as typeof qc.invalidateQueries;

    const gate = Promise.withResolvers<TurnState>();
    setTurnRunner((_r, opts) => {
      opts.onState?.(startTurn());
      return gate.promise;
    });
    setAvailability({ tutor: "ready", tutorBackend: "anthropic-api" });

    root = createRoot(container);
    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <BridgeHost>
            <div data-testid="fake-panel" />
          </BridgeHost>
        </QueryClientProvider>,
      );
    });

    const capThread = { subjectKind: "capstone" as const, subjectId: "C2" };
    act(() => {
      askReview({ capstoneId: "C2", title: "Capstone C2", code: 's("bd")' });
    });
    await act(async () => {
      await Bun.sleep(0);
    });
    expect(reviewRequestOf(capThread)?.phase).toBe("pending");

    // Simulate collapsing the panel (unmounting panel content while BridgeHost stays mounted in AppShell).
    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <BridgeHost />
        </QueryClientProvider>,
      );
    });

    // Finish the streaming review while the panel is collapsed.
    let done = reduceTurn(startTurn(), {
      type: "review",
      data: { reviewKind: "capstone", review: REVIEW },
    });
    done = reduceTurn(done, {
      type: "done",
      data: { stopReason: "end_turn", backend: "anthropic-api", iterations: 1, usage: USAGE },
    });
    await act(async () => {
      gate.resolve(done);
      await Bun.sleep(10);
    });

    expect(reviewRequestOf(capThread)?.phase).toBe("answered");
    const keys = invalidated.map((k) => k.join(":"));
    expect(keys).toContain("api:tutor.timeline");
    expect(keys).toContain("api:tutor.usage");
    expect(keys).toContain("api:tutor.status");
    expect(keys).toContain("api:capstones.get");
    expect(keys).toContain("api:tutor.reviews");
    expect(keys).toContain("api:album.track");
    expect(keys).toContain("api:transcriptions.get");
  });

  test("budget_soft_marker notice on the SSE stream triggers the one-time info toast", async () => {
    const qc = new QueryClient();
    const message = "Tutor spending passed your monthly marker. Details in Settings.";
    const wire = [
      `event: text\ndata: ${JSON.stringify({ delta: "Nice groove." })}\n\n`,
      `event: notice\ndata: ${JSON.stringify({ kind: "budget_soft_marker", message })}\n\n`,
      `event: done\ndata: ${JSON.stringify({ stopReason: "end_turn", backend: "anthropic-api", iterations: 1, usage: USAGE })}\n\n`,
    ].join("");
    const fakeFetch = async () =>
      new Response(wire, { status: 200, headers: { "Content-Type": "text/event-stream" } });
    setTurnRunner((r, opts) => runTutorTurn(r, { ...opts, fetch: fakeFetch }));

    root = createRoot(container);
    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <BridgeHost />
        </QueryClientProvider>,
      );
    });

    const req: TutorTurnRequest = {
      thread: { subjectKind: "general", subjectId: "general" },
      kind: "chat",
      userText: "Hi",
    };
    await act(async () => {
      await sendTurn(req, "Hi");
    });

    const toasts = useToasts.getState().items;
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({
      replaceKey: "tutor-budget-soft-marker",
      tone: "info",
      title: message,
    });
  });
});
