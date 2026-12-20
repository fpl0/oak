// Revive: switching from Revive to "Revive more" remounts Run cleanly, and SRS/drill completion invalidates
// `skills.revive` so subsequent Revive visits never read stale sets.
import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { DueBatch } from "@oak/api";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const batchOf = (id: string): DueBatch =>
  ({
    plannedSec: 120,
    budgetSec: 180,
    items: [{ kind: "srs", cardId: id }],
  }) as unknown as DueBatch;

const calls: { name: string; input: unknown }[] = [];
mock.module(new URL("../../lib/api.ts", import.meta.url).pathname, () => ({
  apiUrl: () => "/api/test",
  callApi: async (name: string, input: unknown) => {
    calls.push({ name, input });
    if (name === "skills.revive") {
      const more = (input as { query?: { more?: string } } | undefined)?.query?.more === "1";
      return batchOf(more ? "card-more" : "card-first");
    }
    return {};
  },
  callDestructive: async () => null,
}));

mock.module(new URL("../../lib/content.ts", import.meta.url).pathname, () => ({
  useContent: () => ({ data: { skills: { nodes: [{ id: "R01", name: "Pulse" }] } } }),
}));

mock.module(new URL("../../drills/WarmUp.tsx", import.meta.url).pathname, () => ({
  WarmUp: ({ batch, onDone }: { batch: DueBatch; onDone(): void }) => (
    <div data-testid="fake-warmup" data-count={batch.items.length}>
      <button type="button" data-testid="finish-warmup" onClick={onDone}>
        Finish
      </button>
    </div>
  ),
}));

mock.module(new URL("../../ui/shell/focus-header.ts", import.meta.url).pathname, () => ({
  useFocusHeaderContent: () => {},
}));

mock.module("@tanstack/react-router", () => ({
  useNavigate: () => () => {},
  Link: ({ children, ...rest }: { children: unknown; [k: string]: unknown }) => (
    <a href="#test" data-testid={rest["data-testid"] as string | undefined}>
      {children as never}
    </a>
  ),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { apiKey, useDrillFinish, useSrsReview } = await import("../../lib/queries.ts");
const { RevivePage } = await import("./RevivePage.tsx");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot> | null = null;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  calls.length = 0;
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
  });

describe("RevivePage and revive invalidation", () => {
  test("switching from Revive (done) to Revive more remounts Run instead of staying on Review finished", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    // Pre-seed both queries (the cached case where Run would never unmount without a key).
    qc.setQueryData(apiKey("skills.revive", { query: { skillId: "R01" } }), batchOf("card-first"));
    qc.setQueryData(apiKey("skills.revive", { query: { skillId: "R01", more: "1" } }), batchOf("card-more"));
    root = createRoot(container);
    act(() =>
      root?.render(
        <QueryClientProvider client={qc}>
          <RevivePage skillId="R01" more={false} />
        </QueryClientProvider>,
      ),
    );
    expect(container.querySelector('[data-testid="fake-warmup"]')).not.toBeNull();
    const finish = container.querySelector('[data-testid="finish-warmup"]') as HTMLButtonElement;
    act(() => finish.click());
    expect(container.querySelector('[data-testid="revive-done"]')).not.toBeNull();

    // Switch to "Revive more": Run must remount and show WarmUp again.
    act(() =>
      root?.render(
        <QueryClientProvider client={qc}>
          <RevivePage skillId="R01" more={true} />
        </QueryClientProvider>,
      ),
    );
    expect(container.querySelector('[data-testid="revive-done"]')).toBeNull();
    expect(container.querySelector('[data-testid="fake-warmup"]')).not.toBeNull();
  });

  test("useSrsReview and useDrillFinish invalidate skills.revive", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidated: unknown[][] = [];
    const orig = qc.invalidateQueries.bind(qc);
    qc.invalidateQueries = ((filters: { queryKey?: unknown[] }) => {
      if (filters?.queryKey) invalidated.push(filters.queryKey);
      return orig(filters);
    }) as typeof qc.invalidateQueries;

    let runSrs: (() => Promise<unknown>) | null = null;
    let runDrill: (() => Promise<unknown>) | null = null;
    function Harness() {
      const srs = useSrsReview();
      const drill = useDrillFinish();
      runSrs = () => srs.mutateAsync({} as never);
      runDrill = () => drill.mutateAsync({} as never);
      return null;
    }

    root = createRoot(container);
    act(() =>
      root?.render(
        <QueryClientProvider client={qc}>
          <Harness />
        </QueryClientProvider>,
      ),
    );
    await act(async () => {
      await runSrs?.();
    });
    await settle();
    expect(invalidated).toContainEqual(["api", "skills.revive"]);

    invalidated.length = 0;
    await act(async () => {
      await runDrill?.();
    });
    await settle();
    expect(invalidated).toContainEqual(["api", "skills.revive"]);
  });
});
