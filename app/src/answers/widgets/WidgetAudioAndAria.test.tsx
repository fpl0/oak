import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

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
const { RhythmGridAnswer } = await import("./RhythmGrid.tsx");
const { SameDifferentAnswer } = await import("./Simple.tsx");
const { OrderAnswer } = await import("./Order.tsx");
const { ChordNameAnswer } = await import("./ChordName.tsx");
const { JazzChordAnswer } = await import("./JazzChord.tsx");
const { IntervalAnswer } = await import("../keys/IntervalAnswer.tsx");
const { KeyboardAnswer } = await import("./KeyboardPick.tsx");
const { EuclidAnswer } = await import("./Euclid.tsx");
const { GroupingAnswer } = await import("./Grouping.tsx");
const { CompareABAnswer } = await import("./CompareAB.tsx");
const { ClavePickAnswer } = await import("./ClavePick.tsx");
const { ScaleBuilderAnswer } = await import("./ScaleBuilder.tsx");
const { RnPaletteAnswer } = await import("./Harmony.tsx");
const { stopAllAudio } = await import("../../lib/oak.ts");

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

describe("RhythmGrid audition cancellation and run nonce", () => {
  test("cancels audition on Stop toggle, restarts cleanly at head === 0 via P, and cancels on unmount", () => {
    const stops: number[] = [];
    let callNo = 0;
    const audition = () => {
      const id = ++callNo;
      return () => {
        stops.push(id);
      };
    };

    act(() => {
      root.render(
        <AnswerEnvProvider value={{ grid: { bpm: 120, beatsPerBar: 4 } }}>
          <RhythmGridAnswer
            spec={{ ui: "grid", rows: ["kick"], bars: 1, stepsPerBar: 4 }}
            value={[[true, false, true, false]]}
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Rhythm grid"
            idBase="rg-test"
            audition={audition}
          />
        </AnswerEnvProvider>,
      );
    });

    const playBtn = () =>
      [...container.querySelectorAll("button")].find(
        (b) => b.textContent?.includes("Play the grid") || b.textContent?.includes("Stop"),
      );

    // Click Play: starts run 1 and toggles button to Stop.
    act(() => playBtn()?.click());
    expect(callNo).toBe(1);
    expect(playBtn()?.textContent).toContain("Stop");

    // Press P while playing: toggles Stop and cancels run 1.
    const cell = container.querySelector<HTMLElement>('[data-cell="0:0"]');
    act(() => {
      cell?.dispatchEvent(new KeyboardEvent("keydown", { key: "p", bubbles: true, cancelable: true }));
    });
    expect(stops).toEqual([1]);
    expect(callNo).toBe(1);
    expect(playBtn()?.textContent).toContain("Play the grid");

    // Press P again while stopped: restarts run 2 cleanly.
    act(() => {
      cell?.dispatchEvent(new KeyboardEvent("keydown", { key: "p", bubbles: true, cancelable: true }));
    });
    expect(callNo).toBe(2);
    expect(playBtn()?.textContent).toContain("Stop");

    // Click Stop toggle: cancels run 2 and returns to Play the grid.
    act(() => playBtn()?.click());
    expect(stops).toEqual([1, 2]);
    expect(playBtn()?.textContent).toContain("Play the grid");

    // Start run 3, then unmount: cancels run 3.
    act(() => playBtn()?.click());
    expect(callNo).toBe(3);
    act(() => root.unmount());
    expect(stops).toEqual([1, 2, 3]);
  });

  test("does not swallow P when audition is absent", () => {
    act(() => {
      root.render(
        <AnswerEnvProvider value={{ grid: { bpm: 120, beatsPerBar: 4 } }}>
          <RhythmGridAnswer
            spec={{ ui: "grid", rows: ["kick"], bars: 1, stepsPerBar: 4 }}
            value={[[true, false, false, false]]}
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Rhythm grid"
            idBase="rg-no-aud"
          />
        </AnswerEnvProvider>,
      );
    });
    const cell = container.querySelector<HTMLElement>('[data-cell="0:0"]') as HTMLElement;
    const ev = new KeyboardEvent("keydown", { key: "p", bubbles: true, cancelable: true });
    act(() => {
      cell.dispatchEvent(ev);
    });
    expect(ev.defaultPrevented).toBe(false);
  });
});

