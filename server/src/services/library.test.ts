import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { type Harness, harness } from "../testing/harness.ts";

/** Minimal valid PCM WAV header + 16 samples. */
function makeWav(sample = 1): Uint8Array {
  const dataBytes = 32;
  const buf = new ArrayBuffer(44 + dataBytes);
  const v = new DataView(buf);
  const w = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i));
  };
  w(0, "RIFF");
  v.setUint32(4, 36 + dataBytes, true);
  w(8, "WAVE");
  w(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 44100, true);
  v.setUint32(28, 44100 * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, "data");
  v.setUint32(40, dataBytes, true);
  for (let i = 0; i < dataBytes; i += 2) v.setInt16(44 + i, sample, true);
  return new Uint8Array(buf);
}

let h: Harness;
beforeEach(async () => {
  h = await harness({ now: "2026-11-11T12:00:00.000Z" });
});
afterEach(async () => {
  await h.close();
});

describe("LibraryService.uploadAudio", () => {
  test("initial write is atomic: an interrupted store.write leaves no partial file or DB row", () => {
    const { library, store } = h.server.deps.services;
    const wav = makeWav(7);
    const realWrite = store.write.bind(store);
    try {
      store.write = (path, data) => {
        realWrite(path, data.subarray(0, 12));
        throw new Error("disk interrupted");
      };
      expect(() => library.uploadAudio("take.wav", wav, "audio/wav")).toThrow("disk interrupted");
    } finally {
      store.write = realWrite;
    }
    expect(readdirSync(store.audioDir)).toEqual([]);
    expect(library.audioList()).toEqual([]);

    // A subsequent upload of the exact same bytes succeeds cleanly.
    const saved = library.uploadAudio("take.wav", wav, "audio/wav");
    expect(saved.originalName).toBe("take.wav");
    expect(library.audioList()).toHaveLength(1);
    expect(readdirSync(store.audioDir)).toEqual([`${saved.id}.wav`]);
  });

  test("handles a concurrent duplicate primary key insert gracefully by returning the winning row", () => {
    const { library, store } = h.server.deps.services;
    const audioRepo = h.server.deps.repos.audio;
    const wav = makeWav(42);
    const realInsert = audioRepo.insert.bind(audioRepo);
    let intercepted = false;
    audioRepo.insert = (row) => {
      if (!intercepted) {
        intercepted = true;
        // Simulate another request inserting the winning row right before our INSERT.
        realInsert({ ...row, originalName: "winner.wav" });
        const err = Object.assign(new Error("UNIQUE constraint failed: audio_files.id"), {
          code: "SQLITE_CONSTRAINT_PRIMARYKEY",
        });
        throw err;
      }
      return realInsert(row);
    };
    try {
      const result = library.uploadAudio("loser.wav", wav, "audio/wav");
      expect(result.originalName).toBe("winner.wav");
      expect(library.audioList()).toHaveLength(1);
      expect(readdirSync(store.audioDir)).toEqual([`${result.id}.wav`]);
    } finally {
      audioRepo.insert = realInsert;
    }
  });
});
