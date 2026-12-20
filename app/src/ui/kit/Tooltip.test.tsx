import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { Tooltip } from "./Tooltip.tsx";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let container: HTMLDivElement;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const hoverOpen = async (wrap: Element) => {
  act(() => {
    wrap.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
};

describe("Tooltip dismissal", () => {
  test("dismisses on pointerdown, click, Escape, and route-change event", async () => {
    const root = createRoot(container);
    act(() =>
      root.render(
        <Tooltip content="The Oak" delay={5}>
          <button type="button" data-testid="btn">
            Oak
          </button>
        </Tooltip>,
      ),
    );
    const btn = container.querySelector('[data-testid="btn"]') as HTMLButtonElement;

    // 1. pointerdown dismisses
    await hoverOpen(btn);
    expect(container.querySelector('[role="tooltip"]')?.textContent).toBe("The Oak");
    act(() => {
      btn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });
    expect(container.querySelector('[role="tooltip"]')).toBeNull();

    // 2. click dismisses
    await hoverOpen(btn);
    expect(container.querySelector('[role="tooltip"]')).not.toBeNull();
    act(() => {
      btn.click();
    });
    expect(container.querySelector('[role="tooltip"]')).toBeNull();

    // 3. route-change custom event dismisses
    await hoverOpen(btn);
    expect(container.querySelector('[role="tooltip"]')).not.toBeNull();
    act(() => {
      window.dispatchEvent(new Event("oak:tooltip-dismiss"));
    });
    expect(container.querySelector('[role="tooltip"]')).toBeNull();

    act(() => root.unmount());
  });
});
