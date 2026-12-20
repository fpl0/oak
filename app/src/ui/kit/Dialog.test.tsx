import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { IS_MAC, KeymapProvider, keyScope, useHotkeys } from "../keys/KeymapProvider.tsx";
import { Dialog, Drawer } from "./Dialog.tsx";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let container: HTMLDivElement;

beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  // happy-dom <dialog> polyfill for showModal/close if missing
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute("open", "");
    };
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute("open");
    };
  }
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("Dialog Escape handling", () => {
  test("Escape closes an open dialog and stops propagation before window listeners", () => {
    let closed = 0;
    let windowEscaped = 0;
    const onWin = (e: KeyboardEvent) => {
      if (e.key === "Escape") windowEscaped++;
    };
    window.addEventListener("keydown", onWin);
    const root = createRoot(container);
    act(() =>
      root.render(
        <Dialog open onClose={() => closed++} title="Capture an idea">
          <button type="button">Action</button>
        </Dialog>,
      ),
    );
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      );
    });
    expect(closed).toBe(1);
    expect(windowEscaped).toBe(0);
    act(() => root.unmount());
    window.removeEventListener("keydown", onWin);
  });

  test("stacked dialogs close one layer at a time on Escape", () => {
    const events: string[] = [];
    function Stacked() {
      const [outer, setOuter] = useState(true);
      const [inner, setInner] = useState(true);
      return (
        <>
          <Dialog
            open={outer}
            onClose={() => {
              events.push("outer");
              setOuter(false);
            }}
            title="Outer"
          >
            <p>Outer</p>
          </Dialog>
          <Dialog
            open={inner}
            onClose={() => {
              events.push("inner");
              setInner(false);
            }}
            title="Inner"
          >
            <p>Inner</p>
          </Dialog>
        </>
      );
    }
    const root = createRoot(container);
    act(() => root.render(<Stacked />));
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      );
    });
    expect(events).toEqual(["inner"]);
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      );
    });
    expect(events).toEqual(["inner", "outer"]);
    act(() => root.unmount());
  });
});

describe("Drawer aria-describedby", () => {
  test("links description paragraph with aria-describedby when provided and omits when absent", () => {
    const root = createRoot(container);
    act(() =>
      root.render(
        <Drawer open onClose={() => {}} title="Tutor" description="General chat only.">
          <p>Body</p>
        </Drawer>,
      ),
    );
    const dlg = container.querySelector("dialog");
    const descId = dlg?.getAttribute("aria-describedby");
    expect(descId).toBeTruthy();
    const descEl = descId ? document.getElementById(descId) : null;
    expect(descEl?.tagName).toBe("P");
    expect(descEl?.textContent).toBe("General chat only.");

    act(() =>
      root.render(
        <Drawer open onClose={() => {}} title="Tutor">
          <p>Body</p>
        </Drawer>,
      ),
    );
    expect(container.querySelector("dialog")?.getAttribute("aria-describedby")).toBeNull();
    act(() => root.unmount());
  });
});

describe("KeymapProvider modal dialog isolation", () => {
  test("suppresses page and non-whitelisted global hotkeys behind an open dialog while keeping panic, close-mic, and dialog-scoped keys", () => {
    const fired: string[] = [];
    function Harness({ open }: { open: boolean }) {
      useHotkeys([
        { id: "go-today", keys: "G T", scope: "global", description: "Today", run: () => fired.push("G T") },
        { id: "shortcuts", keys: "?", scope: "global", description: "Help", run: () => fired.push("?") },
        { id: "hint", keys: "H", scope: "global", description: "Hint", run: () => fired.push("H") },
        {
          id: "step-next",
          keys: "Alt+ArrowRight",
          scope: "global",
          description: "Next",
          run: () => fired.push("Alt+ArrowRight"),
        },
        {
          id: "behind-page",
          keys: "R",
          scope: "lesson-prompt",
          description: "Behind",
          run: () => fired.push("behind-page"),
        },
        {
          id: "panic",
          keys: "Mod+.|Ctrl+.|Alt+.",
          scope: "global",
          allowInInput: true,
          allowInModal: true,
          description: "Panic",
          run: () => fired.push("panic"),
        },
        {
          id: "close-mic",
          keys: "Mod+Shift+M",
          scope: "global",
          allowInInput: true,
          allowInModal: true,
          description: "Close mic",
          run: () => fired.push("close-mic"),
        },
        {
          id: "inside-dialog",
          keys: "K",
          scope: "tutor-composer",
          description: "Inside",
          run: () => fired.push("inside-dialog"),
        },
      ]);
      return (
        <div {...keyScope("lesson-prompt")}>
          <Dialog open={open} onClose={() => {}} title="Modal">
            <div {...keyScope("tutor-composer")}>
              <button type="button" data-testid="modal-btn">
                Inside
              </button>
            </div>
          </Dialog>
        </div>
      );
    }

    const root = createRoot(container);
    act(() =>
      root.render(
        <KeymapProvider focusRoute={() => false}>
          <Harness open />
        </KeymapProvider>,
      ),
    );

    const btn = container.querySelector<HTMLButtonElement>('[data-testid="modal-btn"]') as HTMLButtonElement;
    btn.focus();

    for (const init of [
      { key: "g", code: "KeyG" },
      { key: "t", code: "KeyT" },
      { key: "?", code: "Slash", shiftKey: true },
      { key: "h", code: "KeyH" },
      { key: "ArrowRight", code: "ArrowRight", altKey: true },
      { key: "r", code: "KeyR" },
    ]) {
      act(() => {
        btn.dispatchEvent(new KeyboardEvent("keydown", { ...init, bubbles: true, cancelable: true }));
      });
    }
    expect(fired).toEqual([]);

    // Whitelisted panic, close-mic, and dialog-scoped bindings still work.
    act(() => {
      btn.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: ".",
          code: "Period",
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
      btn.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "M",
          code: "KeyM",
          metaKey: IS_MAC,
          ctrlKey: !IS_MAC,
          shiftKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
      btn.dispatchEvent(
        new KeyboardEvent("keydown", { key: "k", code: "KeyK", bubbles: true, cancelable: true }),
      );
    });
    expect(fired).toEqual(["panic", "close-mic", "inside-dialog"]);

    act(() => root.unmount());
  });
});
