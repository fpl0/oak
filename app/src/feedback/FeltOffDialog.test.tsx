import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { FeltNoteCreate } from "@oak/api";

GlobalRegistrator.register({ url: "http://localhost/learn/U01.L02?step=S3" });
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
};
const saved: FeltNoteCreate[] = [];
const notices: string[][] = [];
let fail = false;
const editors = new Map();
mock.module(new URL("../lib/oak.ts", import.meta.url).pathname, () => ({ peekOak: () => ({ editors }) }));
mock.module(new URL("../lib/queries.ts", import.meta.url).pathname, () => ({
  useFeltNote: () => ({
    mutateAsync: async ({ body }: { body: FeltNoteCreate }) => {
      saved.push(body);
      if (fail) throw new Error("Disk unavailable");
      return {};
    },
  }),
}));
mock.module(new URL("../ui/kit/Toast.tsx", import.meta.url).pathname, () => ({
  toast: {
    success: (title: string) => notices.push([title]),
    error: (title: string, body: string) => notices.push([title, body]),
  },
}));
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { FeltOffDialog } = await import("./FeltOffDialog.tsx");
const { useFeltOff } = await import("./store.ts");
const { useTutorContext } = await import("../tutor/context.ts");
const { IS_MAC, KeymapProvider } = await import("../ui/keys/KeymapProvider.tsx");
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  fail = false;
  saved.length = 0;
  notices.length = 0;
  editors.clear();
  useFeltOff.getState().setOpen(false);
  useTutorContext.setState({ subject: null });
  document.title = "Count to four — Oak";
  window.history.replaceState(null, "", "/learn/U01.L02?step=S3");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root.render(
      <KeymapProvider focusRoute={() => false}>
        <FeltOffDialog />
      </KeymapProvider>,
    ),
  );
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  useFeltOff.getState().setOpen(false);
});
afterAll(async () => GlobalRegistrator.unregister());
const field = () => container.querySelector("textarea") as HTMLTextAreaElement;
const saveButton = () =>
  Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "Save") as HTMLButtonElement;
const type = (value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(field(), value);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
const open = () => act(() => useFeltOff.getState().setOpen(true));

test("opening captures once; Mod+Enter saves that moment, closes and clears", async () => {
  useTutorContext.setState({
    subject: {
      thread: { subjectKind: "lesson", subjectId: "U01.L02" },
      title: "Count to four",
      tutorOpen: true,
      lessonId: "U01.L02",
      stepId: "S3",
      code: 's("bd")',
      passed: false,
      graded: true,
    },
  });
  open();
  expect(document.activeElement).toBe(field());
  act(() =>
    useTutorContext.setState({
      subject: {
        thread: { subjectKind: "sketch", subjectId: "next" },
        title: "Next sketch",
        tutorOpen: true,
        code: "changed",
      },
    }),
  );
  window.history.replaceState(null, "", "/studio/next");
  document.title = "Next sketch";
  type("  The count felt wrong.  ");
  expect(container.textContent).toContain("Attached: Count to four, step S3, your code");
  await act(async () =>
    field().dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        metaKey: IS_MAC,
        ctrlKey: !IS_MAC,
        bubbles: true,
        cancelable: true,
      }),
    ),
  );
  expect(saved).toHaveLength(1);
  expect(saved[0]).toEqual({
    note: "The count felt wrong.",
    route: "/learn/U01.L02?step=S3",
    pageTitle: "Count to four — Oak",
    subjectTitle: "Count to four",
    lessonId: "U01.L02",
    stepId: "S3",
    code: 's("bd")',
    lastResult: null,
    context: {
      passed: false,
      graded: true,
      tutorOpen: true,
      theme: "system",
      viewport: `${window.innerWidth}x${window.innerHeight}`,
    },
    errors: [],
  });
  expect(useFeltOff.getState().open).toBe(false);
  expect(notices).toEqual([["Saved on this device. Find it in Settings → Notes and reports."]]);
  open();
  expect(field().value).toBe("");
  expect(container.textContent).toContain("Next sketch");
});
test("Save is disabled for blank text; Enter is left alone; cancel discards", () => {
  open();
  expect(saveButton().disabled).toBe(true);
  type("   ");
  expect(saveButton().disabled).toBe(true);
  type("A line");
  expect(saveButton().disabled).toBe(false);
  const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
  act(() => field().dispatchEvent(enter));
  expect(enter.defaultPrevented).toBe(false);
  expect(saved).toHaveLength(0);
  act(() => container.querySelector("dialog")?.dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(useFeltOff.getState().open).toBe(false);
  open();
  expect(field().value).toBe("");
});
test("Save failure preserves text and reports the error", async () => {
  fail = true;
  open();
  type("Keep this note");
  await act(async () => saveButton().click());
  expect(useFeltOff.getState().open).toBe(true);
  expect(field().value).toBe("Keep this note");
  expect(notices).toEqual([["Not saved", "Disk unavailable"]]);
  fail = false;
  await act(async () => saveButton().click());
  expect(useFeltOff.getState().open).toBe(false);
});
test("fallback chooses the focused editor before the last registered editor", async () => {
  for (const [id, focused] of [
    ["oak_first_", true],
    ["oak_last_", false],
  ] as const)
    editors.set(id, {
      id,
      disposed: false,
      view: { dom: container, state: { readOnly: false }, hasFocus: focused },
      getCode: () => id,
    });
  open();
  type("Editor note");
  await act(async () => saveButton().click());
  expect(saved[0]?.code).toBe("oak_first_");
  editors.get("oak_first_").view.hasFocus = false;
  open();
  type("Next note");
  await act(async () => saveButton().click());
  expect(saved[1]?.code).toBe("oak_last_");
});
