import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { AnswerSpec } from "../types.ts";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module("@oak/notation/render", () => ({
  renderStaff: async () => ({ geom: { staves: [], notes: [] }, width: 400, height: 120 }),
  measureStaff: () => ({ staves: [], notes: [] }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { METERS } = await import("@oak/theory");
const { useShell } = await import("../../lib/shell-store.ts");
const { AnswerEnvProvider } = await import("../env.tsx");
const { engrave } = await import("./model.ts");
const { NoteValue, StaffInputAnswer, offsetBarStarts } = await import("./StaffInput.tsx");

const spec: Extract<AnswerSpec, { ui: "staff-input" }> = {
  ui: "staff-input",
  clef: "treble",
  bars: 1,
  palette: { durations: ["4"], accidentals: true, ties: false, rests: true },
};

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const origSetTimeout = window.setTimeout;
const origClearTimeout = window.clearTimeout;
let scheduled: Map<number, { fn: () => void; delay: number }>;
let nextTimerId = 1;

beforeEach(() => {
  scheduled = new Map();
  nextTimerId = 1;
  window.setTimeout = ((fn: TimerHandler, delay = 0) => {
    const id = nextTimerId++;
    if (typeof fn === "function") scheduled.set(id, { fn: fn as () => void, delay: Number(delay) });
    return id;
  }) as unknown as typeof window.setTimeout;
  window.clearTimeout = ((id?: number) => {
    if (typeof id === "number") scheduled.delete(id);
  }) as typeof window.clearTimeout;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  useShell.getState().setNowPlaying(null);
  window.setTimeout = origSetTimeout;
  window.clearTimeout = origClearTimeout;
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const playButton = () =>
  Array.from(container.querySelectorAll("button")).find((b) => {
    const t = b.textContent?.trim();
    return t === "Play" || t === "Stop";
  });

test("playAll toggles Play/Stop, coordinates with shell nowPlaying, and clears timers on Stop or unmount", () => {
  const played: number[][] = [];
  let prevStopped = false;
  let releasedWithSilence: boolean | null = null;
  let coordinatorStop: (() => void) | null = null;
  useShell.getState().setNowPlaying({
    label: "Other player",
    stop: () => {
      prevStopped = true;
    },
  });

  act(() => {
    root.render(
      <AnswerEnvProvider
        value={{
          audio: {
            context: async () => ({}) as AudioContext,
            click: () => {},
            playNote: (midis: number | readonly number[]) => {
              played.push(Array.isArray(midis) ? [...midis] : [midis as number]);
            },
            claimPlayback: (_id, onStop) => {
              coordinatorStop = onStop;
              return (silence = false) => {
                releasedWithSilence = silence;
              };
            },
          },
        }}
      >
        <StaffInputAnswer
          spec={spec}
          value="C4:4 E4:4 G4:4"
          onChange={() => {}}
          disabled={false}
          feedback={{ state: "idle" }}
          label="Write notes"
          idBase="staff-test"
        />
      </AnswerEnvProvider>,
    );
  });

  const btn = playButton();
  expect(btn?.textContent?.trim()).toBe("Play");
  expect(btn?.disabled).toBe(false);

  // Click Play: stops previous nowPlaying, claims coordinator, toggles button to Stop, schedules 3 notes + 1 finish timer.
  act(() => btn?.click());
  expect(prevStopped).toBe(true);
  expect(coordinatorStop).not.toBeNull();
  expect(playButton()?.textContent?.trim()).toBe("Stop");
  expect(useShell.getState().nowPlaying?.label).toBe("Write notes");
  expect(scheduled.size).toBe(4);

  // Click Stop: cancels all pending timers, releases coordinator with silence=true, clears nowPlaying, returns button to Play.
  act(() => playButton()?.click());
  expect(scheduled.size).toBe(0);
  expect(releasedWithSilence).toBe(true);
  expect(playButton()?.textContent?.trim()).toBe("Play");
  expect(useShell.getState().nowPlaying).toBeNull();
  expect(played).toEqual([]);

  // Click Play again, let all timers fire: plays 3 notes once and resets to Play on completion.
  act(() => playButton()?.click());
  expect(scheduled.size).toBe(4);
  const toRun = [...scheduled.values()];
  scheduled.clear();
  act(() => {
    for (const t of toRun) t.fn();
  });
  expect(played).toEqual([[60], [64], [67]]);
  expect(releasedWithSilence).toBe(false);
  expect(playButton()?.textContent?.trim()).toBe("Play");
  expect(useShell.getState().nowPlaying).toBeNull();

  // External interruption via coordinator onStop aborts playback cleanly without silencing the new owner.
  played.length = 0;
  releasedWithSilence = null;
  act(() => playButton()?.click());
  expect(playButton()?.textContent?.trim()).toBe("Stop");
  expect(scheduled.size).toBe(4);
  act(() => {
    coordinatorStop?.();
  });
  expect(scheduled.size).toBe(0);
  expect(releasedWithSilence).toBe(false);
  expect(playButton()?.textContent?.trim()).toBe("Play");

  // Click Play again, then unmount before timers fire: all timers cancelled and ringing notes silenced.
  releasedWithSilence = null;
  act(() => playButton()?.click());
  expect(scheduled.size).toBe(4);
  act(() => root.unmount());
  expect(scheduled.size).toBe(0);
  expect(releasedWithSilence).toBe(true);
  expect(useShell.getState().nowPlaying).toBeNull();
  for (const t of scheduled.values()) t.fn();
  expect(played).toEqual([]);
});

test("playAll computes duration from written note values and applies swing to off-beat subdivisions", async () => {
  const calls: { midi: number; dur: number | undefined }[] = [];
  const audio = {
    context: async () => ({}) as AudioContext,
    click: () => {},
    playNote: (midis: number | readonly number[], o?: { sound?: string; dur?: number }) => {
      for (const m of Array.isArray(midis) ? midis : [midis as number]) calls.push({ midi: m, dur: o?.dur });
    },
  };
  const rhythmSpec: Extract<AnswerSpec, { ui: "staff-input" }> = {
    ui: "staff-input",
    clef: "treble",
    bars: 1,
    palette: { durations: ["2", "4", "8"], accidentals: true, ties: false, rests: true },
  };

  // Straight: half note (0.5 bar) + two eighths (0.125 bar each) at 96 BPM (barSec = 2.5s).
  await act(async () => {
    root.render(
      <AnswerEnvProvider value={{ audio }}>
        <StaffInputAnswer
          spec={rhythmSpec}
          value="C4:2 E4:8 G4:8"
          onChange={() => {}}
          disabled={false}
          feedback={{ state: "idle" }}
          label="Write notes"
          idBase="staff-dur"
        />
      </AnswerEnvProvider>,
    );
    await Promise.resolve();
  });
  act(() => playButton()?.click());
  const straightTimers = [...scheduled.values()];
  scheduled.clear();
  // 3 notes + 1 finish timer at 3/4 bar (1875 ms).
  expect(straightTimers.slice(0, 3).map((t) => Math.round(t.delay))).toEqual([0, 1250, 1563]);
  act(() => {
    for (const t of straightTimers) t.fn();
  });
  expect(calls.map((c) => Number(c.dur?.toFixed(3)))).toEqual([1.15, 0.288, 0.288]);

  // Swung 8ths (triplet swing, amount = 1/3): off-beat eighth shifts from 1/8 to 1/6 of a bar.
  calls.length = 0;
  await act(async () => {
    root.render(
      <AnswerEnvProvider value={{ audio, staff: { swing: { subdivision: 8, amount: 1 / 3 } } }}>
        <StaffInputAnswer
          spec={rhythmSpec}
          value="C4:8 D4:8 E4:4"
          onChange={() => {}}
          disabled={false}
          feedback={{ state: "idle" }}
          label="Write swung notes"
          idBase="staff-swing"
        />
      </AnswerEnvProvider>,
    );
    await Promise.resolve();
  });
  act(() => playButton()?.click());
  const swungTimers = [...scheduled.values()];
  scheduled.clear();
  // On-beat 0 ms, off-beat shifted from 312.5 ms to (1/6)*2500 = 416.67 ms, next beat 625 ms.
  expect(swungTimers[0]?.delay).toBeCloseTo(0, 1);
  expect(swungTimers[1]?.delay).toBeCloseTo((2500 * 1) / 6, 1);
  expect(swungTimers[2]?.delay).toBeCloseTo(625, 1);
  act(() => {
    for (const t of swungTimers) t.fn();
  });
  // Swung long eighth (2/3 beat) > swung short eighth (1/3 beat).
  expect((calls[0]?.dur ?? 0) > (calls[1]?.dur ?? 0)).toBe(true);
});

test("playAll uses actual bar duration and subdivision swing in compound and non-4/4 meters", async () => {
  const calls: { midi: number; dur: number | undefined }[] = [];
  const audio = {
    context: async () => ({}) as AudioContext,
    click: () => {},
    playNote: (midis: number | readonly number[], o?: { sound?: string; dur?: number }) => {
      for (const m of Array.isArray(midis) ? midis : [midis as number]) calls.push({ midi: m, dur: o?.dur });
    },
  };
  const rhythmSpec: Extract<AnswerSpec, { ui: "staff-input" }> = {
    ui: "staff-input",
    clef: "treble",
    bars: 1,
    palette: { durations: ["4", "4.", "8"], accidentals: true, ties: false, rests: true },
  };

  // 6/8 at 96 bpm (dotted quarter = 96 bpm, unitsPerBar = 2): barSec = barSeconds(96, METERS["6/8"]) = 1.25 s;
  // each eighth is 1250 / 6 ≈ 208.33 ms.
  await act(async () => {
    root.render(
      <AnswerEnvProvider value={{ audio, staff: { meter: METERS["6/8"] } }}>
        <StaffInputAnswer
          spec={rhythmSpec}
          value="C4:8 D4:8 E4:8 F4:4."
          onChange={() => {}}
          disabled={false}
          feedback={{ state: "idle" }}
          label="Compound 6/8"
          idBase="staff-68"
        />
      </AnswerEnvProvider>,
    );
    await Promise.resolve();
  });
  act(() => playButton()?.click());
  const timers68 = [...scheduled.values()];
  scheduled.clear();
  expect(timers68.slice(0, 4).map((t) => Math.round(t.delay))).toEqual([0, 208, 417, 625]);
  act(() => {
    for (const t of timers68) t.fn();
  });

  // 2/2 with swung 8ths (unitsPerBar = 2, barWhole = 2/2 = 1): barSec = 1.25 s, pair = 1/4 bar (not 1/2).
  const meter22 = {
    id: "4/4" as const,
    num: 2,
    den: 2,
    tempoUnit: "quarter" as const,
    unitsPerBar: 2,
    grouping: [1, 1],
  };
  await act(async () => {
    root.render(
      <AnswerEnvProvider
        value={{ audio, staff: { meter: meter22, swing: { subdivision: 8, amount: 1 / 3 } } }}
      >
        <StaffInputAnswer
          spec={rhythmSpec}
          value="C4:8 D4:8 E4:4"
          onChange={() => {}}
          disabled={false}
          feedback={{ state: "idle" }}
          label="Cut time swing"
          idBase="staff-22"
        />
      </AnswerEnvProvider>,
    );
    await Promise.resolve();
  });
  act(() => playButton()?.click());
  const timers22 = [...scheduled.values()];
  scheduled.clear();
  expect(timers22[0]?.delay).toBeCloseTo(0, 1);
  expect(timers22[1]?.delay).toBeCloseTo((1250 * 1) / 6, 1);
  expect(timers22[2]?.delay).toBeCloseTo(312.5, 1);
  act(() => {
    for (const t of timers22) t.fn();
  });
});

test("clicking a dotted duration button resizes the selected note with both base duration and dot", async () => {
  let latest = "C4:8 r:8 r:2 r:4";
  const dottedSpec: Extract<AnswerSpec, { ui: "staff-input" }> = {
    ui: "staff-input",
    clef: "treble",
    bars: 1,
    palette: { durations: ["2", "4", "4.", "8"], accidentals: false, ties: false, rests: true },
  };
  await act(async () => {
    root.render(
      <AnswerEnvProvider value={{}}>
        <StaffInputAnswer
          spec={dottedSpec}
          value={latest}
          onChange={(next) => {
            latest = next;
          }}
          disabled={false}
          feedback={{ state: "idle" }}
          label="Dotted duration"
          idBase="staff-dotted-btn"
        />
      </AnswerEnvProvider>,
    );
    await Promise.resolve();
  });
  const dottedQuarterBtn = Array.from(container.querySelectorAll("button")).find((b) =>
    b.textContent?.includes("dotted quarter"),
  );
  expect(dottedQuarterBtn).toBeTruthy();
  act(() => dottedQuarterBtn?.click());
  expect(latest.startsWith("C4:4.")).toBe(true);
});

test("KeySignatureAnswer initializes cursor on bass top line for bass clef and syncs on clef change", async () => {
  let latest = "";
  const makeSpec = (clef: "treble" | "bass"): Extract<AnswerSpec, { ui: "staff-input" }> => ({
    ui: "staff-input",
    clef,
    bars: 1,
    mode: "key-signature",
    palette: { durations: ["4"], accidentals: true, ties: false, rests: false },
  });

  const renderClef = async (clef: "treble" | "bass", value = "") =>
    act(async () => {
      root.render(
        <AnswerEnvProvider value={{}}>
          <StaffInputAnswer
            spec={makeSpec(clef)}
            value={value}
            onChange={(next) => {
              latest = next;
            }}
            disabled={false}
            feedback={{ state: "idle" }}
            label="Key signature"
            idBase="keysig-clef"
          />
        </AnswerEnvProvider>,
      );
      await Promise.resolve();
    });

  // Bass clef starts on A3 (top line of bass staff), not F5 (treble top line).
  await renderClef("bass");
  const surface = container.querySelector<HTMLElement>('[data-testid="keysig-surface"]');
  expect(surface).not.toBeNull();
  act(() => {
    surface?.dispatchEvent(new KeyboardEvent("keydown", { key: ".", bubbles: true }));
  });
  expect(latest).toBe("A#");

  // Switching to treble clef syncs cursorDia to F5 (top line of treble staff).
  latest = "";
  await renderClef("treble");
  act(() => {
    container
      .querySelector<HTMLElement>('[data-testid="keysig-surface"]')
      ?.dispatchEvent(new KeyboardEvent("keydown", { key: ".", bubbles: true }));
  });
  expect(latest).toBe("F#");
});

test("KeySignatureAnswer clamps ArrowUp/ArrowDown within staff range and places accidentals on Space", async () => {
  let latest = "";
  const makeSpec = (clef: "treble" | "bass" | "grand"): Extract<AnswerSpec, { ui: "staff-input" }> => ({
    ui: "staff-input",
    clef,
    bars: 1,
    mode: "key-signature",
    palette: { durations: ["4"], accidentals: true, ties: false, rests: false },
  });
  const renderClef = async (clef: "treble" | "bass" | "grand", value = "") =>
    act(async () => {
      root.render(
        <AnswerEnvProvider value={{}}>
          <StaffInputAnswer
            spec={makeSpec(clef)}
            value={value}
            onChange={(next) => {
              latest = next;
            }}
            disabled={false}
            feedback={{ state: "idle" }}
            label="Key signature"
            idBase={`keysig-clamp-${clef}`}
          />
        </AnswerEnvProvider>,
      );
      await Promise.resolve();
    });

  // Treble starts at F5 (dia 38); maxDia is B5 (dia 41, +3), minDia is B3 (dia 27, -11).
  await renderClef("treble");
  const surface = container.querySelector<HTMLElement>('[data-testid="keysig-surface"]');
  expect(surface).not.toBeNull();
  // Move up 10 times: clamps at B5 (letter B).
  for (let i = 0; i < 10; i++) {
    act(() => {
      surface?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    });
  }
  const spaceUp = new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true });
  act(() => {
    surface?.dispatchEvent(spaceUp);
  });
  expect(spaceUp.defaultPrevented).toBe(true);
  expect(latest).toBe("B#");

  // Move down 30 times: clamps at B3 (dia 27) -> step up 1 lands on C4 (letter C).
  latest = "";
  await renderClef("treble", "");
  const trebleSurface = container.querySelector<HTMLElement>('[data-testid="keysig-surface"]');
  for (let i = 0; i < 30; i++) {
    act(() => {
      trebleSurface?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    });
  }
  act(() => {
    trebleSurface?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
  });
  act(() => {
    trebleSurface?.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));
  });
  expect(latest).toBe("C#");

  // Bass starts at A3 (dia 26); maxDia is D4 (dia 29, +3), minDia is D2 (dia 15, -11).
  latest = "";
  await renderClef("bass", "");
  const bassSurface = container.querySelector<HTMLElement>('[data-testid="keysig-surface"]');
  for (let i = 0; i < 10; i++) {
    act(() => {
      bassSurface?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    });
  }
  act(() => {
    bassSurface?.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));
  });
  expect(latest).toBe("D#");
});

