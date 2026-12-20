// Verifies MyTemplates surfaces fetch errors with a Retry button instead of masking them as empty.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let mockState: {
  data?: { items: unknown[] };
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: () => Promise<unknown>;
} = {
  isPending: false,
  isError: false,
  isFetching: false,
  error: null,
  refetch: async () => {},
};

mock.module(new URL("./templates-queries.ts", import.meta.url).pathname, () => ({
  useTemplates: () => mockState,
  useTemplatePatch: () => ({ isPending: false, mutateAsync: async () => ({}) }),
  useTemplateDelete: () => ({ isPending: false, mutateAsync: async () => ({}) }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { MyTemplates } = await import("./MyTemplates.tsx");
const { TEMPLATE_COPY } = await import("./starts.ts");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
beforeEach(() => {
  mockState = {
    isPending: false,
    isError: false,
    isFetching: false,
    error: null,
    refetch: async () => {},
  };
});
afterEach(() => {
  act(() => root?.unmount());
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("MyTemplates", () => {
  test("renders an error alert with Retry when fetching templates fails instead of empty copy", () => {
    let refetched = 0;
    mockState = {
      isPending: false,
      isError: true,
      isFetching: false,
      error: new TypeError("Failed to fetch"),
      refetch: async () => {
        refetched++;
      },
    };
    root = createRoot(container);
    act(() => {
      root.render(<MyTemplates onBack={() => {}} />);
    });

    const alert = container.querySelector('[data-testid="my-templates-error"]');
    expect(alert).not.toBeNull();
    expect(alert?.textContent).toContain("Couldn't load your templates.");
    expect(container.textContent).not.toContain(TEMPLATE_COPY.none);

    const retry = Array.from(alert?.querySelectorAll("button") ?? []).find((b) =>
      b.textContent?.includes("Retry"),
    );
    expect(retry).toBeDefined();
    act(() => {
      retry?.click();
    });
    expect(refetched).toBe(1);
  });
});
