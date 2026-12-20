import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import J5 from "../../../content/unit-songs/J5.ts";
import U06 from "../../../content/unit-songs/U06.ts";
import U11 from "../../../content/unit-songs/U11.ts";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const fakePlayer = {
  playing: false,
  position: () => 0,
  stop() {
    this.playing = false;
  },
  load: async () => ({ ok: true, tracks: ["band.oak.kick"] }),
  setEnd: () => {},
  setLoop: () => {},
  setMutes: () => {},
  play: async () => {
    fakePlayer.playing = true;
  },
};

mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: undefined, isPending: false, isError: false }),
}));
mock.module(new URL("../lib/oak.ts", import.meta.url).pathname, () => ({
  getOak: async () => ({
    unlock: async () => true,
    createPatternPlayer: () => fakePlayer,
    transport: { activeEditorId: "song", audibleCycle: () => 0 },
    coordinator: { get: () => ({ activeId: "song" }) },
    recorder: { recording: false },
    stopAll: () => {},
  }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { apiKey } = await import("../lib/queries.ts");
const { useShell } = await import("../lib/shell-store.ts");
const { stopSong } = await import("./player.ts");
const { SongCard, songCardCue } = await import("./SongCard.tsx");
const { TEST_SONG, testDetail } = await import("./test-song.ts");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  stopSong();
  useShell.getState().setNowPlaying(null);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    stopSong();
    root.unmount();
  });
  container.remove();
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

test("SongCard passes the learner's renamed song title to NowPlaying", async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(
    apiKey("songs.get", { params: { unitId: "U01" } }),
    testDetail([], { title: "Midnight Groove" }),
  );
  qc.setQueryData(apiKey("terms.introduced"), { items: [] });

  act(() => {
    root.render(
      <QueryClientProvider client={qc}>
        <SongCard lessonId="U01.L02" song={TEST_SONG} />
      </QueryClientProvider>,
    );
  });

  const play = container.querySelector<HTMLButtonElement>('[data-testid="song-card-play"]');
  expect(play).not.toBeNull();
  await act(async () => {
    play?.click();
    await new Promise((r) => setTimeout(r, 0));
  });

  expect(useShell.getState().nowPlaying?.label).toBe("Midnight Groove");
});

function planStep(song: typeof J5 | typeof TEST_SONG, lessonId: string) {
  const found = song.plan.find((p) => p.lesson === lessonId);
  if (!found) throw new Error(`Missing plan step ${lessonId}`);
  return found;
}

test("SongCard shows a compact key/tempo cue when Step 1 or today's Make differs from the song", () => {
  const j5L01 = planStep(J5, "J5.L01");
  const j5L02 = planStep(J5, "J5.L02");
  const j5L03 = planStep(J5, "J5.L03");
  const u06L02 = planStep(U06, "U06.L02");
  const u11L06 = planStep(U11, "U11.L06");

  expect(songCardCue(J5, j5L01, 72, { tonic: "C", mode: "major" }, 92)).toBe(
    "Song in F major · 72 BPM — Make in B♭ major",
  );
  expect(songCardCue(J5, j5L02, 72, { tonic: "C", mode: "major" }, 92)).toBe(
    "Song in F major · 72 BPM — built in the Make step",
  );
  expect(songCardCue(J5, j5L03, 72, { tonic: "C", mode: "major" }, 92)).toBe(
    "Song in F major · 72 BPM — Make in G major",
  );
  expect(songCardCue(U06, u06L02, 92, { tonic: "C", mode: "major" }, 90)).toBe(
    "Song in C major · 92 BPM — Make in G major",
  );
  expect(songCardCue(U11, u11L06, 100, { tonic: "C", mode: "blues" }, 104)).toBe(
    "Song in C blues · 100 BPM — Make in G blues",
  );
  // Same key and tempo with no section override: no cue needed.
  const u01L02 = planStep(TEST_SONG, "U01.L02");
  expect(songCardCue(TEST_SONG, u01L02, TEST_SONG.bpm, TEST_SONG.key, TEST_SONG.bpm)).toBeNull();

  // Rendered inside SongCard:
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(
    apiKey("songs.get", { params: { unitId: "J5" } }),
    testDetail([], { unitId: "J5", title: "Home by another door" }),
  );
  qc.setQueryData(apiKey("terms.introduced"), { items: [] });
  act(() => {
    root.render(
      <QueryClientProvider client={qc}>
        <SongCard lessonId="J5.L02" song={J5} stepKey={{ tonic: "C", mode: "major" }} stepBpm={96} />
      </QueryClientProvider>,
    );
  });
  expect(container.querySelector('[data-testid="song-card-cue"]')?.textContent).toBe(
    "Song in F major · 72 BPM — built in the Make step",
  );
});
