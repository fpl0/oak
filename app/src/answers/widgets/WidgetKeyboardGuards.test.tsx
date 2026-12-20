import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { buildModel, type WorkbenchModel } from "../../workbench/model.ts";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module(
  `${new URL("../../../../packages/audio/src/worklets/pitch.worklet.ts", import.meta.url).pathname}?worker&url`,
  () => ({ default: "/pitch.worklet.js" }),
);
mock.module(new URL("../../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: undefined }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { AnswerEnvProvider } = await import("../env.tsx");
const { DegreePadAnswer } = await import("./DegreePad.tsx");
const { RnPaletteAnswer } = await import("./Harmony.tsx");
const { BarButtonsAnswer } = await import("./Simple.tsx");
const { EuclidAnswer } = await import("./Euclid.tsx");
const { OrderAnswer } = await import("./Order.tsx");
const { FormAnswer } = await import("./Form.tsx");
const { FormMapAnswer } = await import("./FormMap.tsx");
const { GroupingAnswer } = await import("./Grouping.tsx");
const { ScaleBuilderAnswer } = await import("./ScaleBuilder.tsx");
const { KeySignatureAnswer } = await import("../staff/KeySignature.tsx");
const { IntervalAnswer } = await import("../keys/IntervalAnswer.tsx");
const { TensionPickAnswer } = await import("./TensionPick.tsx");
const { ClickRollAnswer, ClickStaffAnswer } = await import("./ClickMusic.tsx");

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

function fireKey(target: Element, init: KeyboardEventInit): KeyboardEvent {
  const ev = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  act(() => {
    target.dispatchEvent(ev);
  });
  return ev;
}

describe("Modifier key passthrough (browser zoom & Alt+Arrow step navigation)", () => {
  test("DegreePad ignores Cmd/Ctrl +/- zoom keys and disabled state does not mutate prefix", () => {
    const changes: string[][] = [];
    const render = (disabled: boolean) =>
      act(() =>
        root.render(
          <AnswerEnvProvider value={{}}>
            <DegreePadAnswer
              spec={{ ui: "degree-pad", set: ["1", "2", "b3", "3", "4", "#4", "5"], sequenceLen: 2 }}
              value={["1"]}
              disabled={disabled}
              onChange={(next) => changes.push(next)}
              onSubmit={() => {}}
              feedback={{ state: "idle" }}
              label="Degrees"
              idBase="deg-guard"
            />
          </AnswerEnvProvider>,
        ),
      );

    render(false);
    const btn = container.querySelector<HTMLElement>("[data-degree]") as HTMLElement;
    expect(fireKey(btn, { key: "+", metaKey: true }).defaultPrevented).toBe(false);
    expect(fireKey(btn, { key: "-", metaKey: true }).defaultPrevented).toBe(false);
    expect(fireKey(btn, { key: "+", ctrlKey: true }).defaultPrevented).toBe(false);
    expect(fireKey(btn, { key: "-", ctrlKey: true }).defaultPrevented).toBe(false);
    expect(fireKey(btn, { key: "ArrowRight", altKey: true }).defaultPrevented).toBe(false);
    expect(container.querySelector('[aria-live="polite"]')?.textContent).not.toContain("now a digit");

    // Disabled: prefix and editing keys do not mutate state or announce live region messages.
    render(true);
    const btnDis = container.querySelector<HTMLElement>("[data-degree]") as HTMLElement;
    for (const init of [{ key: "-" }, { key: "+" }, { key: "3", code: "Digit3" }, { key: "Backspace" }]) {
      expect(fireKey(btnDis, init).defaultPrevented).toBe(false);
    }
    expect(changes).toHaveLength(0);
    expect(container.textContent).not.toContain("flat — now a digit");
    expect(container.textContent).not.toContain("sharp — now a digit");
  });

  test("RnPalette ignores Cmd/Ctrl +/-/digits and disabled state blocks editing keys while allowing P", () => {
    let played = 0;
    const changes: string[][] = [];
    const render = (disabled: boolean) =>
      act(() =>
        root.render(
          <AnswerEnvProvider
            value={{ harmony: { key: { tonic: "C", mode: "minor" }, playProgression: () => played++ } }}
          >
            <RnPaletteAnswer
              spec={{ ui: "rn-palette", slots: 2, allow: ["triads", "secondary", "borrowed"] }}
              value={["i", "V"]}
              disabled={disabled}
              onChange={(next) => changes.push(next)}
              onSubmit={() => {}}
              feedback={{ state: "idle" }}
              label="Roman numerals"
              idBase="rn-guard"
            />
          </AnswerEnvProvider>,
        ),
      );

    render(false);
    const slot = container.querySelector<HTMLElement>('[data-rn-slot="0"]') as HTMLElement;
    expect(fireKey(slot, { key: "+", metaKey: true }).defaultPrevented).toBe(false);
    expect(fireKey(slot, { key: "-", metaKey: true }).defaultPrevented).toBe(false);
    expect(fireKey(slot, { key: "1", code: "Digit1", metaKey: true }).defaultPrevented).toBe(false);
    expect(fireKey(slot, { key: "/", metaKey: true }).defaultPrevented).toBe(false);
    expect(fireKey(slot, { key: "ArrowRight", altKey: true }).defaultPrevented).toBe(false);
    expect(changes).toHaveLength(0);

    // Disabled: editing keys pass through without mutating state, while P still plays.
    render(true);
    const slotDis = container.querySelector<HTMLElement>('[data-rn-slot="0"]') as HTMLElement;
    for (const init of [{ key: "-" }, { key: "+" }, { key: "/" }, { key: "m" }, { key: "Backspace" }]) {
      expect(fireKey(slotDis, init).defaultPrevented).toBe(false);
    }
    expect(container.textContent).not.toContain("flat — now a digit");
    expect(changes).toHaveLength(0);

    expect(fireKey(slotDis, { key: "p" }).defaultPrevented).toBe(true);
    expect(played).toBe(1);
  });

  test("BarButtons, Euclid stepper, and TensionPick do not swallow Alt+Arrow; TensionPick guards P", () => {
    act(() =>
      root.render(
        <AnswerEnvProvider value={{}}>
          <BarButtonsAnswer
            spec={{ ui: "bar-buttons", bars: 4 }}
            value={[1]}
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Bars"
            idBase="bar-guard"
          />
        </AnswerEnvProvider>,
      ),
    );
    const barRadio = container.querySelector<HTMLElement>('[role="radio"]') as HTMLElement;
    barRadio.focus();
    expect(fireKey(barRadio, { key: "ArrowRight", altKey: true }).defaultPrevented).toBe(false);
    expect(fireKey(barRadio, { key: "2", code: "Digit2", metaKey: true }).defaultPrevented).toBe(false);

    act(() =>
      root.render(
        <AnswerEnvProvider value={{}}>
          <EuclidAnswer
            spec={{ ui: "euclid", maxSteps: 8, rotation: false }}
            value={[3, 8]}
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Euclid"
            idBase="euc-guard"
          />
        </AnswerEnvProvider>,
      ),
    );
    const spin = container.querySelector<HTMLElement>('[role="spinbutton"]') as HTMLElement;
    expect(fireKey(spin, { key: "ArrowLeft", altKey: true }).defaultPrevented).toBe(false);
    expect(fireKey(spin, { key: "ArrowRight", altKey: true }).defaultPrevented).toBe(false);

    // TensionPick without env.tension: P is not swallowed; Alt+Arrow is not swallowed.
    act(() =>
      root.render(
        <AnswerEnvProvider value={{}}>
          <TensionPickAnswer
            spec={{
              ui: "choice",
              options: [
                { id: "chord-tone", label: "Chord tone" },
                { id: "9", label: "9th" },
              ],
            }}
            value={[]}
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Tension"
            idBase="ten-guard"
          />
        </AnswerEnvProvider>,
      ),
    );
    const radio = container.querySelector<HTMLElement>('[data-option="chord-tone"]') as HTMLElement;
    radio.focus();
    expect(fireKey(radio, { key: "p" }).defaultPrevented).toBe(false);
    expect(fireKey(radio, { key: "p", altKey: true }).defaultPrevented).toBe(false);
    expect(fireKey(radio, { key: "ArrowRight", altKey: true }).defaultPrevented).toBe(false);
  });
});

describe("Disabled hotkey leaks, ScalePad roving tabIndex, and ClickMusic relative wrapper", () => {
  test("ScaleKeys does not swallow H when disabled; ScalePad tracks roving tabIndex and blocks disabled edits", () => {
    const changes: (number | string)[][] = [];
    act(() =>
      root.render(
        <AnswerEnvProvider value={{ audio: { playNote: () => {} } as never }}>
          <ScaleBuilderAnswer
            spec={{ ui: "scale-builder", input: "keyboard", tonic: "C", range: ["C4", "C5"] }}
            value={[60]}
            disabled
            onChange={(next) => changes.push(next)}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Scale keys"
            idBase="sk-guard"
          />
        </AnswerEnvProvider>,
      ),
    );
    const keyBtn = container.querySelector<HTMLElement>('[data-midi="60"]') as HTMLElement;
    expect(fireKey(keyBtn, { key: "h", code: "KeyH" }).defaultPrevented).toBe(false);
    expect(fireKey(keyBtn, { key: "Backspace" }).defaultPrevented).toBe(false);
    expect(changes).toHaveLength(0);

    // ScalePad: roving tabIndex follows arrows, and disabled blocks prefix/digit editing.
    const renderPad = (disabled: boolean) =>
      act(() =>
        root.render(
          <AnswerEnvProvider value={{ audio: { playNote: () => {} } as never }}>
            <ScaleBuilderAnswer
              spec={{
                ui: "scale-builder",
                input: "degrees",
                tonic: "C",
                palette: ["1", "2", "b3", "3", "4"],
              }}
              value={["1"]}
              disabled={disabled}
              onChange={(next) => changes.push(next)}
              onSubmit={() => {}}
              feedback={{ state: "idle" }}
              label="Scale pad"
              idBase="sp-guard"
            />
          </AnswerEnvProvider>,
        ),
      );
    renderPad(false);
    const btns = () => [...container.querySelectorAll<HTMLButtonElement>("[data-degree]")];
    expect(btns()[0]?.tabIndex).toBe(0);
    expect(btns()[1]?.tabIndex).toBe(-1);
    act(() => btns()[0]?.focus());
    fireKey(btns()[0] as HTMLElement, { key: "ArrowRight" });
    expect(btns()[0]?.tabIndex).toBe(-1);
    expect(btns()[1]?.tabIndex).toBe(0);

    renderPad(true);
    expect(fireKey(btns()[1] as HTMLElement, { key: "-" }).defaultPrevented).toBe(false);
    expect(fireKey(btns()[1] as HTMLElement, { key: "3", code: "Digit3" }).defaultPrevented).toBe(false);
    expect(container.textContent).not.toContain("flat — now a digit");
  });

  test("Order, Form (order/labels), FormMap, Grouping, KeySignature, and Interval pass through disabled editing & Alt+Arrow", () => {
    // OrderAnswer disabled: Alt+ArrowRight on pool & Alt+ArrowLeft on answer pass through.
    act(() =>
      root.render(
        <AnswerEnvProvider value={{}}>
          <OrderAnswer
            spec={{
              ui: "order",
              assemble: "blocks",
              blocks: [
                { id: "b1", text: "One" },
                { id: "b2", text: "Two" },
              ],
              distractors: [],
            }}
            value={["b1"]}
            disabled
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Order"
            idBase="ord-guard"
          />
        </AnswerEnvProvider>,
      ),
    );
    const poolBlock = container.querySelector<HTMLElement>(
      '[data-list="pool"] [data-block="b2"]',
    ) as HTMLElement;
    const ansBlock = container.querySelector<HTMLElement>(
      '[data-list="answer"] [data-block="b1"]',
    ) as HTMLElement;
    expect(fireKey(poolBlock, { key: "ArrowRight", altKey: true }).defaultPrevented).toBe(false);
    expect(fireKey(ansBlock, { key: "ArrowLeft", altKey: true }).defaultPrevented).toBe(false);
    expect(fireKey(ansBlock, { key: "Backspace" }).defaultPrevented).toBe(false);

    // FormOrder disabled: Alt+ArrowLeft/Right and Backspace pass through.
    act(() =>
      root.render(
        <AnswerEnvProvider value={{}}>
          <FormAnswer
            spec={{ ui: "form", input: "order", sections: 2, vocabulary: "letters" }}
            value={["A", "B"]}
            disabled
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Form order"
            idBase="fo-guard"
          />
        </AnswerEnvProvider>,
      ),
    );
    const card0 = container.querySelector<HTMLElement>('[data-form-card="0"]') as HTMLElement;
    act(() => card0.focus());
    expect(fireKey(card0, { key: "ArrowRight", altKey: true }).defaultPrevented).toBe(false);
    expect(fireKey(card0, { key: "a" }).defaultPrevented).toBe(false);
    expect(fireKey(card0, { key: "Backspace" }).defaultPrevented).toBe(false);

    // FormMap disabled: X, A, Backspace pass through.
    act(() =>
      root.render(
        <AnswerEnvProvider value={{}}>
          <FormMapAnswer
            spec={{ ui: "form", input: "map", sections: 2, bars: 8, vocabulary: "letters" }}
            value={["1:A", "5:B"]}
            disabled
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Form map"
            idBase="fm-guard"
          />
        </AnswerEnvProvider>,
      ),
    );
    const bar2 = container.querySelector<HTMLElement>('[data-map-bar="2"]') as HTMLElement;
    expect(fireKey(bar2, { key: "x" }).defaultPrevented).toBe(false);
    expect(fireKey(bar2, { key: "a" }).defaultPrevented).toBe(false);
    expect(fireKey(bar2, { key: "Backspace" }).defaultPrevented).toBe(false);

    // Grouping disabled: 2, 3, Backspace pass through.
    act(() =>
      root.render(
        <AnswerEnvProvider value={{}}>
          <GroupingAnswer
            spec={{ ui: "grouping", meter: "7/8" }}
            value={[2, 2, 3]}
            disabled
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Grouping"
            idBase="grp-guard"
          />
        </AnswerEnvProvider>,
      ),
    );
    const grpRoot = container.querySelector<HTMLElement>("[data-grouping]") as HTMLElement;
    expect(fireKey(grpRoot, { key: "2", code: "Digit2" }).defaultPrevented).toBe(false);
    expect(fireKey(grpRoot, { key: "Backspace" }).defaultPrevented).toBe(false);

    // KeySignature disabled: #, -, f, Backspace pass through without mutating live region.
    act(() =>
      root.render(
        <AnswerEnvProvider value={{}}>
          <KeySignatureAnswer
            spec={{ ui: "staff-input", mode: "key-signature", clef: "treble" }}
            value="F#"
            disabled
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Key sig"
            idBase="ks-guard"
          />
        </AnswerEnvProvider>,
      ),
    );
    const surface = container.querySelector<HTMLElement>('[data-testid="keysig-surface"]') as HTMLElement;
    expect(fireKey(surface, { key: "-" }).defaultPrevented).toBe(false);
    expect(fireKey(surface, { key: "f" }).defaultPrevented).toBe(false);
    expect(fireKey(surface, { key: "Backspace" }).defaultPrevented).toBe(false);
    expect(container.querySelector('[data-testid="keysig-say"]')?.textContent).toBe("");

    // IntervalAnswer disabled: digits, m, Backspace pass through.
    act(() =>
      root.render(
        <AnswerEnvProvider value={{}}>
          <IntervalAnswer
            spec={{ ui: "text", normalize: "interval" }}
            value="m3"
            disabled
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Interval"
            idBase="int-guard"
          />
        </AnswerEnvProvider>,
      ),
    );
    const numBtn = container.querySelector<HTMLElement>('[data-num="3"]') as HTMLElement;
    expect(fireKey(numBtn, { key: "5", code: "Digit5" }).defaultPrevented).toBe(false);
    expect(fireKey(numBtn, { key: "m" }).defaultPrevented).toBe(false);
    expect(fireKey(numBtn, { key: "Backspace" }).defaultPrevented).toBe(false);
  });

  test("ClickStaff and ClickRoll card wrappers have relative positioning and ClickRoll ignores Alt+Arrow", () => {
    const built = buildModel(
      'note("c4 e4")',
      {
        ok: true,
        events: [
          {
            track: "mel",
            begin: "0",
            end: "1/4",
            midi: 60,
            note: "c4",
            s: "piano",
            gain: 0.8,
            velocity: 1,
            locations: [],
          },
          {
            track: "mel",
            begin: "1/4",
            end: "1/2",
            midi: 64,
            note: "e4",
            s: "piano",
            gain: 0.8,
            velocity: 1,
            locations: [],
          },
        ],
        tracks: ["mel"],
        diagnostics: [],
        cps: 0.5,
        bpm: 120,
        bars: 1,
      } as never,
      { meter: "4/4", key: { tonic: "C", mode: "major" } },
    );
    expect(built.ok).toBe(true);
    const fakeModel = (built as { ok: true; model: WorkbenchModel }).model;
    const firstId = fakeModel.events[0]?.id as string;

    act(() =>
      root.render(
        <AnswerEnvProvider value={{ music: fakeModel }}>
          <ClickStaffAnswer
            spec={{ ui: "click-staff" }}
            value={null}
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Click staff"
            idBase="cs-guard"
          />
        </AnswerEnvProvider>,
      ),
    );
    const staffCard = container.querySelector(".oak-workbench");
    expect(staffCard?.className).toContain("relative");

    act(() =>
      root.render(
        <AnswerEnvProvider value={{ music: fakeModel }}>
          <ClickRollAnswer
            spec={{ ui: "click-roll" }}
            value={firstId}
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Click roll"
            idBase="cr-guard"
          />
        </AnswerEnvProvider>,
      ),
    );
    const rollCard = container.querySelector(".oak-workbench");
    expect(rollCard?.className).toContain("relative");
    const evBtn = container.querySelector<HTMLElement>(
      `[data-event="${CSS.escape(firstId)}"]`,
    ) as HTMLElement;
    expect(fireKey(evBtn, { key: "ArrowRight", altKey: true }).defaultPrevented).toBe(false);
  });

  test("AnswerFrame defaults to answer-pad keyscope, enabled Order/Form absorb Alt+Arrow, and ScaleBuilder pads black-key edges", () => {
    // Enabled OrderAnswer: Alt+ArrowLeft on pool and Alt+ArrowRight on answer are swallowed (no lesson step jump).
    act(() =>
      root.render(
        <AnswerEnvProvider value={{}}>
          <OrderAnswer
            spec={{
              ui: "order",
              assemble: "blocks",
              blocks: [
                { id: "b1", text: "One" },
                { id: "b2", text: "Two" },
              ],
              distractors: [],
            }}
            value={["b1"]}
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Order"
            idBase="ord-active"
          />
        </AnswerEnvProvider>,
      ),
    );
    expect(container.querySelector('[data-answer="order"]')?.getAttribute("data-keyscope")).toBe(
      "answer-pad",
    );
    const poolBlock = container.querySelector<HTMLElement>(
      '[data-list="pool"] [data-block="b2"]',
    ) as HTMLElement;
    const ansBlock = container.querySelector<HTMLElement>(
      '[data-list="answer"] [data-block="b1"]',
    ) as HTMLElement;
    expect(fireKey(poolBlock, { key: "ArrowLeft", altKey: true }).defaultPrevented).toBe(true);
    expect(fireKey(ansBlock, { key: "ArrowRight", altKey: true }).defaultPrevented).toBe(true);

    // Enabled FormAnswer: Alt+ArrowLeft/Right absorbed even when focus is on a pool option (sel === null).
    act(() =>
      root.render(
        <AnswerEnvProvider value={{}}>
          <FormAnswer
            spec={{ ui: "form", input: "order", sections: 2, vocabulary: "letters" }}
            value={[]}
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Form order"
            idBase="fo-active"
          />
        </AnswerEnvProvider>,
      ),
    );
    expect(container.querySelector('[data-answer="form"]')?.getAttribute("data-keyscope")).toBe("answer-pad");
    const optBtn = container.querySelector<HTMLElement>("[data-form-option]") as HTMLElement;
    expect(fireKey(optBtn, { key: "ArrowLeft", altKey: true }).defaultPrevented).toBe(true);
    expect(fireKey(optBtn, { key: "ArrowRight", altKey: true }).defaultPrevented).toBe(true);

    // ScaleBuilder keyboard with black-key tonic (Bb3..Bb4): left edge inset >= 0 and width includes right black overhang.
    act(() =>
      root.render(
        <AnswerEnvProvider value={{ audio: { playNote: () => {} } as never }}>
          <ScaleBuilderAnswer
            spec={{ ui: "scale-builder", input: "keyboard", tonic: "Bb", range: ["Bb3", "Bb4"] }}
            value={[]}
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Bb scale"
            idBase="sb-bb"
          />
        </AnswerEnvProvider>,
      ),
    );
    expect(container.querySelector('[data-answer="scale-builder"]')?.getAttribute("data-keyscope")).toBe(
      "answer-pad",
    );
    const bbLow = container.querySelector<HTMLElement>('[data-midi="58"]') as HTMLElement;
    const bbHigh = container.querySelector<HTMLElement>('[data-midi="70"]') as HTMLElement;
    const piano = bbLow.parentElement as HTMLElement;
    expect(Number.parseFloat(bbLow.style.left)).toBe(0);
    const highRight = Number.parseFloat(bbHigh.style.left) + Number.parseFloat(bbHigh.style.width);
    expect(Number.parseFloat(piano.style.width)).toBe(highRight);
  });
});
