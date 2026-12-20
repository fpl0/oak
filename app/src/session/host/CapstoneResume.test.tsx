import { afterAll, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { BandSetup } from "@oak/strudel";
import { bands } from "../../../../content/bands/index.ts";
import { capstones } from "../../../../content/capstones.ts";
import { createCoordinator } from "../../../../packages/strudel/src/coordinator.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const calls: string[] = [];
let loadedOpts: { bars: number; cps: number; band?: BandSetup | null } | null = null;
let preloadedSpec: { sounds: { s: string }[] } | null = null;
let coordinator = createCoordinator();
let disposeCalls = 0;
let playerSeq = 0;

const fakeOak = {
  get coordinator() {
    return coordinator;
  },
  unlock: async () => {
    calls.push("unlock");
    return true;
  },
  soundsIn: (code: string) => ({
    sounds: code.includes("ebass") ? [{ s: "ebass" }, { s: "piano" }] : [{ s: "bd" }, { s: "sd" }],
  }),
  preload: async (spec: { sounds: { s: string }[] }) => {
    calls.push("preload");
    preloadedSpec = spec;
  },
  createPatternPlayer: () => {
    const id = `resume-${++playerSeq}`;
    let playing = false;
    let releaseClaim: (() => void) | null = null;
    return {
      get playing() {
        return playing;
      },
      load: async (_code: string, opts: { bars: number; cps: number; band?: BandSetup | null }) => {
        calls.push("load");
        loadedOpts = opts;
        return { ok: true, diagnostics: [], tracks: [] };
      },
      play: async () => {
        calls.push("play");
        playing = true;
        releaseClaim = coordinator.claim({
          id,
          kind: "pattern-player",
          stop: () => {
            playing = false;
          },
        });
      },
      stop: () => {
        playing = false;
        releaseClaim?.();
        releaseClaim = null;
      },
      position: () => 0,
      dispose: () => {
        disposeCalls++;
        playing = false;
        releaseClaim?.();
        releaseClaim = null;
      },
    };
  },
};

const sketchData = {
  id: "sk_1",
  title: "My Intro",
  currentVersion: 1,
  versions: [
    {
      version: 1,
      code: 'kick: s("bd ~ bd ~")\nsnare: s("~ sd ~ sd")',
      bpm: 100,
      meter: "4/4" as const,
      key: { tonic: "D", mode: "major" },
      band: { bandId: "band.axis-4bar", flavour: "flavour.pop", mutes: [] },
      analysis: { bars: 4 },
      flags: { lockedTools: [], previewTools: [] },
    },
  ],
};

const realReactQuery = await import("@tanstack/react-query");
mock.module("@tanstack/react-query", () => ({
  ...realReactQuery,
  useQuery: () => ({ data: sketchData, isPending: false }),
}));
mock.module(new URL("../../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: undefined, isPending: false, isError: false }),
}));
const realOak = await import("../../lib/oak.ts");
mock.module(new URL("../../lib/oak.ts", import.meta.url).pathname, () => ({
  ...realOak,
  getOak: async () => fakeOak,
}));
const realCapstoneContent = await import("../../capstone/content.ts");
mock.module(new URL("../../capstone/content.ts", import.meta.url).pathname, () => ({
  ...realCapstoneContent,
  useCapstoneContent: () => ({
    data: { bands, capstones },
    isPending: false,
  }),
}));
const realQueries = await import("../../lib/queries.ts");
mock.module(new URL("../../lib/queries.ts", import.meta.url).pathname, () => ({
  ...realQueries,
  useCourseProgress: () => ({ data: undefined }),
}));
mock.module(new URL("../../ui/keys/KeymapProvider.tsx", import.meta.url).pathname, () => ({
  useHotkeys: () => {},
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { useShell } = await import("../../lib/shell-store.ts");
const { CapstoneResume } = await import("./CapstoneResume.tsx");

let container: HTMLDivElement;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
beforeEach(() => {
  calls.length = 0;
  loadedOpts = null;
  preloadedSpec = null;
  coordinator = createCoordinator();
  disposeCalls = 0;
  playerSeq = 0;
  useShell.getState().setNowPlaying(null);
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("CapstoneResume playback", () => {
  test("preloads sounds before play and passes the version Band setup into audio.load", async () => {
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <CapstoneResume
          day={{
            capstoneId: "C0",
            sessionId: "C0.S1",
            index: 1,
            total: 1,
            title: "C0 Drum Intro",
            sessionTitle: null,
            detail: "C0 Drum Intro",
            lead: "",
            resume: true,
            draft: { sketchId: "sk_1", sketchVersion: 1 },
            releases: true,
            checksLine: null,
          }}
          sessionId="ses_1"
          kind="compose"
          onContinue={() => {}}
        />,
      );
      await flush();
      await flush();
    });

    expect(calls).toEqual(["unlock", "preload", "load", "play"]);
    expect(preloadedSpec).toEqual({
      sounds: [{ s: "bd" }, { s: "sd" }, { s: "ebass" }, { s: "piano" }],
    });
    expect(loadedOpts?.band).toMatchObject({
      band: "band.axis-4bar",
      flavour: "flavour.pop",
      tracks: ["bass", "chords"],
    });
    expect(loadedOpts?.band?.code).toContain('.scale("D4:major")');
    expect(useShell.getState().nowPlaying?.label).toBe("My Intro");

    act(() => root.unmount());
    expect(useShell.getState().nowPlaying).toBeNull();
  });

  test("clears playing state, bar readout, and nowPlaying on coordinator takeover and panic stop", async () => {
    const day = {
      capstoneId: "C0",
      sessionId: "C0.S1",
      index: 1,
      total: 1,
      title: "C0 Drum Intro",
      sessionTitle: null,
      detail: "C0 Drum Intro",
      lead: "",
      resume: true,
      draft: { sketchId: "sk_1", sketchVersion: 1 },
      releases: true,
      checksLine: null,
    };
    const root = createRoot(container);
    await act(async () => {
      root.render(<CapstoneResume day={day} sessionId="ses_1" kind="compose" onContinue={() => {}} />);
      await flush();
      await flush();
    });
    const playBtn = () => container.querySelector<HTMLButtonElement>('[data-testid="resume-play"]');
    const barSpan = () => container.querySelector('[data-testid="resume-bar"]');
    expect(playBtn()?.textContent).toBe("Stop");
    expect(barSpan()?.textContent).toBe("Bar 1 of 4");

    // Coordinator takeover immediately stops playback and resets UI.
    const disposedBefore = disposeCalls;
    act(() => {
      coordinator.claim({ id: "editor-1", kind: "editor", stop: () => {} });
    });
    expect(disposeCalls).toBeGreaterThan(disposedBefore);
    expect(playBtn()?.textContent).toContain("Play My Intro");
    expect(barSpan()?.textContent).toBe("");
    expect(useShell.getState().nowPlaying).toBeNull();

    // Start manually again, then trigger panic stop (stopAllAudio) -> clears UI & disposes player.
    await act(async () => {
      playBtn()?.click();
      await flush();
      await flush();
    });
    expect(playBtn()?.textContent).toBe("Stop");
    act(() => {
      realOak.stopAllAudio();
    });
    expect(playBtn()?.textContent).toContain("Play My Intro");
    expect(barSpan()?.textContent).toBe("");
    expect(useShell.getState().nowPlaying).toBeNull();

    act(() => root.unmount());
  });
});