test("offsetBarStarts clears clef/key/time-signature extras without dropping existing note anchors", () => {
  const host = document.createElement("div");
  const extra = document.createElement("div");
  extra.className = "abcjs-time-signature";
  extra.getBoundingClientRect = () =>
    ({ left: 50, right: 80, top: 20, bottom: 60, width: 30, height: 40 }) as DOMRect;
  host.appendChild(extra);

  const geom = {
    staves: [
      {
        staff: "S1" as const,
        clef: "treble" as const,
        system: 0,
        topLineY: 30,
        lineSpacing: 10,
        y0: 0,
        y1: 100,
        bars: [
          { x0: 75, x1: 200, cycle: 0 },
          { x0: 200, x1: 320, cycle: 1 },
        ],
      },
    ],
    notes: [],
  };

  // Empty bars: bar 0 moves past time signature right (80 + 16 = 96), bar 1 moves past barline (200 + 13 = 213).
  // The caret at x - 1.1 * lineSpacing (96 - 11 = 85) stays cleanly right of the time signature (80).
  const empty = offsetBarStarts(geom, host, { x: 0, y: 0 }, []);
  expect(empty.staves[0]?.bars[0]?.x0).toBe(96);
  expect(empty.staves[0]?.bars[1]?.x0).toBe(213);

  // Existing anchor at x = 90 inside bar 0: x0 caps at 89 so the anchor stays strictly greater than x0.
  const withAnchor = offsetBarStarts(geom, host, { x: 0, y: 0 }, [{ x: 90, onset: [0, 1] }]);
  expect(withAnchor.staves[0]?.bars[0]?.x0).toBe(89);
});

