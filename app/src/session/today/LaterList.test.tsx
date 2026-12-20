import { afterAll, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { LaterItem } from "@oak/api";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let openItems: LaterItem[] = [];
let createErr: unknown = null;
let patchErr: unknown = null;

mock.module(new URL("./later-queries.ts", import.meta.url).pathname, () => ({
  useLaterOpen: () => ({ data: { items: openItems } }),
  useLaterDone: () => ({ data: { items: [] } }),
  useLaterCreate: () => ({
    isPending: false,
    mutate: (_input: unknown, opts?: { onSuccess?: () => void; onError?: (e: unknown) => void }) => {
      if (createErr) opts?.onError?.(createErr);
      else opts?.onSuccess?.();
    },
  }),
  useLaterPatch: () => ({
    isPending: false,
    mutate: (_input: unknown, opts?: { onError?: (e: unknown) => void }) => {
      if (patchErr) opts?.onError?.(patchErr);
    },
  }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { errorWords } = await import("../../lib/error-words.ts");
const { useToasts } = await import("../../ui/kit/Toast.tsx");
const { LaterList } = await import("./LaterList.tsx");

let container: HTMLDivElement;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
beforeEach(() => {
  openItems = [];
  createErr = null;
  patchErr = null;
  useToasts.setState({ items: [] });
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("LaterList error handling", () => {
  test("surfaces API errors via toast on create and patch", () => {
    openItems = [
      {
        id: "lat_1",
        text: "Try Lydian voicings",
        source: "learner",
        createdAt: "2026-11-11T10:00:00Z",
        doneAt: null,
      },
    ];
    createErr = new TypeError("Failed to fetch");
    patchErr = new TypeError("Failed to fetch");

    const root = createRoot(container);
    act(() => root.render(<LaterList />));

    const input = container.querySelector<HTMLInputElement>('[data-testid="later-field"]');
    const form = container.querySelector("form");
    expect(input).not.toBeNull();
    expect(form).not.toBeNull();

    act(() => {
      if (!input) return;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(input, "Explore polyrhythms");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => {
      form?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    const afterCreate = useToasts.getState().items;
    expect(afterCreate).toHaveLength(1);
    expect(afterCreate[0]?.tone).toBe("error");
    expect(afterCreate[0]?.title).toBe(errorWords(createErr));

    const doneBtn = container.querySelector<HTMLButtonElement>('[data-testid="later-item"] button');
    expect(doneBtn).not.toBeNull();
    act(() => doneBtn?.click());

    const afterPatch = useToasts.getState().items;
    expect(afterPatch).toHaveLength(2);
    expect(afterPatch[1]?.tone).toBe("error");
    expect(afterPatch[1]?.title).toBe(errorWords(patchErr));

    act(() => root.unmount());
  });
});
