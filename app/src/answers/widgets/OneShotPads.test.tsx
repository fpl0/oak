import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { ChordQuality } from "@oak/api";
import type { AnswerFeedback, AnswerSpecOf } from "../types.ts";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { AnswerEnvProvider } = await import("../env.tsx");
const { QualityPadAnswer } = await import("./Harmony.tsx");
const { SameDifferentAnswer } = await import("./Simple.tsx");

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

describe("QualityPadAnswer oneShot parity", () => {
  const spec: AnswerSpecOf<"quality-pad"> = {
    ui: "quality-pad",
    set: ["maj", "min", "dim", "aug"],
  };

  test("arrows browse without picking, buttons use data-enter='native', hints hide once answered, and reveal shows 'answer' badge", () => {
    const picked: ChordQuality[][] = [];
    const render = (opts: { value: ChordQuality[]; feedback: AnswerFeedback; disabled?: boolean }) =>
      act(() =>
        root.render(
          <AnswerEnvProvider value={{ autoSubmit: true }}>
            <QualityPadAnswer
              idBase="qp"
              label="Which quality?"
              spec={spec}
              value={opts.value}
              onChange={(next) => picked.push(next)}
              feedback={opts.feedback}
              disabled={opts.disabled}
              onSubmit={() => {}}
            />
          </AnswerEnvProvider>,
        ),
      );

    render({ value: [], feedback: { state: "idle" } });

    const buttons = [...container.querySelectorAll<HTMLButtonElement>("[data-quality]")];
    expect(buttons).toHaveLength(4);
    expect(buttons.every((b) => b.getAttribute("data-enter") === "native")).toBe(true);
    expect(container.textContent).toContain("1–4");
    expect(container.textContent).toContain("browse");
    expect(container.textContent).toContain("Enter");
    expect(container.textContent).toContain("Space");
    expect(container.textContent).not.toContain("check");

    // ArrowRight moves focus without calling onChange.
    act(() => {
      buttons[0]?.focus();
    });
    act(() => {
      buttons[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(document.activeElement).toBe(buttons[1]);
    expect(picked).toEqual([]);

    // Digit picks immediately.
    act(() => {
      buttons[1]?.dispatchEvent(new KeyboardEvent("keydown", { key: "3", code: "Digit3", bubbles: true }));
    });
    expect(picked).toEqual([["dim"]]);

    // Wrong answer revealed: hints hidden and "answer" pill shown on the correct quality.
    render({
      value: ["dim"],
      disabled: true,
      feedback: {
        state: "revealed",
        correct: ["min"],
        marks: [{ part: 0, ok: false }],
      },
    });
    expect(container.textContent).not.toContain("browse");
    const minBtn = container.querySelector<HTMLButtonElement>('[data-quality="min"]');
    expect(minBtn?.textContent).toContain("answer");
    const dimBtn = container.querySelector<HTMLButtonElement>('[data-quality="dim"]');
    expect(dimBtn?.getAttribute("aria-description")).toBe("Incorrect");

    // Correct answer: aria-description="Correct" and hints hidden.
    render({
      value: ["min"],
      disabled: true,
      feedback: { state: "correct" },
    });
    expect(
      container.querySelector<HTMLButtonElement>('[data-quality="min"]')?.getAttribute("aria-description"),
    ).toBe("Correct");
    expect(container.textContent).not.toContain("browse");
  });

  test("manual mode keeps arrow-pick and SubmitHint", () => {
    const picked: ChordQuality[][] = [];
    act(() =>
      root.render(
        <AnswerEnvProvider value={{}}>
          <QualityPadAnswer
            idBase="qp-manual"
            label="Which quality?"
            spec={spec}
            value={[]}
            onChange={(next) => picked.push(next)}
            feedback={{ state: "idle" }}
            onSubmit={() => {}}
          />
        </AnswerEnvProvider>,
      ),
    );
    const buttons = [...container.querySelectorAll<HTMLButtonElement>("[data-quality]")];
    expect(buttons.every((b) => b.getAttribute("data-enter") === null)).toBe(true);
    expect(container.textContent).toContain("pick");
    expect(container.textContent).toContain("check");

    act(() => {
      buttons[0]?.focus();
    });
    act(() => {
      buttons[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(document.activeElement).toBe(buttons[1]);
    expect(picked).toEqual([["min"]]);
  });
});

describe("SameDifferentAnswer oneShot parity", () => {
  const spec: AnswerSpecOf<"same-different"> = {
    ui: "same-different",
    a: 'n("0 2 4")',
    b: 'n("0 2 5")',
  };

  test("arrows browse without picking, buttons use data-enter='native', hints hide once answered, and reveal shows 'answer' badge", () => {
    const picked: string[][] = [];
    const render = (opts: { value: string[]; feedback: AnswerFeedback; disabled?: boolean }) =>
      act(() =>
        root.render(
          <AnswerEnvProvider value={{ autoSubmit: true }}>
            <SameDifferentAnswer
              idBase="sd"
              label="Same or different?"
              spec={spec}
              value={opts.value}
              onChange={(next) => picked.push(next)}
              feedback={opts.feedback}
              disabled={opts.disabled}
              onSubmit={() => {}}
            />
          </AnswerEnvProvider>,
        ),
      );

    render({ value: [], feedback: { state: "idle" } });

    const buttons = [...container.querySelectorAll<HTMLButtonElement>("[role=radio]")];
    expect(buttons).toHaveLength(2);
    expect(buttons.every((b) => b.getAttribute("data-enter") === "native")).toBe(true);
    expect(container.textContent).toContain("1–2");
    expect(container.textContent).toContain("browse");
    expect(container.textContent).toContain("Enter");
    expect(container.textContent).toContain("Space");
    expect(container.textContent).not.toContain("check");

    act(() => {
      buttons[0]?.focus();
    });
    act(() => {
      buttons[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(document.activeElement).toBe(buttons[1]);
    expect(picked).toEqual([]);

    // Revealed state hides hints and shows "answer" badge on the correct choice.
    render({
      value: ["same"],
      disabled: true,
      feedback: {
        state: "revealed",
        correct: ["different"],
        marks: [{ part: 0, ok: false }],
      },
    });
    expect(container.textContent).not.toContain("browse");
    expect(buttons[1]?.textContent).toContain("answer");
    expect(buttons[0]?.getAttribute("aria-description")).toBe("Incorrect");
  });

  test("manual mode keeps arrow-pick and SubmitHint", () => {
    const picked: string[][] = [];
    act(() =>
      root.render(
        <AnswerEnvProvider value={{}}>
          <SameDifferentAnswer
            idBase="sd-manual"
            label="Same or different?"
            spec={spec}
            value={[]}
            onChange={(next) => picked.push(next)}
            feedback={{ state: "idle" }}
            onSubmit={() => {}}
          />
        </AnswerEnvProvider>,
      ),
    );
    const buttons = [...container.querySelectorAll<HTMLButtonElement>("[role=radio]")];
    expect(buttons.every((b) => b.getAttribute("data-enter") === null)).toBe(true);
    expect(container.textContent).toContain("same / different");
    expect(container.textContent).toContain("check");

    act(() => {
      buttons[0]?.focus();
    });
    act(() => {
      buttons[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(document.activeElement).toBe(buttons[1]);
    expect(picked).toEqual([["different"]]);
  });
});