test("shortcut legend and button titles reflect the palette's bound duration keys", async () => {
  const subsetSpec: Extract<AnswerSpec, { ui: "staff-input" }> = {
    ui: "staff-input",
    clef: "treble",
    bars: 1,
    palette: { durations: ["2", "2.", "4", "8"], accidentals: false, ties: false, rests: true },
  };
  await act(async () => {
    root.render(
      <AnswerEnvProvider value={{}}>
        <StaffInputAnswer
          spec={subsetSpec}
          value=""
          onChange={() => {}}
          disabled={false}
          feedback={{ state: "idle" }}
          label="Dictation"
          idBase="staff-keys"
        />
      </AnswerEnvProvider>,
    );
    await Promise.resolve();
  });
  // Bound plain durations are half (5), quarter (4), eighth (3) → legend says 3–5, not 2–6.
  expect(container.textContent).toContain("3–5");
  expect(container.textContent).not.toContain("2–6");
  const dottedHalfBtn = Array.from(container.querySelectorAll("button")).find((b) =>
    b.textContent?.includes("dotted half"),
  );
  expect(dottedHalfBtn?.title).toBe("dotted half (5 then .)");
});

test("NoteValue draws solid filled noteheads for quarter/8th/16th and hollow noteheads for whole/half", async () => {
  const cases = [
    { base: 1, open: true },
    { base: 2, open: true },
    { base: 4, open: false },
    { base: 8, open: false },
    { base: 16, open: false },
  ] as const;
  await act(async () => {
    root.render(
      <div>
        {cases.map((c) => (
          <span key={c.base} data-base={c.base}>
            <NoteValue base={c.base} />
          </span>
        ))}
      </div>,
    );
    await Promise.resolve();
  });
  for (const c of cases) {
    const ellipse = container.querySelector(`[data-base="${c.base}"] ellipse`);
    expect(ellipse).not.toBeNull();
    expect(ellipse?.getAttribute("fill")).toBe(c.open ? "none" : "currentColor");
    expect(ellipse?.getAttribute("stroke-width")).toBe(c.open ? "1.4" : "0");
  }
});

