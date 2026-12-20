// The song player (player.ts) over a fake PatternPlayer that keeps a scheduler cycle and honours the A–B loop the way
// the real one does (`barPosition`: cycle c sounds bar fromBar + c mod bars): letting a section loop go plays on from
// where the loop was, and the shell's Now playing shows a song while it plays.
import { beforeEach, describe, expect, mock, test } from "bun:test";
import song from "../../../content/unit-songs/U09.ts";
import { songBandOf } from "./model.ts";
import { ReleaseReviewError } from "./release-error.ts";

let cycle = 0;
let latency = 0;
let loop: { fromBar: number; bars: number } | null = null;
let end: number | null = null;
let loadFrom = 0;
let mutedAtLoad: string[] = [];
let owner = "song";
const stopAll = mock(() => {});
const recorder = { recording: false };
const barAt = (c: number) => (loop ? loop.fromBar + (((c % loop.bars) + loop.bars) % loop.bars) : c);
const fake = {
  playing: false,
  muted: [] as string[],
  position: () => barAt(cycle),
  stop() {
    this.playing = false;
  },
  async load() {
    loadFrom = this.position();
    mutedAtLoad = this.muted;
    return { ok: true, tracks: ["band.oak.kick"] };
  },
  setEnd(value: number | null) {
    end = value;
  },
  setLoop(next: { fromBar: number; bars: number } | null) {
    loop = next;
  },
  setMutes({ muted }: { muted: ReadonlySet<string> }) {
    this.muted = [...muted];
  },
  async play() {
    this.playing = true;
  },
};
mock.module(new URL("../lib/oak.ts", import.meta.url).pathname, () => ({
  getOak: async () => ({
    unlock: async () => {},
    createPatternPlayer: () => fake,
    transport: { activeEditorId: "song", audibleCycle: () => cycle - latency },
    coordinator: { get: () => ({ activeId: owner }) },
    recorder,
    stopAll,
  }),
}));
let frame: (() => void) | null = null;
Object.assign(globalThis, {
  requestAnimationFrame: (cb: () => void) => {
    frame = cb;
    return 1;
  },
  cancelAnimationFrame: () => {
    frame = null;
  },
});
const tick = () => {
  const cb = frame;
  frame = null;
  cb?.();
};

const { playOnWindow, playSong, requestSong, setSongLoop, setSongMutes, songPlayState, stopSong } =
  await import("./player.ts");
const { useShell } = await import("../lib/shell-store.ts");
// Use a real 64-bar song. Mocking the composer here hides every other
// test's arrangement, including the saved-sketch path.
const band = songBandOf(song, null, { flavour: "flavour.pop" });

beforeEach(() => {
  stopSong();
  cycle = 0;
  latency = 0;
  loop = null;
  end = null;
  stopAll.mockClear();
  owner = "song";
  recorder.recording = false;
});

describe("letting a section loop go", () => {
  test("a loop started from the stop plays on after the section, never from the raw cycle", async () => {
    // The chorus, bars 17–24 (0-based 16–23) of a 64-bar song, looped from the stop.
    expect(await playSong("U01@now", band, { loop: { fromBar: 16, bars: 8 } })).toBe(true);
    cycle = 5.5;
    expect(fake.position()).toBe(21.5);
    setSongLoop("U01@now", null);
    expect(songPlayState().loop).toBeNull();
    expect(loop).toMatchObject({ untilBar: 48 });
    // The bar sounding goes on: 21.5 → 22 → 24 (the bar after the chorus), not bar 6.
    expect(fake.position()).toBe(21.5);
    cycle = 6;
    expect(fake.position()).toBe(22);
    cycle = 8;
    expect(fake.position()).toBe(24);
    tick();
    expect(songPlayState().bar).toBe(24);
    // It ends at the song's last bar: 40 cycles after bar 24.
    cycle = 47.9;
    tick();
    expect(songPlayState().phase).toBe("playing");
    cycle = 48;
    tick();
    expect(songPlayState().phase).toBe("idle");
    expect(stopAll).not.toHaveBeenCalled();
  });

  test("a loop set while the song plays through goes on from the bar it is sounding", async () => {
    await playSong("U01@now", band);
    cycle = 10;
    setSongLoop("U01@now", { fromBar: 16, bars: 8 });
    cycle = 13.25;
    const at = fake.position();
    expect(at).toBe(21.25);
    setSongLoop("U01@now", null);
    expect(fake.position()).toBe(at);
    cycle = 14;
    expect(fake.position()).toBe(22);
  });

  test("the window keeps the bar and never repeats before the song ends", () => {
    expect(playOnWindow(21.5, 5.5, 64)).toEqual({ fromBar: 16, bars: 49 });
    expect(playOnWindow(3, 3, 64)).toBeNull();
    expect(playOnWindow(2, 30, 64)?.fromBar).toBe(-28);
  });
});

