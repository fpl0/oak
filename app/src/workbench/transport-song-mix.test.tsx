import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { GraderHost } from "@oak/grader";
import { type EditorHandle, type MuteMap, NO_MUTES, type OakStrudel } from "@oak/strudel";
import { METERS } from "@oak/theory";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module("@oak/audio", () => ({
  harmonicLevels: () => [],
  spectrumBands: () => [],
  steadyWave: (x: Float32Array) => x,
}));
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({ toolbox: [] }),
  useContent: () => ({ data: undefined }),
}));

const { TransportBar } = await import("./TransportBar.tsx");
const { Workbench } = await import("./Workbench.tsx");
const { WorkbenchServicesProvider } = await import("./services.tsx");

let container: HTMLDivElement;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
  });

describe("TransportBar Song mix toggle (interactive)", () => {
  test("expands and collapses backing song track chips with aria-expanded and aria-controls", async () => {
    const root = createRoot(container);
    const meta = new Map([
      ["chords", { shortLabel: "Chords", role: "Today", group: "today" as const }],
      ["part:chords", { shortLabel: "Chords", role: "Yours", group: "song" as const }],
      ["part:kick", { shortLabel: "Kick", role: "Oak", group: "song" as const }],
    ]);
    await act(async () => {
      root.render(
        <TransportBar
          playing={false}
          onToggle={() => {}}
          clock={{ get: () => ({ playing: false, audibleCycle: 0 }), subscribe: () => () => {} } as never}
          meter={METERS["4/4"]}
          cps={0.5}
          loopBars={4}
          keySpec={{ tonic: "A", mode: "minor" }}
          tracks={["chords", "part:chords", "part:kick"]}
          trackLabel={(id) =>
            id === "chords"
              ? "Chords (today's code)"
              : id === "part:chords"
                ? "Chords (yours and Oak)"
                : "Kick (Oak)"
          }
          chipMeta={meta}
          mutes={NO_MUTES}
          onMute={() => {}}
          onSolo={() => {}}
          practiceTempo={1}
          onPracticeTempo={() => {}}
        />,
      );
    });

    const toggle = container.querySelector<HTMLButtonElement>('[data-testid="song-mix-toggle"]');
    expect(toggle).not.toBeNull();
    // Song mix toggle stays pinned outside the horizontally scrollable primary-chips strip.
    const primaryStrip = container.querySelector<HTMLElement>('[data-testid="primary-chips"]');
    expect(primaryStrip).not.toBeNull();
    expect(primaryStrip?.contains(toggle)).toBe(false);
    expect(toggle?.closest(".oak-chips-actions")).not.toBeNull();
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
    const controlsId = toggle?.getAttribute("aria-controls");
    expect(controlsId).toBeTruthy();
    expect(container.querySelector('[data-testid="song-mix-panel"]')).toBeNull();

    await act(async () => {
      toggle?.click();
    });
    expect(toggle?.getAttribute("aria-expanded")).toBe("true");
    const panel = container.querySelector<HTMLElement>('[data-testid="song-mix-panel"]');
    expect(panel).not.toBeNull();
    expect(panel?.id).toBe(controlsId);
    expect(panel?.querySelector('[data-testid="mute-part:kick"]')).not.toBeNull();

    await act(async () => {
      toggle?.click();
    });
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
    expect(container.querySelector('[data-testid="song-mix-panel"]')).toBeNull();

    await act(async () => root.unmount());
  });
});