test("rhythm dictation quarter note entry writes B4:4 (ABC quarter B4) while half and whole write B4:2 and B4:1", async () => {
  const rhythmSpec: Extract<AnswerSpec, { ui: "staff-input" }> = {
    ui: "staff-input",
    clef: "treble",
    bars: 1,
    palette: { durations: ["1", "2", "4", "8", "16"], accidentals: false, ties: false, rests: true },
  };
  let latest = "";
  const noopAudio = { context: async () => ({}) as AudioContext, click: () => {}, playNote: () => {} };
  const renderWith = async (value: string) =>
    act(async () => {
      root.render(
        <AnswerEnvProvider value={{ audio: noopAudio, staff: { rhythmOnly: "B4" } }}>
          <StaffInputAnswer
            spec={rhythmSpec}
            value={value}
            onChange={(next) => {
              latest = next;
            }}
            disabled={false}
            feedback={{ state: "idle" }}
            label="Rhythm dictation"
            idBase="rhythm-head"
          />
        </AnswerEnvProvider>,
      );
      await Promise.resolve();
    });

  await renderWith("");
  const surface = container.querySelector<HTMLElement>('[data-testid="staff-surface"]');
  expect(surface).not.toBeNull();
  // Default duration is quarter ("4"): pressing n writes a quarter note B4:4.
  act(() => {
    surface?.dispatchEvent(new KeyboardEvent("keydown", { key: "n", bubbles: true }));
  });
  expect(latest.startsWith("B4:4")).toBe(true);
  const q = engrave(latest, {
    meter: {
      id: "4/4",
      num: 4,
      den: 4,
      unitsPerBar: 4,
      unit: "quarter",
      grouping: [4],
      tempoUnit: "quarter",
    },
    key: null,
    bars: 1,
    staff: "treble",
  });
  expect(q.ok).toBe(true);
  if (q.ok) {
    expect(q.abc.abc).toContain("!class=oak-e0!B4");
    expect(q.score.staves[0]?.voices[0]?.bars[0]?.items[0]?.written).toEqual({ base: 4, dots: 0 });
  }
  // Half note (5) and whole note (6) remain open-notehead values B8 and B16 in L:1/16 ABC.
  const h = engrave("B4:2 r:2", {
    meter: {
      id: "4/4",
      num: 4,
      den: 4,
      unitsPerBar: 4,
      unit: "quarter",
      grouping: [4],
      tempoUnit: "quarter",
    },
    key: null,
    bars: 1,
    staff: "treble",
  });
  expect(h.ok && h.abc.abc).toContain("!class=oak-e0!B8");
  const w = engrave("B4:1", {
    meter: {
      id: "4/4",
      num: 4,
      den: 4,
      unitsPerBar: 4,
      unit: "quarter",
      grouping: [4],
      tempoUnit: "quarter",
    },
    key: null,
    bars: 1,
    staff: "treble",
  });
  expect(w.ok && w.abc.abc).toContain("!class=oak-e0!B16");
});