describe("Euclid and Grouping playHits cancellation", () => {
  test("EuclidAnswer cancels prior playback on replay and on unmount", () => {
    const stops: number[] = [];
    let calls = 0;
    const audio = {
      hits: () => {
        const id = ++calls;
        return () => stops.push(id);
      },
    } as never;

    act(() => {
      root.render(
        <AnswerEnvProvider value={{ audio }}>
          <EuclidAnswer
            spec={{ ui: "euclid", maxSteps: 8, rotation: false }}
            value={[3, 8]}
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Euclid"
            idBase="euc-test"
          />
        </AnswerEnvProvider>,
      );
    });

    const playBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Play"));
    act(() => playBtn?.click());
    expect(calls).toBe(1);
    expect(stops).toEqual([]);

    act(() => playBtn?.click());
    expect(calls).toBe(2);
    expect(stops).toEqual([1]);

    act(() => root.unmount());
    expect(stops).toEqual([1, 2]);
  });

  test("GroupingAnswer cancels prior playback on replay and on unmount", () => {
    const stops: number[] = [];
    let calls = 0;
    const audio = {
      hits: () => {
        const id = ++calls;
        return () => stops.push(id);
      },
    } as never;

    act(() => {
      root.render(
        <AnswerEnvProvider value={{ audio }}>
          <GroupingAnswer
            spec={{ ui: "grouping", meter: "7/8" }}
            value={[2, 2, 3]}
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Grouping"
            idBase="grp-test"
          />
        </AnswerEnvProvider>,
      );
    });

    const playBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Play"));
    act(() => playBtn?.click());
    expect(calls).toBe(1);
    expect(stops).toEqual([]);

    act(() => playBtn?.click());
    expect(calls).toBe(2);
    expect(stops).toEqual([1]);

    act(() => root.unmount());
    expect(stops).toEqual([1, 2]);
  });
});

describe("SameDifferent and Order audition cancellation", () => {
  test("SameDifferentAnswer cancels prior audition on re-click, switch A->B, and unmount", () => {
    const stops: string[] = [];
    const audition = (code: string) => () => {
      stops.push(code);
    };

    act(() => {
      root.render(
        <AnswerEnvProvider value={{}}>
          <SameDifferentAnswer
            spec={{ ui: "same-different", a: "codeA", b: "codeB" }}
            value={[]}
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Same or different"
            idBase="sd-test"
            audition={audition}
          />
        </AnswerEnvProvider>,
      );
    });

    const btnA = () => container.querySelector<HTMLButtonElement>('button[aria-label$="A"]');
    const btnB = () => container.querySelector<HTMLButtonElement>('button[aria-label$="B"]');

    act(() => btnA()?.click());
    expect(btnA()?.getAttribute("aria-label")).toBe("Stop A");

    // Switch to B cancels A first.
    act(() => btnB()?.click());
    expect(stops).toEqual(["codeA"]);
    expect(btnB()?.getAttribute("aria-label")).toBe("Stop B");

    // Re-clicking B toggles stop.
    act(() => btnB()?.click());
    expect(stops).toEqual(["codeA", "codeB"]);
    expect(btnB()?.getAttribute("aria-label")).toBe("Play B");

    // Start A and unmount: cancels A.
    act(() => btnA()?.click());
    act(() => root.unmount());
    expect(stops).toEqual(["codeA", "codeB", "codeA"]);
  });

  test("OrderAnswer cancels block audition on re-click, switch, and unmount", () => {
    const stops: string[] = [];
    const audition = (code: string) => () => {
      stops.push(code);
    };

    act(() => {
      root.render(
        <AnswerEnvProvider value={{}}>
          <OrderAnswer
            spec={{
              ui: "order",
              assemble: "blocks",
              blocks: [
                { id: "b1", text: "Block 1", audition: "aud1" },
                { id: "b2", text: "Block 2", audition: "aud2" },
              ],
              distractors: [],
            }}
            value={[]}
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Order blocks"
            idBase="ord-test"
            audition={audition}
          />
        </AnswerEnvProvider>,
      );
    });

    const play1 = () => container.querySelector<HTMLButtonElement>('button[aria-label$="Block 1"]');
    const play2 = () => container.querySelector<HTMLButtonElement>('button[aria-label$="Block 2"]');

    act(() => play1()?.click());
    expect(play1()?.getAttribute("aria-label")).toBe("Stop Block 1");

    act(() => play2()?.click());
    expect(stops).toEqual(["aud1"]);
    expect(play2()?.getAttribute("aria-label")).toBe("Stop Block 2");

    act(() => root.unmount());
    expect(stops).toEqual(["aud1", "aud2"]);
  });
});