describe("Workbench mute/solo reset when toggling In your song <-> Today's code", () => {
  test("clears phantom mutes and solos in both directions when trackChips toggles on and off", async () => {
    const muteCalls: MuteMap[] = [];
    const onMuteCalls: MuteMap[] = [];
    const fakeHandle = new Proxy(
      {
        id: "wb-test",
        disposed: false,
        playing: false,
        view: { contentDOM: document.createElement("div") },
        getCode: () => 'chords: note("c4").s("piano")',
        play: async () => ({ ok: true, code: "", cps: 0.5, tracks: [], diagnostics: [] }),
        setMutes(m: MuteMap) {
          muteCalls.push(m);
        },
        editableRanges: () => null,
        recordingSource: () => "",
      },
      {
        get(target, prop) {
          if (prop in target) return target[prop as keyof typeof target];
          return () => {};
        },
      },
    ) as unknown as EditorHandle;

    const fakeOak = {
      createEditor: () => fakeHandle,
      subscribe: () => () => {},
      coordinatorState: () => ({ activeId: null, kind: null }),
      state: () => ({ activeId: null, kind: null }),
      panicStop() {},
      playDraft: async () => ({ stop() {} }),
      auditionNotes: async () => {},
      playClick() {},
      setMasterGain() {},
      ensureAudio: async () => {},
    } as unknown as OakStrudel;

    const fakeGrader = {
      analyze: async () => ({
        ok: true,
        cps: 0.5,
        cpsSet: false,
        bpm: 120,
        tracks: ["chords", "band.oak.kick"],
        events: [
          {
            begin: "0",
            end: "1",
            beginF: 0,
            endF: 1,
            track: "chords",
            midi: 60,
            pitchSource: "note-str",
            note: "c4",
            freq: null,
            s: "piano",
            n: null,
            bank: null,
            gain: 0.8,
            velocity: null,
            postgain: null,
            clip: null,
            octave: null,
            chordSymbol: null,
            scaleCtx: null,
            params: {},
            locations: [],
          },
          {
            begin: "0",
            end: "1/4",
            beginF: 0,
            endF: 0.25,
            track: "band.oak.kick",
            midi: null,
            pitchSource: "none",
            note: null,
            freq: null,
            s: "bd",
            n: null,
            bank: null,
            gain: 0.8,
            velocity: null,
            postgain: null,
            clip: null,
            octave: null,
            chordSymbol: null,
            scaleCtx: null,
            params: {},
            locations: [],
          },
        ],
        miniLocations: [],
        logs: [],
        diagnostics: [],
        lint: null,
        bars: 4,
        totalBars: 4,
        truncated: false,
        fuelUsed: 1,
        ms: 1,
      }),
      lint: async () => ({ ok: true, diagnostics: [], ms: 1 }),
    } as unknown as GraderHost;

    const songTrackChips = {
      chipsOf: () => [
        {
          id: "chords",
          label: "Chords (today's code)",
          shortLabel: "Chords",
          role: "Today",
          group: "today" as const,
        },
        { id: "part:kick", label: "Kick (Oak)", shortLabel: "Kick", role: "Oak", group: "song" as const },
      ],
      mutesOf: (state: Pick<MuteMap, "muted" | "solo" | "alsoSolo">) => {
        if (state.solo === "part:kick") {
          return { muted: new Set(["chords"]), solo: null };
        }
        return { muted: new Set(state.muted), solo: state.solo };
      },
    };

    let setMode!: (m: "song" | "today") => void;
    function Harness() {
      const [mode, updateMode] = useState<"song" | "today">("song");
      setMode = updateMode;
      return (
        <WorkbenchServicesProvider value={{ oak: fakeOak, grader: fakeGrader }}>
          <Workbench
            id="wb-test"
            code={'chords: note("c4").s("piano")'}
            lint={{ unlocked: new Set(), mode: "lesson" } as never}
            lessonCtx={{ meter: "4/4", loopBars: 4, key: { tonic: "C", mode: "major" } }}
            views={[]}
            trackChips={mode === "song" ? songTrackChips : undefined}
            onMutes={(m) => onMuteCalls.push(m)}
          />
        </WorkbenchServicesProvider>
      );
    }

    const root = createRoot(container);
    await act(async () => {
      root.render(<Harness />);
    });
    await settle();

    // 1. In "In your song" mode, open Song mix and solo Kick (Oak) -> mutes "chords".
    const toggle = container.querySelector<HTMLButtonElement>('[data-testid="song-mix-toggle"]');
    expect(toggle).not.toBeNull();
    await act(async () => {
      toggle?.click();
    });
    const soloKick = container.querySelector<HTMLButtonElement>('[data-testid="solo-part:kick"]');
    expect(soloKick).not.toBeNull();
    await act(async () => {
      soloKick?.click();
    });
    expect(muteCalls.at(-1)?.muted.has("chords")).toBe(true);

    // 2. Toggle to "Today's code": mutes must reset to NO_MUTES so "chords" is NOT left silently muted!
    await act(async () => {
      setMode("today");
    });
    await settle();
    expect(muteCalls.at(-1)).toEqual(NO_MUTES);
    expect(onMuteCalls.at(-1)).toEqual(NO_MUTES);
    const muteChordsToday = container.querySelector<HTMLButtonElement>('[data-testid="mute-chords"]');
    expect(muteChordsToday?.getAttribute("aria-pressed")).toBe("false");

    // 3. In "Today's code", mute "chords", then toggle back to "In your song": mutes must reset to NO_MUTES!
    await act(async () => {
      muteChordsToday?.click();
    });
    expect(muteCalls.at(-1)?.muted.has("chords")).toBe(true);

    await act(async () => {
      setMode("song");
    });
    await settle();
    expect(muteCalls.at(-1)).toEqual(NO_MUTES);
    expect(onMuteCalls.at(-1)).toEqual(NO_MUTES);

    await act(async () => root.unmount());
  });
});