test("playAll reads env.harmony.bpm, batches chord playNote calls, and uses audio.playEvents with rAF sync", async () => {
  const playNoteCalls: (number | readonly number[])[] = [];
  const audio = {
    context: async () => ({}) as AudioContext,
    click: () => {},
    playNote: (midis: number | readonly number[]) => {
      playNoteCalls.push(Array.isArray(midis) ? [...midis] : midis);
    },
  };
  const chordSpec: Extract<AnswerSpec, { ui: "staff-input" }> = {
    ui: "staff-input",
    clef: "treble",
    bars: 1,
    palette: { durations: ["2", "4"], accidentals: true, ties: false, rests: true, chords: true },
  };

  // At 120 BPM in 4/4, barSec = 2.0s; two half-note chords start at 0ms and 1000ms.
  await act(async () => {
    root.render(
      <AnswerEnvProvider value={{ audio, harmony: { bpm: 120 } }}>
        <StaffInputAnswer
          spec={chordSpec}
          value="[C4,E4,G4]:2 [D4,F4,A4]:2"
          onChange={() => {}}
          disabled={false}
          feedback={{ state: "idle" }}
          label="Chord voicing"
          idBase="staff-bpm-batch"
        />
      </AnswerEnvProvider>,
    );
    await Promise.resolve();
  });

  act(() => playButton()?.click());
  const timers = [...scheduled.values()];
  scheduled.clear();
  expect(timers.slice(0, 2).map((t) => Math.round(t.delay))).toEqual([0, 1000]);
  act(() => {
    for (const t of timers) t.fn();
  });
  // Each chord is batched into a single playNote(midis) call instead of one call per pitch.
  expect(playNoteCalls).toEqual([
    [60, 64, 67],
    [62, 65, 69],
  ]);

  // Now verify audio.playEvents scheduling, rAF playhead highlighting, and silence on unmount.
  const rafQueue: FrameRequestCallback[] = [];
  const origRaf = globalThis.requestAnimationFrame;
  const origCancel = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = (cb) => {
    rafQueue.push(cb);
    return rafQueue.length;
  };
  globalThis.cancelAnimationFrame = () => {};
  try {
    const fakeCtx = { currentTime: 10.0 } as AudioContext;
    let resolveDone!: () => void;
    let stoppedWithSilence: boolean | null = null;
    let capturedEvents: readonly { at: number; dur: number; midis: readonly number[] }[] = [];
    let capturedDur = 0;

    await act(async () => {
      root.render(
        <AnswerEnvProvider
          value={{
            harmony: { bpm: 120 },
            audio: {
              context: async () => fakeCtx,
              click: () => {},
              playNote: () => {},
              playEvents: async (events, durationSec) => {
                capturedEvents = events;
                capturedDur = durationSec;
                return {
                  startTime: 10.0,
                  ctx: fakeCtx,
                  done: new Promise<void>((r) => {
                    resolveDone = r;
                  }),
                  stop: (silence = false) => {
                    stoppedWithSilence = silence;
                    resolveDone();
                  },
                };
              },
            },
          }}
        >
          <StaffInputAnswer
            spec={chordSpec}
            value="[C4,E4,G4]:2 [D4,F4,A4]:2"
            onChange={() => {}}
            disabled={false}
            feedback={{ state: "idle" }}
            label="Chord voicing"
            idBase="staff-play-events"
          />
        </AnswerEnvProvider>,
      );
      await Promise.resolve();
    });

    // Inject fake note elements into the host so rAF highlight sync can toggle .oak-si-playing.
    const hostEl = container.querySelector(".oak-si-host") as HTMLElement;
    const note0 = document.createElement("g");
    note0.className = "oak-e0";
    const note1 = document.createElement("g");
    note1.className = "oak-e1";
    hostEl.append(note0, note1);

    await act(async () => {
      playButton()?.click();
      await Promise.resolve();
    });

    expect(scheduled.size).toBe(0);
    expect(capturedDur).toBeCloseTo(2.0, 3);
    expect(capturedEvents).toHaveLength(2);
    expect(capturedEvents[0]?.at).toBeCloseTo(0, 3);
    expect(capturedEvents[1]?.at).toBeCloseTo(1.0, 3);
    expect(capturedEvents[0]?.midis).toEqual([60, 64, 67]);

    // First rAF at elapsed = 0.2s highlights note 0 only.
    fakeCtx.currentTime = 10.2;
    act(() => {
      for (const cb of rafQueue.splice(0)) cb(0);
    });
    expect(note0.classList.contains("oak-si-playing")).toBe(true);
    expect(note1.classList.contains("oak-si-playing")).toBe(false);

    // Next rAF at elapsed = 1.2s highlights note 1 only.
    fakeCtx.currentTime = 11.2;
    act(() => {
      for (const cb of rafQueue.splice(0)) cb(0);
    });
    expect(note0.classList.contains("oak-si-playing")).toBe(false);
    expect(note1.classList.contains("oak-si-playing")).toBe(true);

    // Clicking Stop silences playback and clears highlight classes.
    act(() => playButton()?.click());
    expect(stoppedWithSilence).toBe(true);
    expect(note1.classList.contains("oak-si-playing")).toBe(false);

    // Starting again and unmounting also stops playback with silence = true.
    stoppedWithSilence = null;
    await act(async () => {
      playButton()?.click();
      await Promise.resolve();
    });
    act(() => root.unmount());
    expect(stoppedWithSilence).toBe(true);
  } finally {
    globalThis.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = origCancel;
  }
});