describe("ChordName and JazzChord aria-pressed matches visual state before root selection", () => {
  test("ChordNameAnswer has no aria-pressed='true' buttons initially, stages choices visibly, and applies on root pick", () => {
    let latest = "";
    const renderVal = (val: string) => {
      act(() => {
        root.render(
          <AnswerEnvProvider value={{}}>
            <ChordNameAnswer
              spec={{ ui: "text", normalize: "chord" }}
              value={val}
              onChange={(next) => {
                latest = next;
              }}
              onSubmit={() => {}}
              feedback={{ state: "idle" }}
              label="Chord name"
              idBase="cn-test"
            />
          </AnswerEnvProvider>,
        );
      });
    };

    renderVal("");
    // Initially no toggle button reports aria-pressed="true" while visually unselected.
    expect(container.querySelectorAll('button[aria-pressed="true"]')).toHaveLength(0);

    // Clicking flat then minor before root visibly stages both with aria-pressed="true" and border-text class.
    const flatBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Root flat"]');
    const minBtn = container.querySelector<HTMLButtonElement>('button[data-quality="min"]');
    act(() => flatBtn?.click());
    act(() => minBtn?.click());
    expect(flatBtn?.getAttribute("aria-pressed")).toBe("true");
    expect(flatBtn?.className).toContain("border-text");
    expect(minBtn?.getAttribute("aria-pressed")).toBe("true");
    expect(minBtn?.className).toContain("border-text");

    // Picking root B composes B♭m from staged accidental + quality.
    const rootB = container.querySelector<HTMLButtonElement>('button[data-root="B"]');
    act(() => rootB?.click());
    expect(latest).toBe("B♭m");

    // External clear to "" resets draft, and disabled sets native disabled on all picker buttons.
    renderVal("B♭m");
    act(() => {
      root.render(
        <AnswerEnvProvider value={{}}>
          <ChordNameAnswer
            spec={{ ui: "text", normalize: "chord" }}
            value=""
            disabled
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Chord name"
            idBase="cn-test"
          />
        </AnswerEnvProvider>,
      );
    });
    expect(container.querySelectorAll('button[aria-pressed="true"]')).toHaveLength(0);
    const pickerBtns = [...container.querySelectorAll<HTMLButtonElement>('[role="group"] button')];
    expect(pickerBtns.length).toBeGreaterThan(10);
    expect(pickerBtns.every((b) => b.disabled)).toBe(true);
  });

  test("JazzChordAnswer has no aria-pressed='true' buttons initially and visibly stages choices before root selection", () => {
    let latest = "";
    act(() => {
      root.render(
        <AnswerEnvProvider value={{}}>
          <JazzChordAnswer
            spec={{ ui: "text", normalize: "chord", jazz: true }}
            value=""
            onChange={(next) => {
              latest = next;
            }}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Jazz chord"
            idBase="jc-test"
          />
        </AnswerEnvProvider>,
      );
    });

    expect(container.querySelectorAll('button[aria-pressed="true"]')).toHaveLength(0);

    const flatBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Root flat"]');
    const m7Btn = container.querySelector<HTMLButtonElement>('button[data-quality="m7"]');
    act(() => flatBtn?.click());
    act(() => m7Btn?.click());
    expect(flatBtn?.getAttribute("aria-pressed")).toBe("true");
    expect(flatBtn?.className).toContain("border-text");
    expect(m7Btn?.getAttribute("aria-pressed")).toBe("true");
    expect(m7Btn?.className).toContain("border-text");

    const rootE = container.querySelector<HTMLButtonElement>('button[data-root="E"]');
    act(() => rootE?.click());
    expect(latest).toBe("Ebm7");

    // Controlled parent updates value to "Ebm7", then clears back to "": staged draft resets to empty,
    // and disabled sets native disabled on all picker buttons.
    const renderJazz = (val: string, isDisabled = false) =>
      act(() => {
        root.render(
          <AnswerEnvProvider value={{}}>
            <JazzChordAnswer
              spec={{ ui: "text", normalize: "chord", jazz: true }}
              value={val}
              disabled={isDisabled}
              onChange={() => {}}
              onSubmit={() => {}}
              feedback={{ state: "idle" }}
              label="Jazz chord"
              idBase="jc-test"
            />
          </AnswerEnvProvider>,
        );
      });
    renderJazz("Ebm7");
    renderJazz("", true);
    expect(container.querySelectorAll('button[aria-pressed="true"]')).toHaveLength(0);
    const pickerBtns = [
      ...container.querySelectorAll<HTMLButtonElement>("button[data-root], button[data-quality]"),
    ];
    expect(pickerBtns.length).toBeGreaterThan(10);
    expect(pickerBtns.every((b) => b.disabled)).toBe(true);
  });
});

