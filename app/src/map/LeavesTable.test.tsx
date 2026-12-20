import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { ReactNode } from "react";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module("@tanstack/react-router", () => ({
  Link: ({ children, className }: { children?: ReactNode; className?: string }) => (
    <a href="/oak" className={className}>
      {children}
    </a>
  ),
}));

mock.module(new URL("./use-oak.ts", import.meta.url).pathname, () => ({
  useOak: () => ({
    content: { isError: false },
    map: { isPending: false, isError: false },
    model: {
      graph: {
        nodes: [
          {
            id: "R01",
            name: "Steady pulse",
            region: "rhythm",
            unit: "U01",
            order: 1,
          },
        ],
        regions: ["rhythm"],
        units: [{ id: "U01" }],
      },
      states: new Map([
        [
          "R01",
          {
            skillId: "R01",
            P: 0.82,
            R: 0.74,
            D: 0,
            M: 0,
            level: "practiced",
            debt: false,
            debtReason: null,
            provisional: false,
            paused: false,
            freshness: 0.45,
            drying: true,
            updatedAt: "2026-11-11T12:00:00.000Z",
          },
        ],
      ]),
    },
  }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { LeavesTable } = await import("./LeavesTable.tsx");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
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

test("LeavesTable hides secondary columns below md, tightens mobile cell padding, and stacks warm-up chip below sm", () => {
  act(() => {
    root.render(<LeavesTable />);
  });

  const outer = container.firstElementChild as HTMLElement | null;
  expect(outer?.className).toContain("min-w-0");

  const headers = [...container.querySelectorAll<HTMLTableCellElement>("thead th")];
  expect(headers).toHaveLength(7);
  const byLabel = new Map(headers.map((th) => [th.textContent?.trim(), th]));
  for (const primary of ["Skill", "Status", "Strength"]) {
    const th = byLabel.get(primary);
    expect(th?.className).toContain("px-2");
    expect(th?.className).toContain("sm:px-3");
    expect(th?.className).not.toContain("hidden");
  }
  for (const secondary of ["Strand", "Unit", "Recall", "Freshness"]) {
    const th = byLabel.get(secondary);
    expect(th?.className).toContain("hidden");
    expect(th?.className).toContain("md:table-cell");
  }

  const cells = [...container.querySelectorAll<HTMLTableCellElement>('tbody tr[data-leaf-row="R01"] td')];
  expect(cells).toHaveLength(7);
  // Secondary columns (Strand=1, Unit=2, Recall=5, Freshness=6) are hidden below md.
  for (const idx of [1, 2, 5, 6]) {
    expect(cells[idx]?.className).toContain("hidden");
    expect(cells[idx]?.className).toContain("md:table-cell");
  }
  // Primary columns (Skill=0, Status=3, Strength=4) stay visible with tight narrow padding.
  for (const idx of [0, 3, 4]) {
    expect(cells[idx]?.className).toContain("px-2");
    expect(cells[idx]?.className).toContain("sm:px-3");
    expect(cells[idx]?.className).not.toContain("hidden");
  }

  // Status cell stacks the "in today's warm-up" chip on a sub-line below sm and inline from sm up.
  const statusWrap = cells[3]?.firstElementChild as HTMLElement | null;
  expect(statusWrap?.className).toContain("flex-col");
  expect(statusWrap?.className).toContain("sm:flex-row");
  expect(statusWrap?.textContent).toContain("in today's warm-up");
});
