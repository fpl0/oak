// The checkpoint's Enter hint names what Enter does on the focused control, and follows that control's label while
// it keeps the focus (UX review P3: "Enter stop" stayed up after a replay ended on "Play again"). A DOM simulator
// (happy-dom) renders the hook with React: it checks what the hint says, never layout.
import { afterAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { AnswerEnv } from "./env.tsx";
import type { AnswerFeedback } from "./types.ts";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { act, createElement: h, useState } = await import("react");
const { createRoot } = await import("react-dom/client");
const { AnswerEnvProvider } = await import("./env.tsx");
const { AnswerFrame, SubmitHint, useEnterHint } = await import("./ui.tsx");

afterAll(() => GlobalRegistrator.unregister());

let setLabel: (s: string) => void = () => {};
function Probe() {
  const [label, set] = useState("Play again");
  setLabel = set;
  return h(
    "div",
    null,
    h("button", { type: "button", "data-testid": "play" }, label),
    h("button", { type: "button", "data-testid": "next" }, "Next item"),
    h("output", { "data-testid": "hint" }, useEnterHint()),
  );
}

const tick = () => act(async () => await new Promise((r) => setTimeout(r, 5)));

test("the frame links a host verdict while keeping standalone, pending and lesson feedback", async () => {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  async function render(value: AnswerEnv, feedback: AnswerFeedback) {
    const children = h(AnswerFrame, {
      kind: "choice",
      idBase: "qa",
      label: "Pick",
      feedback,
      onSubmit: () => {},
      keys: "Press a digit",
      children: "Options",
    });
    await act(async () => root.render(h(AnswerEnvProvider, { value, children })));
    return el.querySelector("[data-testid=answer-status]")?.textContent;
  }
  const describedBy = () => el.querySelector("[data-answer]")?.getAttribute("aria-describedby");
  expect(await render({}, { state: "correct" })).toBe("That's it.");
  expect(describedBy()).toBe("qa-status");
  expect(await render({ hostAnnouncesPass: true }, { state: "correct" })).toBeUndefined();
  expect(describedBy()).toBeNull();
  expect(await render({ hostAnnouncesPass: true }, { state: "wrong", message: "Try a shorter note." })).toBe(
    "Try a shorter note.",
  );
  const host = { hostVerdictId: "trial-status" };
  for (const feedback of [
    { state: "idle" },
    { state: "wrong" },
    { state: "correct" },
    { state: "revealed", correct: ["b"] },
  ] as AnswerFeedback[]) {
    expect(await render(host, feedback)).toBeUndefined();
    expect(describedBy()).toBe("trial-status");
    expect(el.textContent).toContain("Press a digit");
  }
  expect(await render({ ...host, submitVerb: "save" }, { state: "pending" })).toBe("Saving…");
  expect(describedBy()).toBe("qa-status");
  await act(async () => root.unmount());
  el.remove();
});

test("the hint follows the focused control's label as it changes, and the focus as it moves", async () => {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  await act(async () =>
    root.render(h(AnswerEnvProvider, { value: { submitVerb: "save" }, children: h(Probe) })),
  );
  const hint = () => container.querySelector('[data-testid="hint"]')?.textContent;
  expect(hint()).toBe("save");
  const play = container.querySelector<HTMLElement>('[data-testid="play"]');
  await act(async () => play?.focus());
  await tick();
  expect(hint()).toBe("play again");
  // The label changes while Play keeps the focus (a play starts, then ends).
  await act(async () => setLabel("Stop"));
  await tick();
  expect(hint()).toBe("stop");
  await act(async () => setLabel("Play again"));
  await tick();
  expect(hint()).toBe("play again");
  // Another control: the hint names it, and Play's later changes no longer reach the hint.
  await act(async () => container.querySelector<HTMLElement>('[data-testid="next"]')?.focus());
  await tick();
  expect(hint()).toBe("next item");
  await act(async () => setLabel("Stop"));
  await tick();
  expect(hint()).toBe("next item");
  await act(async () => root.unmount());
  container.remove();
});

test("SubmitHint aligns with checkpoint save shortcut (Mod+Shift+Enter / Enter) while keeping plain Enter for other focused controls", async () => {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  function CheckpointProbe() {
    return h(
      "div",
      null,
      h("button", { type: "button", "data-testid": "play" }, "Play again"),
      h("button", { type: "button", "data-testid": "next" }, "Next item"),
      h("div", { "data-testid": "submit-hint" }, h(SubmitHint)),
    );
  }
  await act(async () =>
    root.render(h(AnswerEnvProvider, { value: { submitVerb: "save" }, children: h(CheckpointProbe) })),
  );
  const kbds = () =>
    [...container.querySelectorAll('[data-testid="submit-hint"] kbd')].map((k) => k.textContent);
  const text = () => container.querySelector('[data-testid="submit-hint"]')?.textContent ?? "";

  // When saving in checkpoint mode, both the global checkpoint chord and Enter are shown.
  expect(kbds()).toHaveLength(2);
  expect(kbds()[1]).toBe("Enter");
  expect(kbds()[0]).toMatch(/^(⌘⇧↵|Ctrl\+Shift\+Enter)$/);
  expect(text()).toMatch(/Enter\s*save/);

  // Focusing Play switches back to plain Enter for that button's action.
  await act(async () => container.querySelector<HTMLElement>('[data-testid="play"]')?.focus());
  await tick();
  expect(kbds()).toEqual(["Enter"]);
  expect(text()).toContain("play again");

  // Focusing Next item switches to plain Enter for Next item.
  await act(async () => container.querySelector<HTMLElement>('[data-testid="next"]')?.focus());
  await tick();
  expect(kbds()).toEqual(["Enter"]);
  expect(text()).toContain("next item");

  await act(async () => root.unmount());
  container.remove();
});

test("AnswerFrame hides predict key hints when disabled (locked review), while keeping them active before locking", async () => {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  const renderFrame = async (disabled: boolean) => {
    await act(async () =>
      root.render(
        h(AnswerEnvProvider, {
          value: { submitVerb: "lock in my guess" },
          children: h(AnswerFrame, {
            kind: "choice",
            idBase: "pred",
            label: "Your guess",
            feedback: { state: "idle" },
            disabled,
            onSubmit: () => {},
            keys: h(SubmitHint),
            children: "Options",
          }),
        }),
      ),
    );
  };
  await renderFrame(false);
  expect(el.textContent).toContain("lock in my guess");
  await renderFrame(true);
  expect(el.textContent).not.toContain("lock in my guess");
  await act(async () => root.unmount());
  el.remove();
});