describe("KeyboardAnswer disabled key passthrough and picks reset", () => {
  test("does not swallow editing keys (A/C/H/Z/Backspace) when disabled and resets undo memory when cleared", () => {
    const changes: number[][] = [];
    const renderKb = (value: number[], disabled: boolean) => {
      act(() => {
        root.render(
          <AnswerEnvProvider value={{ audio: { playNote: () => {} } as never }}>
            <KeyboardAnswer
              spec={{ ui: "keyboard", mode: "chord", range: ["C4", "C5"] }}
              value={value}
              disabled={disabled}
              onChange={(next) => {
                changes.push(next);
              }}
              onSubmit={() => {}}
              feedback={{ state: "idle" }}
              label="Piano"
              idBase="kb-test"
            />
          </AnswerEnvProvider>,
        );
      });
    };

    renderKb([60, 64], true);
    const keyBtn = container.querySelector<HTMLButtonElement>('button[data-midi="60"]') as HTMLButtonElement;
    for (const evInit of [
      { key: "a", code: "KeyA" },
      { key: "c", code: "KeyC" },
      { key: "h", code: "KeyH" },
      { key: "z", code: "KeyZ" },
      { key: "Backspace", code: "Backspace" },
    ]) {
      const ev = new KeyboardEvent("keydown", { ...evInit, bubbles: true, cancelable: true });
      act(() => {
        keyBtn.dispatchEvent(ev);
      });
      expect(ev.defaultPrevented).toBe(false);
    }
    expect(changes).toHaveLength(0);

    // Pick C4 then E4 while enabled, then externally clear value to [] and re-seed [60, 67]:
    // Backspace should undo the last note (67) cleanly rather than stale picks memory (64).
    renderKb([], false);
    act(() => container.querySelector<HTMLButtonElement>('button[data-midi="60"]')?.click());
    renderKb([60], false);
    act(() => container.querySelector<HTMLButtonElement>('button[data-midi="64"]')?.click());
    renderKb([], false);
    renderKb([60, 67], false);
    const k60 = container.querySelector<HTMLButtonElement>('button[data-midi="60"]') as HTMLButtonElement;
    act(() => {
      k60.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", code: "Backspace", bubbles: true }));
    });
    expect(changes.at(-1)).toEqual([60]);
  });
});