describe("the shell's Now playing", () => {
  test("shows the song while it plays, with a Stop, and clears when it stops", async () => {
    await playSong("U06@now", band, { loop: { fromBar: 8, bars: 8 }, title: "My groove" });
    const np = useShell.getState().nowPlaying;
    // The plain title: the bar already says "Now playing".
    expect(np?.label).toBe("My groove");
    np?.stop();
    expect(songPlayState().phase).toBe("idle");
    expect(useShell.getState().nowPlaying).toBeNull();
    // Another source's Now playing stays when the song stops.
    useShell.getState().setNowPlaying({ label: "Tutor card: x", stop: () => {} });
    stopSong();
    expect(useShell.getState().nowPlaying?.label).toBe("Tutor card: x");
    useShell.getState().setNowPlaying(null);
  });
  test("a style preview names its style", async () => {
    await playSong("U06@style", band, { title: "Count me in", style: "Funk" });
    expect(useShell.getState().nowPlaying?.label).toBe("Count me in, in Funk");
    stopSong();
    expect(useShell.getState().nowPlaying).toBeNull();
  });
});

describe("comparing the same section across versions", () => {
  test("the playhead and Stop follow the audible bars, including the final one", async () => {
    latency = 0.1;
    await playSong("before", band, { loop: { fromBar: 16, bars: 8 } });
    cycle = 0.01;
    tick();
    expect(songPlayState().bar).toBe(16);
    cycle = 8.02;
    tick();
    expect(songPlayState().bar).toBe(23);
    cycle = 8.12;
    tick();
    expect(songPlayState().bar).toBe(16);
    setSongLoop("before", null);
    cycle = 56.03;
    tick();
    expect(songPlayState().bar).toBe(63);
    cycle = 56.12;
    tick();
    expect(songPlayState().phase).toBe("idle");
    expect(stopAll).not.toHaveBeenCalled();
  });

  test("interruption releases queued and sounding notes, but a natural ending rings out", async () => {
    await playSong("before", band);
    await playSong("after", band);
    expect(stopAll).toHaveBeenCalledTimes(1);
    stopSong("before");
    expect(stopAll).toHaveBeenCalledTimes(1);
    useShell.getState().nowPlaying?.stop();
    expect(stopAll).toHaveBeenCalledTimes(2);
    await playSong("once", band);
    expect(end).toBe(64);
    cycle = 64;
    tick();
    expect(stopAll).toHaveBeenCalledTimes(2);
    expect(songPlayState().phase).toBe("idle");
    expect(songPlayState().endedId).toBe("once");
  });

  test("endedId distinguishes natural completion (even after a backgrounded RAF gap) from manual stop and coordinator takeover", async () => {
    // Backgrounded tab: RAF never fires until cycle has already passed lengthBars from bar 0.
    await playSong("bg-natural", band);
    expect(songPlayState().endedId).toBeNull();
    expect(songPlayState().bar).toBe(0);
    cycle = 64.5;
    tick();
    expect(songPlayState().phase).toBe("idle");
    expect(songPlayState().endedId).toBe("bg-natural");

    // Manual stop clears endedId.
    await playSong("manual-stop", band);
    expect(songPlayState().endedId).toBeNull();
    stopSong("manual-stop");
    expect(songPlayState().phase).toBe("idle");
    expect(songPlayState().endedId).toBeNull();

    // Coordinator takeover (player.playing becomes false before lengthBars) leaves endedId null.
    await playSong("taken-over", band);
    fake.playing = false;
    tick();
    expect(songPlayState().phase).toBe("idle");
    expect(songPlayState().endedId).toBeNull();
  });

  test("a stale Stop leaves the new source or recording alone", async () => {
    await playSong("before", band);
    const previous = useShell.getState().nowPlaying;
    await playSong("after", band);
    previous?.stop();
    expect(songPlayState().id).toBe("after");
    stopAll.mockClear();
    owner = "new source";
    stopSong("after");
    owner = "song";
    await playSong("after", band);
    recorder.recording = true;
    stopSong("after");
    expect(stopAll).not.toHaveBeenCalled();
  });

  test("preload starts at the selected section and includes tracks muted on a previous version", async () => {
    await playSong("before", band, {
      loop: { fromBar: 32, bars: 4 },
      mutes: (tracks) => ({ muted: new Set(tracks), solo: null }),
    });
    expect(loadFrom).toBe(32);
    await playSong("after", band, { loop: { fromBar: 16, bars: 4 } });
    expect(loadFrom).toBe(16);
    expect(mutedAtLoad).toEqual([]);
    await playSong("once", band);
    expect(loadFrom).toBe(0);
  });

  test("a mute chosen before the tracks arrive belongs only to that version", async () => {
    const loading = playSong("before", band, { mutes: () => ({ muted: new Set(), solo: null }) });
    setSongMutes("before", (tracks) => ({ muted: new Set(tracks), solo: null }));
    setSongMutes("after", () => ({ muted: new Set(), solo: null }));
    expect(await loading).toBe(true);
    expect(fake.muted).toEqual(["band.oak.kick"]);
    expect(await playSong("after", band)).toBe(true);
    expect(fake.muted).toEqual([]);
  });

  test("an earlier play resolving late leaves the newer version sounding", async () => {
    let started!: () => void;
    let finish!: () => void;
    const playing = new Promise<void>((resolve) => {
      started = resolve;
    });
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const original = fake.play;
    fake.play = async () => {
      started();
      await pending;
    };
    const before = playSong("before", band);
    await playing;
    fake.play = original;
    expect(await playSong("after", band)).toBe(true);
    finish();
    expect(await before).toBe(false);
    expect(fake.playing).toBe(true);
    expect(songPlayState().id).toBe("after");
  });

  test("a new choice while loading takes precedence, including clearing a pending loop", async () => {
    const first = playSong("before", band, { loop: { fromBar: 4, bars: 8 } });
    const secondVerse = { fromBar: 20, bars: 8 };
    setSongLoop("before", secondVerse);
    expect(await first).toBe(true);
    expect(fake.position()).toBe(20);
    expect(songPlayState().bar).toBe(20);
    const other = playSong("after", band, { loop: secondVerse });
    setSongLoop("before", null);
    expect(await other).toBe(true);
    expect(fake.position()).toBe(20);
    const reset = playSong("before", band, { loop: secondVerse });
    setSongLoop("before", null);
    expect(await reset).toBe(true);
    expect(fake.position()).toBe(0);
    expect(songPlayState().loop).toBeNull();
  });
});

