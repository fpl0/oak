import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { toolbox } from "../../../content/toolbox.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module("@tanstack/react-router", () => ({ Link: () => null }));
mock.module(new URL("./Glimpse.tsx", import.meta.url).pathname, () => ({
  FeatureGlimpse: () => null,
}));
mock.module(new URL("./VoicingCompare.tsx", import.meta.url).pathname, () => ({
  VoicingCompare: () => null,
}));
mock.module(new URL("../lib/api.ts", import.meta.url).pathname, () => ({
  callApi: async () => ({ items: [] }),
  callDestructive: async () => null,
  apiUrl: () => "",
}));
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  graderHost: async () => ({}),
  analyzeCode: async () => ({}),
  gradeInBrowser: async () => ({}),
  lintInBrowser: async () => ({ ok: true, locked: [], diagnostics: [] }),
  disposeGraderHost: async () => {},
}));
mock.module(new URL("../lib/oak.ts", import.meta.url).pathname, () => ({
  peekOak: () => null,
  getOak: async () => null,
}));
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({ toolbox, syllabus: null }),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({ toolbox, syllabus: null }) },
  useContent: () => ({ data: { toolbox, syllabus: null } }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { UnlockMoment } = await import("./UnlockMoment.tsx");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let qc: QueryClient;

beforeEach(() => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  for (const d of document.querySelectorAll("dialog")) d.remove();
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

test("Escape skips UnlockMoment when no modal dialog is open", () => {
  let done = 0;
  act(() =>
    root.render(
      <QueryClientProvider client={qc}>
        <UnlockMoment toolIds={["tb.setcpm"]} autoPlay={false} onDone={() => done++} />
      </QueryClientProvider>,
    ),
  );
  const ev = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
  act(() => {
    window.dispatchEvent(ev);
  });
  expect(done).toBe(1);
  expect(ev.defaultPrevented).toBe(true);
});

test("Escape does not steal Escape from an open modal dialog above UnlockMoment", () => {
  let done = 0;
  act(() =>
    root.render(
      <QueryClientProvider client={qc}>
        <UnlockMoment toolIds={["tb.setcpm"]} autoPlay={false} onDone={() => done++} />
      </QueryClientProvider>,
    ),
  );
  const dlg = document.createElement("dialog");
  dlg.setAttribute("open", "");
  document.body.appendChild(dlg);

  const ev = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
  act(() => {
    window.dispatchEvent(ev);
  });
  expect(done).toBe(0);
  expect(ev.defaultPrevented).toBe(false);
});
