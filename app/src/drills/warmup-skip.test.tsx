import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { DueBatch, FamilyDef, FamilyId, WarmupItem } from "@oak/api";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const marked: Array<{ day: string; key: string }> = [];
let mockQuiet = false;

const defs = new Map<string, FamilyDef>([
  [
    "fam.pit.compare",
    {
      id: "fam.pit.compare",
      title: "Pitch compare",
      generator: "pitch-compare",
      mic: false,
      levels: [],
    } as unknown as FamilyDef,
  ],
  [
    "fam.pit.match",
    {
      id: "fam.pit.match",
      title: "Pitch match",
      generator: "pitch-match",
      mic: true,
      levels: [],
    } as unknown as FamilyDef,
  ],
]);

mock.module(new URL("./inflight.ts", import.meta.url).pathname, () => ({
  clearWarmupSummary: () => {},
  loadWarmupSummary: () => null,
  saveWarmupSummary: () => {},
  markItemDone: (day: string, key: string) => {
    marked.push({ day, key });
  },
}));
mock.module(new URL("./use-drill-data.ts", import.meta.url).pathname, () => ({
  useAfterSet: () => () => {},
  useDrillData: () => ({
    status: "ready",
    data: {
      defs,
      states: new Map(),
      profile: { quiet: mockQuiet },
      content: { decks: [] },
    },
  }),
}));
mock.module(new URL("./DrillRunner.tsx", import.meta.url).pathname, () => ({
  DrillRunner: ({
    onContinue,
  }: {
    onContinue: (r: { drillSessionId: string; meanCredit: number }) => void;
  }) => (
    <button
      type="button"
      data-testid="mock-finish-drill"
      onClick={() => onContinue({ drillSessionId: "drl_1", meanCredit: 1 })}
    >
      Complete set
    </button>
  ),
}));
mock.module(new URL("./FactSet.tsx", import.meta.url).pathname, () => ({
  FactSet: () => <div data-testid="mock-fact-set" />,
}));
mock.module(new URL("./ListenBlock.tsx", import.meta.url).pathname, () => ({
  ListenBlock: () => <div data-testid="mock-listen" />,
}));
mock.module(new URL("../session/store.ts", import.meta.url).pathname, () => ({
  reportBlockDone: () => {},
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { WarmUp } = await import("./WarmUp.tsx");
const { itemKey } = await import("./warmup-model.ts");

function makeItem(over: Partial<WarmupItem>): WarmupItem {
  return {
    id: "2026-11-11:w:0",
    kind: "family-set",
    familyId: "fam.pit.compare" as FamilyId,
    members: [],
    cardIds: ["fam.pit.compare"],
    level: 1,
    trials: 6,
    estSec: 60,
    mic: false,
    rated: true,
    ...over,
  };
}

let box: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  marked.length = 0;
  mockQuiet = false;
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

describe("WarmUp skipped items do not mark due items done", () => {
  test("clicking 'Skip this one' does not call markItemDone, while completing a set does", () => {
    const first = makeItem({ id: "2026-11-11:w:0", familyId: "fam.pit.compare" as FamilyId });
    const second = makeItem({
      id: "2026-11-11:w:1",
      familyId: "fam.pit.match" as FamilyId,
      cardIds: ["fam.pit.match"],
      mic: true,
    });
    const batch: DueBatch = {
      label: "Warm-up",
      budgetSec: 300,
      plannedSec: 120,
      items: [first, second],
      moreAvailable: false,
    };

    act(() => {
      root.render(<WarmUp batch={batch} sessionId={null} />);
    });

    const skipBtn = Array.from(box.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
      b.textContent?.includes("Skip this one"),
    );
    expect(skipBtn).toBeDefined();
    act(() => skipBtn?.click());
    expect(marked).toEqual([]);

    const finishBtn = box.querySelector<HTMLButtonElement>('[data-testid="mock-finish-drill"]');
    expect(finishBtn).not.toBeNull();
    act(() => finishBtn?.click());
    expect(marked).toEqual([{ day: "2026-11-11", key: itemKey(second) }]);
  });

  test("Quiet-mode AutoSkip on a mic set does not call markItemDone", () => {
    mockQuiet = true;
    const micSet = makeItem({
      id: "2026-11-11:w:0",
      familyId: "fam.pit.match" as FamilyId,
      cardIds: ["fam.pit.match"],
      mic: true,
    });
    const batch: DueBatch = {
      label: "Warm-up",
      budgetSec: 300,
      plannedSec: 60,
      items: [micSet],
      moreAvailable: false,
    };

    act(() => {
      root.render(<WarmUp batch={batch} sessionId={null} />);
    });

    expect(marked).toEqual([]);
  });
});