test("StaffInput passes through editing keys when disabled and resets cursor when spec changes", async () => {
  const trebleSpec: Extract<AnswerSpec, { ui: "staff-input" }> = {
    ui: "staff-input",
    clef: "treble",
    bars: 1,
    key: { tonic: "C", mode: "major" },
    palette: { durations: ["4", "8"], accidentals: true },
  };
  const bassSpec: Extract<AnswerSpec, { ui: "staff-input" }> = {
    ui: "staff-input",
    clef: "bass",
    bars: 1,
    key: { tonic: "C", mode: "major" },
    palette: { durations: ["4", "8"], accidentals: true },
  };
  const changes: string[] = [];
  const renderStaffInput = (
    spec: Extract<AnswerSpec, { ui: "staff-input" }>,
    value: string,
    disabled: boolean,
  ) =>
    act(async () => {
      root.render(
        <AnswerEnvProvider value={{ audio: { playNote: () => {} } as never }}>
          <StaffInputAnswer
            spec={spec}
            value={value}
            disabled={disabled}
            onChange={(next) => changes.push(next)}
            onSubmit={() => {}}
            feedback={{ state: "idle" }}
            label="Write notes"
            idBase="si-guards"
          />
        </AnswerEnvProvider>,
      );
      await Promise.resolve();
    });

  await renderStaffInput(trebleSpec, "C4:4", true);
  const surface = container.querySelector<HTMLElement>("[data-staff-surface]") as HTMLElement;
  for (const evInit of [
    { key: "a", code: "KeyA" },
    { key: "c", code: "KeyC" },
    { key: "h", code: "KeyH" },
    { key: "Backspace", code: "Backspace" },
    { key: "3", code: "Digit3" },
  ]) {
    const ev = new KeyboardEvent("keydown", { ...evInit, bubbles: true, cancelable: true });
    act(() => {
      surface.dispatchEvent(ev);
    });
    expect(ev.defaultPrevented).toBe(false);
  }
  expect(changes).toHaveLength(0);

  // Switch spec from treble to bass while enabled: placing "C" should land in the bass octave (C3), not treble (C4).
  await renderStaffInput(bassSpec, "", false);
  const bassSurface = container.querySelector<HTMLElement>("[data-staff-surface]") as HTMLElement;
  act(() => {
    bassSurface.dispatchEvent(new KeyboardEvent("keydown", { key: "c", code: "KeyC", bubbles: true }));
  });
  expect(changes.at(-1)).toMatch(/^C3:/);
});

