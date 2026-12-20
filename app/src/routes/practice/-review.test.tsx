import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { DueBatch, FactDeck } from "@oak/api";
import type { ReactNode } from "react";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let mockDueQuery: {
  isPending: boolean;
  isError: boolean;
  error?: unknown;
  data?: DueBatch;
  refetch: () => Promise<void>;
} = {
  isPending: false,
  isError: false,
  data: { label: "Warm-up", items: [], moreAvailable: false },
  refetch: async () => {},
};
let mockBootQuery: {
  isPending: boolean;
  isError: boolean;
  error?: unknown;
  data?: { day: string };
  refetch: () => Promise<void>;
} = { isPending: false, isError: false, data: { day: "2026-11-10" }, refetch: async () => {} };
let mockMoreResponse: DueBatch = { label: "Extra", items: [], moreAvailable: false };
let mockDoneSet = new Set<string>();
let warmUpDoneCallback: ((end: "complete" | "deferred") => void) | null = null;

mock.module("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  redirect: (opts: unknown) => ({ __redirect: true, ...((opts as Record<string, unknown>) ?? {}) }),
  Link: ({ children, className }: { children?: ReactNode; className?: string }) => (
    <a href="#mock" className={className}>
      {children}
    </a>
  ),
}));
mock.module(new URL("../../lib/queries.ts", import.meta.url).pathname, () => ({
  useDue: () => mockDueQuery,
  useBootstrap: () => mockBootQuery,
}));
mock.module(new URL("../../lib/api.ts", import.meta.url).pathname, () => ({
  callApi: async () => mockMoreResponse,
}));
mock.module(new URL("../../drills/inflight.ts", import.meta.url).pathname, () => ({
  doneItems: () => mockDoneSet,
}));
mock.module(new URL("../../drills/WarmUp.tsx", import.meta.url).pathname, () => ({
  WarmUp: ({ onDone, batch }: { onDone: (e: "complete" | "deferred") => void; batch: DueBatch }) => {
    warmUpDoneCallback = onDone;
    return <div data-testid="fake-warmup" data-count={batch.items.length} />;
  },
}));
mock.module(new URL("../../drills/FactMusic.tsx", import.meta.url).pathname, () => ({
  FactMusic: () => null,
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { itemKey } = await import("../../drills/warmup-model.ts");
const { KeymapProvider } = await import("../../ui/keys/KeymapProvider.tsx");
const { answerText, FactSet } = await import("../../drills/FactSet.tsx");
const { Route: ReviewRoute } = await import("./review.tsx");
const { Route: GymRedirectRoute } = await import("../gym.tsx");
const { Route: ReviewRedirectRoute } = await import("../review.tsx");

let box: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  mockDoneSet = new Set();
  warmUpDoneCallback = null;
  mockDueQuery = {
    isPending: false,
    isError: false,
    data: { label: "Warm-up", items: [], moreAvailable: false },
    refetch: async () => {},
  };
  mockBootQuery = {
    isPending: false,
    isError: false,
    data: { day: "2026-11-10" },
    refetch: async () => {},
  };
  box = document.createElement("div");
  document.body.appendChild(box);
  root = createRoot(box);
});

afterEach(() => {
  act(() => root.unmount());
  box.remove();
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("FactSet answerText & summary Enter hotkey", () => {
  test("answerText converts musical flats without corrupting English words ending in b", () => {
    expect(answerText({ text: ["sub"] })).toBe("sub");
    expect(answerText({ text: ["knob"] })).toBe("knob");
    expect(answerText({ text: ["dub", "club", "About"] })).toBe("dub club About");
    expect(answerText({ text: ["Bb"] })).toBe("B♭");
    expect(answerText({ text: ["Bb major"] })).toBe("B♭ major");
    expect(answerText({ text: ["C", "Eb", "G"] })).toBe("C E♭ G");
    expect(answerText({ text: ["Bbm7"] })).toBe("B♭m7");
    expect(answerText({ text: ["Bb^7"] })).toBe("B♭^7");
    expect(answerText({ text: ["Bbo7"] })).toBe("B♭o7");
    expect(answerText({ text: ["Bbsus"] })).toBe("B♭sus");
    expect(answerText({ text: ["2b"] })).toBe("2♭");
    expect(answerText({ text: ["F#"] })).toBe("F♯");
  });

  test("FactSet summary screen triggers onDone on Enter hotkey even when button is not focused", () => {
    const deck: FactDeck = {
      id: "deck.test",
      title: "Test Deck",
      unit: "U01",
      cards: [
        {
          id: "card.1",
          prompt: { text: "What note?" },
          answer: { text: ["C"] },
        } as FactDeck["cards"][number],
      ],
    };
    const doneResults: unknown[] = [];

    act(() => {
      root.render(
        <KeymapProvider focusRoute={() => false}>
          <FactSet
            data={{ content: { decks: [deck] } as never }}
            cardIds={["card.1"]}
            practice
            doneLabel="Continue"
            onDone={(r) => doneResults.push(r)}
          />
        </KeymapProvider>,
      );
    });

    // Flip card then advance to summary screen.
    const flip = box.querySelector<HTMLButtonElement>('[data-testid="fact-flip"]');
    expect(flip).not.toBeNull();
    act(() => flip?.click());
    const finishBtn = Array.from(box.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
      b.textContent?.includes("Finish"),
    );
    expect(finishBtn).not.toBeNull();
    act(() => finishBtn?.click());

    expect(box.querySelector('[data-testid="fact-summary"]')).not.toBeNull();
    // Move focus back to body so Enter must be handled via useHotkeys, not native button activation.
    document.body.focus();

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(doneResults).toHaveLength(1);
  });
});

describe("/practice/review error handling & littleMore deduplication", () => {
  const ReviewComponent = (ReviewRoute as unknown as { component: () => ReactNode }).component;

  test("renders ErrorState when bootstrap fails", () => {
    mockBootQuery = {
      isPending: false,
      isError: true,
      error: new Error("Bootstrap failed"),
      refetch: async () => {},
    };

    act(() => {
      root.render(<ReviewComponent />);
    });

    expect(box.querySelector('[role="alert"]')).not.toBeNull();
    expect(box.textContent).toContain("Bootstrap failed");
  });

  test("littleMore filters already-finished items via withoutDone and reports empty when all were done", async () => {
    const item1 = {
      id: "2026-11-10:0",
      kind: "facts" as const,
      familyId: null,
      members: [],
      cardIds: ["c1"],
    };
    const item2 = {
      id: "2026-11-10:1",
      kind: "facts" as const,
      familyId: null,
      members: [],
      cardIds: ["c2"],
    };
    mockDueQuery = {
      isPending: false,
      isError: false,
      data: { label: "Today's review", items: [item1], moreAvailable: true },
      refetch: async () => {},
    };
    mockMoreResponse = { label: "Extra", items: [item2], moreAvailable: false };

    act(() => {
      root.render(<ReviewComponent />);
    });

    // Complete first block so "A little more" appears.
    act(() => warmUpDoneCallback?.("complete"));
    expect(box.querySelector('[data-testid="review-done"]')).not.toBeNull();

    // Mark item2's key as already done today.
    mockDoneSet = new Set([itemKey(item2)]);
    const moreBtn = Array.from(box.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
      b.textContent?.includes("A little more"),
    );
    expect(moreBtn).toBeDefined();

    await act(async () => {
      moreBtn?.click();
      await Promise.resolve();
    });

    // Because withoutDone filtered out the already-done item, it shows the empty message instead of an empty block.
    expect(box.textContent).toContain("That was everything for today.");
  });
});

describe("Legacy route redirects", () => {
  test("/gym redirects to /practice and /review redirects to /practice/review", () => {
    const gymBeforeLoad = (GymRedirectRoute as unknown as { beforeLoad: () => void }).beforeLoad;
    const reviewBeforeLoad = (ReviewRedirectRoute as unknown as { beforeLoad: () => void }).beforeLoad;

    let gymThrown: unknown;
    try {
      gymBeforeLoad();
    } catch (e) {
      gymThrown = e;
    }
    expect(gymThrown).toEqual({ __redirect: true, to: "/practice", search: {}, replace: true });

    let reviewThrown: unknown;
    try {
      reviewBeforeLoad();
    } catch (e) {
      reviewThrown = e;
    }
    expect(reviewThrown).toEqual({ __redirect: true, to: "/practice/review", replace: true });
  });

  test("PracticeHub filters done review items via withoutDone and uses consistent Practice cards heading", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const src = readFileSync(resolve(import.meta.dirname, "index.tsx"), "utf8");
    expect(src).toContain('import { withoutDone } from "./review.tsx"');
    expect(src).toContain("const remaining = due.data ? withoutDone(due.data) : null;");
    expect(src).toContain("Practice cards");
    expect(src).not.toContain("Practise cards");
  });
});
