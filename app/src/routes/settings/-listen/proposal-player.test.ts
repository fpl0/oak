import { afterEach, describe, expect, mock, test } from "bun:test";
import type { OakStrudel, PatternPlayer } from "@oak/strudel";

type Deferred<T> = { promise: Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void };
const defer = <T>(): Deferred<T> => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

let oakGate: () => Promise<OakStrudel> = async () => fakeOak();
const createdPlayers: FakePlayer[] = [];

class FakePlayer {
  playing = false;
  plays = 0;
  stops = 0;
  loadGate: Deferred<{ ok: true; diagnostics: [] }> | null = null;
  lastCode = "";
  load = async (code: string) => {
    this.lastCode = code;
    if (this.loadGate) return this.loadGate.promise;
    return { ok: true as const, diagnostics: [] };
  };
  setLoop = () => {};
  play = async () => {
    this.playing = true;
    this.plays++;
  };
  stop = () => {
    this.playing = false;
    this.stops++;
  };
  dispose = () => {
    this.playing = false;
  };
}

function fakeOak(): OakStrudel {
  return {
    createPatternPlayer: () => {
      const p = new FakePlayer();
      createdPlayers.push(p);
      return p as unknown as PatternPlayer;
    },
    coordinator: { subscribe: () => () => {} },
  } as unknown as OakStrudel;
}

mock.module(new URL("../../../lib/oak.ts", import.meta.url).pathname, () => ({
  getOak: () => oakGate(),
}));

const { disposeProposalPlayer, playSide, stopProposal, useProposalPlayer } = await import(
  "./proposal-player.ts"
);

const SOUND = {
  id: "prop-1",
  hash: "abc",
  before: 's("bd")',
  after: 's("sd")',
  bpm: 100,
  key: null,
  meter: "4/4" as const,
  bars: 2,
  loop: null,
  profile: "content" as const,
};

afterEach(() => {
  disposeProposalPlayer();
  createdPlayers.length = 0;
  oakGate = async () => fakeOak();
});

describe("proposal-player generation cancellation", () => {
  test("stopProposal during pending getOak prevents stale playback", async () => {
    const d = defer<OakStrudel>();
    oakGate = () => d.promise;
    const p = playSide(SOUND, "now", "Test proposal");
    stopProposal();
    d.resolve(fakeOak());
    await p;
    expect(createdPlayers).toHaveLength(0);
    expect(useProposalPlayer.getState().playing).toBeNull();
    expect(useProposalPlayer.getState().loading).toBeNull();
  });

  test("switching sides during pending load only plays the latest side", async () => {
    const oak = fakeOak();
    oakGate = async () => oak;
    const firstLoad = defer<{ ok: true; diagnostics: [] }>();
    const origCreate = oak.createPatternPlayer.bind(oak);
    oak.createPatternPlayer = () => {
      const p = origCreate();
      const fp = createdPlayers.at(-1);
      if (createdPlayers.length === 1 && fp) fp.loadGate = firstLoad;
      return p;
    };

    const pNow = playSide(SOUND, "now", "Test proposal");
    // Wait a tick so pNow has entered p.load
    await new Promise((r) => setTimeout(r, 0));
    const pProposed = playSide(SOUND, "proposed", "Test proposal");
    await pProposed;
    firstLoad.resolve({ ok: true, diagnostics: [] });
    await pNow;

    expect(createdPlayers[0]?.plays).toBe(0);
    expect(createdPlayers[1]?.plays).toBe(1);
    expect(useProposalPlayer.getState().playing).toEqual({ id: "prop-1", side: "proposed" });
  });
});