test("playAll in compound 6/8 meter uses barSeconds (dotted-quarter tempo) instead of quarter-note tempo", async () => {
  const compoundSpec: Extract<AnswerSpec, { ui: "staff-input" }> = {
    ui: "staff-input",
    clef: "treble",
    bars: 1,
    palette: { durations: ["4.", "8"], accidentals: true, rests: true },
  };
  await act(async () => {
    root.render(
      <AnswerEnvProvider
        value={{
          harmony: { bpm: 60 },
          staff: { meter: METERS["6/8"] },
          audio: {
            context: async () => ({}) as AudioContext,
            click: () => {},
            playNote: () => {},
          },
        }}
      >
        <StaffInputAnswer
          spec={compoundSpec}
          value="C4:4. E4:4."
          onChange={() => {}}
          disabled={false}
          feedback={{ state: "idle" }}
          label="Write compound notes"
          idBase="staff-68"
        />
      </AnswerEnvProvider>,
    );
    await Promise.resolve();
  });

  act(() => playButton()?.click());
  // In 6/8 at 60 bpm (dotted quarter = 60 bpm), one bar is 2000 ms, so the second dotted quarter starts at 1000 ms
  // (the buggy formula gave 3000 ms per bar and 1500 ms onset).
  const delays = [...scheduled.values()].map((t) => Math.round(t.delay)).sort((a, b) => a - b);
  expect(delays[0]).toBe(0);
  expect(delays[1]).toBe(1000);
});

test("duration toolbar renders shortest-to-longest with ascending shortcut hints including dotted values", async () => {
  const mixedSpec: Extract<AnswerSpec, { ui: "staff-input" }> = {
    ui: "staff-input",
    clef: "treble",
    bars: 2,
    palette: { durations: ["8", "4", "4.", "2"], accidentals: false, ties: true, rests: false },
  };
  await act(async () => {
    root.render(
      <AnswerEnvProvider value={{}}>
        <StaffInputAnswer
          spec={mixedSpec}
          value=""
          onChange={() => {}}
          disabled={false}
          feedback={{ state: "idle" }}
          label="Write notes"
          idBase="staff-order"
        />
      </AnswerEnvProvider>,
    );
  });
  const group = container.querySelector('[aria-label="Note length"]');
  const labels = Array.from(group?.querySelectorAll("button") ?? []).map((b) => b.textContent?.trim());
  expect(labels).toEqual(["eighth3", "quarter4", "dotted quarter4.", "half5"]);
});
