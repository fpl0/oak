import { afterAll, afterEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { WalkthroughStatus } from "@oak/api";
import { isDescriptive } from "@oak/content-kit";
import type { ReactNode } from "react";
import { syllabus } from "../../../content/syllabus.ts";
import { SAMPLE_WALKTHROUGH } from "../../../content/walkthroughs/_sample/def.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const events: string[] = [];
let rejectStart = false;
mock.module("@tanstack/react-router", () => ({
  Link: ({ to, params, children }: { to: string; params: { lessonId: string }; children: ReactNode }) => (
    <a href={to.replace("$lessonId", params.lessonId)}>{children}</a>
  ),
  useNavigate:
    () =>
    async ({ to }: { to: string }) => {
      events.push(to);
    },
}));
mock.module(new URL("../lib/api.ts", import.meta.url).pathname, () => ({
  apiUrl: () => "",
  callDestructive: async () => null,
  callApi: async (name: string, input: { params: { id: string } }) => {
    events.push(`${name}:${input.params.id}`);
    if (rejectStart) throw new Error("Offline");
    return { sketchId: "sk.test" };
  },
}));
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { WalkthroughPanel } = await import("./WalkthroughPanel.tsx");
const { hasWalkthroughFiles } = await import("./queries.ts");
const def = {
  ...SAMPLE_WALKTHROUGH,
  steps: SAMPLE_WALKTHROUGH.steps.map((s) => ({ ...s, toolsUsed: ["tb.s", "tb.note"] })),
};
const ready: WalkthroughStatus = {
  id: def.id,
  fetched: true,
  missing: [],
  corrupt: [],
  progress: null,
  trackId: null,
};
let root: ReturnType<typeof createRoot> | undefined;
let container: HTMLDivElement;
let client: InstanceType<typeof QueryClient>;
afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  client?.clear();
  events.length = 0;
  rejectStart = false;
});
afterAll(() => GlobalRegistrator.unregister());
async function mount(status = ready, unlocked = new Set(["tb.s", "tb.note"]), completed = new Set<string>()) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  await act(async () =>
    root?.render(
      <QueryClientProvider client={client}>
        <WalkthroughPanel
          def={def}
          status={status}
          unlocked={unlocked}
          completedLessons={completed}
          onClose={() => {}}
        />
      </QueryClientProvider>,
    ),
  );
}
function action() {
  const button = container.querySelector<HTMLButtonElement>('[data-testid="walkthrough-action"]');
  if (!button) throw new Error("Expected walkthrough action");
  return button;
}
function descriptive() {
  for (const el of container.querySelectorAll("h2, p, a, button"))
    expect(isDescriptive(el.textContent ?? ""), el.textContent ?? "").toBe(true);
  for (const el of container.querySelectorAll("[aria-label]"))
    expect(isDescriptive(el.getAttribute("aria-label") ?? "")).toBe(true);
}
async function click() {
  await act(async () => {
    action().click();
    await new Promise((r) => setTimeout(r, 20));
  });
}

test("open: title, creator, source, ready files; Start creates then navigates", async () => {
  await mount();
  expect(container.textContent).toContain(def.title);
  expect(container.textContent).toContain(`by ${def.creator}`);
  expect(container.querySelector(`a[href="${def.url}"]`)).not.toBeNull();
  expect(container.textContent).toContain("Files: ready");
  expect(container.textContent).not.toContain("Know first:");
  expect(action().disabled).toBe(false);
  expect(action().textContent).toBe("Start");
  descriptive();
  await click();
  expect(events).toEqual([`walkthroughs.start:${def.id}`, `/walkthrough/${def.id}`]);
});
test("locked: two titled lesson links, disabled action and a reason", async () => {
  await mount(ready, new Set());
  expect(container.textContent).toContain("Know first:");
  for (const id of ["U01.L01", "U02.L01"]) {
    const title = syllabus.units.flatMap((u) => u.lessons).find((l) => l.id === id)?.title;
    expect(container.querySelector(`a[href="/learn/${id}"]`)?.textContent).toBe(title);
    expect(container.textContent).not.toContain(id);
  }
  expect(action().disabled).toBe(true);
  expect(action().getAttribute("aria-describedby")).toBeTruthy();
  descriptive();
  await click();
  expect(events).toEqual([]);
});
test("completed prerequisites disappear without unlocking the walkthrough", async () => {
  await mount(ready, new Set(), new Set(["U01.L01"]));
  expect(container.querySelector('a[href="/learn/U01.L01"]')).toBeNull();
  expect(container.querySelector('a[href="/learn/U02.L01"]')).not.toBeNull();
  expect(action().disabled).toBe(true);
  descriptive();
});
test("corrupt files name the path and fetch command and disable Start", async () => {
  await mount({ ...ready, fetched: false, corrupt: ["steps/02.strudel"] });
  expect(container.textContent).toContain("Changed since it was downloaded: steps/02.strudel");
  expect(container.textContent).toContain(`Run bun run walkthrough:fetch ${def.id} to get them again.`);
  expect(action().disabled).toBe(true);
  descriptive();
});
test("Continue navigates directly", async () => {
  await mount({ ...ready, progress: { sketchId: "sk.test", step: 2, finishedAt: null } });
  expect(action().textContent).toBe("Continue");
  await click();
  expect(events).toEqual([`/walkthrough/${def.id}`]);
  descriptive();
});
test("a rejected start does not navigate and explains that it did not start", async () => {
  rejectStart = true;
  await mount();
  await click();
  expect(events).toEqual([`walkthroughs.start:${def.id}`]);
  expect(container.querySelector('[role="alert"]')).not.toBeNull();
  descriptive();
});
test("walkthroughs are visible only while local files remain", () => {
  expect(hasWalkthroughFiles({ ...ready, fetched: false }, def)).toBe(false);
  expect(hasWalkthroughFiles({ ...ready, fetched: false, missing: def.files.map((f) => f.path) }, def)).toBe(
    false,
  );
  expect(hasWalkthroughFiles(ready, def)).toBe(true);
  expect(hasWalkthroughFiles({ ...ready, fetched: false, missing: ["video.mp4"] }, def)).toBe(true);
  expect(hasWalkthroughFiles({ ...ready, fetched: false, corrupt: ["video.mp4"] }, def)).toBe(true);
});

test("missing files name the path, explain recovery and use descriptive copy", async () => {
  await mount({ ...ready, fetched: false, missing: ["steps/02.strudel"] });
  expect(container.textContent).toContain("Not on this computer yet: steps/02.strudel");
  expect(container.textContent).toContain(`Run bun run walkthrough:fetch ${def.id} to get them again.`);
  expect(action().disabled).toBe(true);
  descriptive();
});

test("Continue is disabled when the local files have changed", async () => {
  await mount({
    ...ready,
    fetched: false,
    corrupt: ["steps/02.strudel"],
    progress: { sketchId: "sk.test", step: 2, finishedAt: null },
  });
  expect(action().textContent).toBe("Continue");
  expect(action().disabled).toBe(true);
  await click();
  expect(events).toEqual([]);
  descriptive();
});

test("a fully deleted walkthrough stays hidden even with saved progress", () => {
  expect(
    hasWalkthroughFiles(
      {
        ...ready,
        fetched: false,
        missing: def.files.map((f) => f.path),
        progress: { sketchId: "sk.test", step: 2, finishedAt: null },
      },
      def,
    ),
  ).toBe(false);
});