describe("a song still being read", () => {
  test("a Coda comparison cancels a pending demo and yields if another sound starts during load", async () => {
    const stop = mock(() => {});
    useShell.getState().setNowPlaying({ label: "Tool preview", stop });
    const comparison = playSong("before", band);
    expect(stop).toHaveBeenCalledTimes(1);
    const shell = useShell.getState();
    shell.nowPlaying?.stop();
    const next = { label: "Another sound", stop: () => {} };
    shell.setNowPlaying(next);
    expect(await comparison).toBe(false);
    expect(fake.playing).toBe(false);
    expect(useShell.getState().nowPlaying).toBe(next);
    shell.setNowPlaying(null);
  });

  function pending(title = "Early rain") {
    let finish!: () => void;
    const ready = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const cancel = requestSong("song:U01:now", async () => {
      await ready;
      return { title, band };
    });
    return { cancel, finish };
  }
  test("a second press, shell Stop or leaving during the read cancels the future start", async () => {
    for (const action of ["button", "shell", "leave"]) {
      const song = pending();
      expect(songPlayState()).toMatchObject({ id: "song:U01:now", phase: "loading" });
      if (action === "button") stopSong("song:U01:now");
      else if (action === "shell") useShell.getState().nowPlaying?.stop();
      else song.cancel();
      song.finish();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(songPlayState().phase).toBe("idle");
      expect(useShell.getState().nowPlaying).toBeNull();
      expect(fake.playing).toBe(false);
    }
  });

  test("an earlier request can't start over a newer release or clear its title", async () => {
    const earlier = pending();
    expect(await playSong("song:U01:release:2", band, { title: "Late rain" })).toBe(true);
    earlier.finish();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(songPlayState()).toMatchObject({ id: "song:U01:release:2", phase: "playing" });
    expect(useShell.getState().nowPlaying?.label).toBe("Late rain");
  });

  test("only the owner can cancel its load, and unmounting leaves a playing song alone", async () => {
    const first = pending();
    const next = pending("From a different page");
    first.cancel();
    first.finish();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(songPlayState().phase).toBe("loading");
    next.finish();
    await new Promise((resolve) => setTimeout(resolve, 0));
    next.cancel();
    expect(useShell.getState().nowPlaying?.label).toBe("From a different page");
    expect(fake.playing).toBe(true);
  });

  test("a rejected backup explains why the release is unavailable without starting playback", async () => {
    requestSong("rejected", async () => {
      throw new ReleaseReviewError();
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(songPlayState().error?.message).toContain("safety check");
    expect(useShell.getState().nowPlaying).toBeNull();
    expect(fake.playing).toBe(false);
  });

  test("a failed read removes its Stop and offers a retry", async () => {
    requestSong("bad", async () => {
      throw Error("not here");
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(useShell.getState().nowPlaying).toBeNull();
    expect(songPlayState()).toMatchObject({
      phase: "idle",
      error: { id: "bad", message: "The song did not load." },
    });
    expect(await playSong("bad", band)).toBe(true);
    expect(songPlayState().error).toBeNull();
  });

  test("a stale play() resolving while a newer song is still loading stops instead of leaking audio", async () => {
    let playStarted!: () => void;
    let playFinish!: () => void;
    const playing = new Promise<void>((resolve) => {
      playStarted = resolve;
    });
    const pendingPlay = new Promise<void>((resolve) => {
      playFinish = resolve;
    });
    const original = fake.play;
    fake.play = async () => {
      playStarted();
      await pendingPlay;
      fake.playing = true;
    };
    const first = playSong("before", band);
    await playing;
    fake.play = original;
    // Start a newer song whose read is still pending (phase === "loading", NOT "idle" and NOT "playing").
    const next = pending("Next song");
    expect(songPlayState().phase).toBe("loading");
    playFinish();
    expect(await first).toBe(false);
    expect(fake.playing).toBe(false);
    next.cancel();
    next.finish();
  });

  test("an error during play() stops the player so no audio leaks", async () => {
    const original = fake.play;
    fake.play = async () => {
      fake.playing = true;
      throw new Error("Audio device dropped");
    };
    try {
      expect(await playSong("broken", band)).toBe(false);
      expect(fake.playing).toBe(false);
      expect(songPlayState().error?.message).toBe("Audio device dropped");
    } finally {
      fake.play = original;
    }
  });
});
