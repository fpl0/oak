import { expect, test } from "bun:test";
import type { TranscriptionDetail } from "@oak/api";
import { comparisonTakes } from "./takes.ts";

const reading = { meter: "4/4", key: { tonic: "C", mode: "major" }, bpm: 96 };
const project = () =>
  ({
    id: "my-project",
    player: "audio",
    sourceKind: "own-audio",
    audioId: "wav",
    ...reading,
    bpm: 104,
    versions: Array.from({ length: 5 }, (_, i) => ({
      transcriptionId: i === 4 ? "other" : "my-project",
      version: i + 1,
      code: `melody: note("c${i + 2}")`,
      ...(i === 3 && { reviewBeforeRun: true }),
    })),
    settings: { firstCheck: { ...reading, afterVersion: 1, parts: { melody: { ...reading, version: 1 } } } },
  }) as TranscriptionDetail;

test("keep the first reading, then the latest local takes in reverse order, never imports or other recordings", () => {
  const p = project();
  const takes = comparisonTakes(p, "melody");
  expect(takes.map((t) => [t.id, t.version.version, t.basis.bpm])).toEqual([
    ["original", 1, 96],
    ["saved-3", 3, 104],
    ["saved-2", 2, 104],
  ]);
  expect(comparisonTakes({ ...p, audioId: null }, "melody")).toEqual([]);
  expect(comparisonTakes({ ...p, player: "pattern" }, "melody")).toEqual([]);
});

test("even identical text can have a separate first part reading under another key or count", () => {
  const p = project();
  const first = p.settings?.firstCheck;
  if (!first?.parts?.melody) throw Error("missing reading");
  first.parts.melody.key = { tonic: "D", mode: "major" };
  expect(comparisonTakes(p, "melody").map((t) => [t.id, t.basis.key?.tonic])).toEqual([
    ["part", "D"],
    ["original", "C"],
    ["saved-3", "C"],
    ["saved-2", "C"],
  ]);
  first.parts.melody.version = 2;
  expect(comparisonTakes(p, "melody").map((t) => t.id)).toEqual(["part", "original", "saved-3"]);
  expect(comparisonTakes(p, "bass").map((t) => t.id)).toEqual(["original", "saved-3", "saved-2"]);
});