describe("IntervalAnswer compound toggle, external reset, and arrow navigation", () => {
  test("toggles + an octave cleanly on 1 and 8, resets draft on external clear, and navigates radiogroups with arrows", () => {
    let latest = "";
    const renderInt = (val: string) =>
      act(() => {
        root.render(
          <AnswerEnvProvider value={{ harmony: { compoundIntervals: true } }}>
            <IntervalAnswer
              spec={{ ui: "text", normalize: "interval" }}
              value={val}
              onChange={(next) => {
                latest = next;
              }}
              onSubmit={() => {}}
              feedback={{ state: "idle" }}
              label="Interval"
              idBase="int-test"
            />
          </AnswerEnvProvider>,
        );
      });

    renderInt("P8");
    const octBtn = () => container.querySelector<HTMLButtonElement>("[data-octave]");
    expect(octBtn()?.getAttribute("aria-pressed")).toBe("false");
    // Clicking + an octave while 8 is selected toggles aria-pressed and switches buttons 2–7 to 9–14.
    act(() => octBtn()?.click());
    expect(octBtn()?.getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelector('[data-num="3"]')?.textContent).toContain("10");

    // ArrowLeft/ArrowRight moves selection and focus across the number radiogroup.
    const num3 = container.querySelector<HTMLButtonElement>('[data-num="3"]') as HTMLButtonElement;
    act(() => num3.focus());
    act(() => {
      num3.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }),
      );
    });
    expect(latest).toBe("P11");
    expect(document.activeElement).toBe(container.querySelector('[data-num="4"]'));

    // ArrowRight in the quality radiogroup moves across allowed qualities for 11 (P -> A).
    renderInt("P11");
    const qP = container.querySelector<HTMLButtonElement>('[data-quality="P"]') as HTMLButtonElement;
    act(() => qP.focus());
    act(() => {
      qP.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
    });
    expect(latest).toBe("A11");
    expect(document.activeElement).toBe(container.querySelector('[data-quality="A"]'));

    // External clear to "" resets draftNum and wide.
    renderInt("A11");
    renderInt("");
    expect(container.querySelectorAll('[role="radio"][aria-checked="true"]')).toHaveLength(0);
    expect(octBtn()?.getAttribute("aria-pressed")).toBe("false");
  });
});

