import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { AnswerSpecOf } from "../types.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { AnswerEnvProvider } = await import("../env.tsx");
const { ChoiceAnswer } = await import("./Choice.tsx");

let container: HTMLDivElement;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const EIGHT_BARS = Array.from({ length: 8 }, (_, i) => ({ id: String(i + 1), label: `Bar ${i + 1}` }));

describe("ChoiceAnswer bar timeline", () => {
  test("multi-select bar choices render inside BarStrip with checkbox semantics and keyboard toggling", () => {
    const spec: AnswerSpecOf<"choice"> = {
      ui: "choice",
      multi: true,
      layout: "buttons",
      options: EIGHT_BARS,
    };
    let value: string[] = [];
    const root = createRoot(container);
    const render = (v: string[]) =>
      act(() =>
        root.render(
          <AnswerEnvProvider value={{}}>
            <ChoiceAnswer
              idBase="jzz-iiv"
              label="Which bars carry the ii-V?"
              spec={spec}
              value={v}
              onChange={(next) => {
                value = next;
                render(next);
              }}
              feedback={{ state: "idle" }}
              onSubmit={() => {}}
            />
          </AnswerEnvProvider>,
        ),
      );
    render(value);

    const group = container.querySelector<HTMLElement>('[data-choice-layout="bars"]');
    expect(group?.getAttribute("role")).toBe("group");
    expect(container.querySelector("[data-bar-strip]")).not.toBeNull();
    expect(container.textContent).toContain("toggle bar");

    const cells = [...container.querySelectorAll<HTMLButtonElement>("[data-option]")];
    expect(cells).toHaveLength(8);
    expect(cells.every((c) => c.getAttribute("role") === "checkbox")).toBe(true);
    expect(cells.every((c) => c.getAttribute("aria-checked") === "false")).toBe(true);
    expect(cells.every((c) => c.tabIndex === 0)).toBe(true);
    // Multi-select bar choices do not tint bars as a single key-change boundary.
    expect(container.querySelectorAll("[data-new-key]")).toHaveLength(0);

    // Click toggles bar 3 on, digit key toggles bar 7 on, digit 3 toggles bar 3 off.
    act(() => cells[2]?.click());
    expect(value).toEqual(["3"]);
    expect(container.querySelector('[data-option="3"]')?.getAttribute("aria-checked")).toBe("true");

    act(() => {
      cells[2]?.dispatchEvent(new KeyboardEvent("keydown", { key: "7", code: "Digit7", bubbles: true }));
    });
    expect(value).toEqual(["3", "7"]);
    expect(container.querySelector('[data-option="7"]')?.getAttribute("aria-checked")).toBe("true");

    act(() => {
      cells[6]?.dispatchEvent(new KeyboardEvent("keydown", { key: "3", code: "Digit3", bubbles: true }));
    });
    expect(value).toEqual(["7"]);
    expect(container.querySelector('[data-option="3"]')?.getAttribute("aria-checked")).toBe("false");

    // Arrow keys move focus without toggling selection in multi-select mode.
    const bar7 = container.querySelector<HTMLButtonElement>('[data-option="7"]');
    bar7?.focus();
    act(() => {
      bar7?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(document.activeElement).toBe(container.querySelector('[data-option="8"]'));
    expect(value).toEqual(["7"]);

    act(() => root.unmount());
  });

  test("single-select bar choice keeps radio semantics, roving tabIndex, and key-change tint", () => {
    const spec: AnswerSpecOf<"choice"> = {
      ui: "choice",
      multi: false,
      layout: "buttons",
      options: [...EIGHT_BARS.slice(1), { id: "none", label: "No key change" }],
    };
    const root = createRoot(container);
    act(() =>
      root.render(
        <AnswerEnvProvider
          value={{
            keyChange: { from: { tonic: "C", mode: "major" }, to: { tonic: "D", mode: "major" } },
          }}
        >
          <ChoiceAnswer
            idBase="har-mod"
            label="Where does the key change?"
            spec={spec}
            value={["5"]}
            onChange={() => {}}
            feedback={{ state: "idle" }}
            onSubmit={() => {}}
          />
        </AnswerEnvProvider>,
      ),
    );

    const group = container.querySelector<HTMLElement>('[data-choice-layout="bars"]');
    expect(group?.getAttribute("role")).toBe("radiogroup");
    const bar5 = container.querySelector<HTMLButtonElement>('[data-option="5"]');
    const bar6 = container.querySelector<HTMLButtonElement>('[data-option="6"]');
    expect(bar5?.getAttribute("role")).toBe("radio");
    expect(bar5?.getAttribute("aria-checked")).toBe("true");
    expect(bar5?.tabIndex).toBe(0);
    expect(bar6?.tabIndex).toBe(-1);
    expect(container.querySelectorAll("[data-new-key]")).toHaveLength(4);
    expect(container.textContent).not.toContain("toggle bar");

    act(() => root.unmount());
  });
});
