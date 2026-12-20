import { afterAll, afterEach, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { StepHost } from "./frame.tsx";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { AnswerFrame } = await import("../answers/ui.tsx");
const { StepHostContext, StepLayout } = await import("./frame.tsx");

const element = document.createElement("div");
document.body.append(element);
const root = createRoot(element);
afterEach(async () => {
  await act(() => root.render(null));
});
afterAll(async () => {
  await act(() => root.unmount());
  element.remove();
  await GlobalRegistrator.unregister();
});

async function show(
  onDigit: (key: string) => void,
  options: { disabled?: boolean; another?: boolean; checking?: boolean; locked?: boolean } = {},
) {
  const host = {
    mode: "lesson",
    step: { id: "S3", kind: "predict", title: "Predict" },
    index: 2,
    total: 5,
    env: { meter: "4/4" },
    checking: options.checking,
    locked: options.locked,
    renderFooter: () => null,
  } as StepHost;
  const frame = {
    label: "Answer",
    feedback: { state: "idle" } as const,
    onSubmit: () => {},
  };
  await act(() =>
    root.render(
      <StepHostContext value={host}>
        <StepLayout
          answer={
            <>
              <AnswerFrame
                {...frame}
                kind="slot-choice"
                idBase="first"
                disabled={options.disabled}
                onKey={(e) => {
                  onDigit(e.key);
                  return true;
                }}
              >
                <button type="button">Pick</button>
              </AnswerFrame>
              {options.another && (
                <AnswerFrame {...frame} kind="text" idBase="second">
                  <input aria-label="Second answer" />
                </AnswerFrame>
              )}
            </>
          }
        />
      </StepHostContext>,
    ),
  );
  const title = element.querySelector<HTMLElement>("h2");
  if (!title) throw new Error("Missing step title");
  return title;
}

function press(title: HTMLElement, options: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    key: "2",
    code: "Digit2",
    ...options,
  });
  title.dispatchEvent(event);
  return event.defaultPrevented;
}

test("the title accepts one ordinary digit, leaving composition, navigation and held keys alone", async () => {
  const received: string[] = [];
  const title = await show((key) => received.push(key));
  expect(document.activeElement).toBe(title);
  for (const options of [
    { isComposing: true },
    { repeat: true },
    { ctrlKey: true },
    { metaKey: true },
    { altKey: true },
    { code: "Enter", key: "Enter" },
    { code: "Space", key: " " },
  ])
    expect(press(title, options)).toBe(false);
  expect(received).toEqual([]);
  expect(press(title)).toBe(true);
  expect(received).toEqual(["2"]);
  expect(document.activeElement?.getAttribute("data-answer")).toBe("slot-choice");
  expect(press(title)).toBe(false);
});

test("an extra text frame prevents routing and unmounting it restores the current handler", async () => {
  const received: string[] = [];
  for (const options of [{ another: true }, { disabled: true }, { locked: true }, { checking: true }]) {
    const title = await show(() => received.push("stale"), options);
    expect(press(title)).toBe(false);
  }
  const title = await show((key) => received.push(key));
  expect(press(title)).toBe(true);
  expect(received).toEqual(["2"]);
});