describe("CompareAB, ClavePick, ScaleBuilder, and Harmony audio cleanup", () => {
  test("CompareAB cancels prior audition on switch/unmount and preserves review controls", () => {
    const stops: string[] = [];
    const audition = (code: string) => () => {
      stops.push(code);
    };
    const pair = {
      axis: "brighter" as const,
      word: "brighter",
      question: "Which is brighter?",
      a: { id: "a", label: "A" },
      b: { id: "b", label: "B" },
    };
    act(() => {
      root.render(
        <AnswerEnvProvider value={{ compare: { a: "codeA", b: "codeB" } }}>
          <CompareABAnswer
            spec={{
              ui: "choice",
              options: [
                { id: "a", label: "A" },
                { id: "b", label: "B" },
              ],
            }}
            pair={pair}
            value={["a"]}
            disabled
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "correct" }}
            label="Compare"
            idBase="cmp-test"
            audition={audition}
          />
        </AnswerEnvProvider>,
      );
    });
    // hasReviewControls keeps aria-disabled off the frame while disabled.
    expect(container.querySelector('[data-answer="choice"]')?.hasAttribute("aria-disabled")).toBe(false);
    const hearA = container.querySelector<HTMLButtonElement>('button[aria-label="Hear A"]');
    const hearB = container.querySelector<HTMLButtonElement>('button[aria-label="Hear B"]');
    act(() => hearA?.click());
    act(() => hearB?.click());
    expect(stops).toEqual(["codeA"]);
    act(() => root.unmount());
    expect(stops).toEqual(["codeA", "codeB"]);
  });

  test("ClavePick cancels prior audition, respects auditionDisabled, and preserves review controls", () => {
    const played: string[] = [];
    const stops: string[] = [];
    const audition = (code: string) => {
      played.push(code);
      return () => {
        stops.push(code);
      };
    };
    const spec = {
      ui: "choice" as const,
      options: [
        { id: "son-3-2", label: "Son 3-2", audio: "son32" },
        { id: "son-2-3", label: "Son 2-3", audio: "son23" },
      ],
    };
    const renderClave = (auditionDisabled: boolean, disabled = false) =>
      act(() => {
        root.render(
          <AnswerEnvProvider value={{}}>
            <ClavePickAnswer
              spec={spec}
              value={[]}
              disabled={disabled}
              auditionDisabled={auditionDisabled}
              onChange={() => {}}
              onSubmit={() => {}}
              feedback={{ state: "idle" }}
              label="Clave"
              idBase="clave-test"
              audition={audition}
            />
          </AnswerEnvProvider>,
        );
      });

    renderClave(false, true);
    expect(container.querySelector('[data-answer="choice"]')?.hasAttribute("aria-disabled")).toBe(false);
    const hear1 = container.querySelector<HTMLButtonElement>('button[aria-label="Hear Son 3-2"]');
    const hear2 = container.querySelector<HTMLButtonElement>('button[aria-label="Hear Son 2-3"]');
    act(() => hear1?.click());
    act(() => hear2?.click());
    expect(played).toEqual(["son32", "son23"]);
    expect(stops).toEqual(["son32"]);

    // Becoming auditionDisabled cancels active playback and blocks new auditions.
    renderClave(true, false);
    expect(stops).toEqual(["son32", "son23"]);
    expect(hear1?.disabled).toBe(true);
    act(() => hear1?.click());
    expect(played).toEqual(["son32", "son23"]);
  });

  test("ScaleBuilder and RnPalette cancel scheduled note/chord timers on stopAllAudio() panic stop", async () => {
    const notes: unknown[] = [];
    const fakeAudio = {
      playNote: (m: unknown) => {
        notes.push(m);
      },
      context: async () => ({ currentTime: 0 }) as AudioContext,
      click: () => undefined,
    };

    // ScaleBuilder: start playback, panic stop before later notes fire.
    act(() => {
      root.render(
        <AnswerEnvProvider value={{ audio: fakeAudio }}>
          <ScaleBuilderAnswer
            spec={{ ui: "scale-builder", input: "keyboard", tonic: "C", range: ["C4", "C5"] }}
            value={[60, 62, 64, 65]}
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Scale"
            idBase="sb-panic"
          />
        </AnswerEnvProvider>,
      );
    });
    const playScale = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Play the scale"),
    );
    act(() => playScale?.click());
    // Panic stop immediately: no delayed notes should fire.
    act(() => stopAllAudio());
    await new Promise((r) => setTimeout(r, 350));
    expect(notes).toHaveLength(0);

    // RnPalette: start progression playback, panic stop before scheduled chords fire.
    act(() => {
      root.render(
        <AnswerEnvProvider value={{ audio: fakeAudio, harmony: { key: { tonic: "C", mode: "major" } } }}>
          <RnPaletteAnswer
            spec={{ ui: "rn-palette", slots: 2, allow: ["triads"] }}
            value={["I", "V"]}
            onChange={() => {}}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Progression"
            idBase="rn-panic"
          />
        </AnswerEnvProvider>,
      );
    });
    const playProg = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Hear"));
    act(() => playProg?.click());
    act(() => stopAllAudio());
    await new Promise((r) => setTimeout(r, 250));
    expect(notes).toHaveLength(0);
  });
});
