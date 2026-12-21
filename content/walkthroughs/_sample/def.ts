// Oak's sample walkthrough: a nine-second test video and three steps building a four-bar loop from Oak's own sounds.
// Oak wrote all of it, so nothing here is a creator's work. It exists for tests and e2e, which write its local files
// with ./fixture.ts (`writeSampleWalkthrough`); the hashes below are of exactly those bytes.
import { defineWalkthrough, type WalkthroughDef } from "@oak/content-kit";

const STEP_TOOLS_1 = ["tb.setcpm", "tb.label", "tb.s", "snd.drum.bd", "tb.mini.repeat"];
const STEP_TOOLS_2 = [...STEP_TOOLS_1, "snd.drum.hh", "tb.mini.rest", "tb.mini.seq", "snd.drum.sd"];
const STEP_TOOLS_3 = [
  ...STEP_TOOLS_2,
  "tb.note",
  "tb.mini.alt",
  "tb.note.names",
  "tb.s.pitched",
  "snd.plainbass",
];

export const SAMPLE_WALKTHROUGH: WalkthroughDef = defineWalkthrough({
  id: "wt.sample",
  title: "A four-bar loop (Oak's sample)",
  creator: "Oak",
  url: "https://example.com/oak-sample-walkthrough",
  uploadedOn: "2026-11-26",
  durationSec: 9,
  chapters: [
    { title: "The beat", startSec: 0 },
    { title: "The bass", startSec: 6 },
  ],
  helper: null,
  sampleMaps: [],
  newNames: [],
  files: [
    {
      path: "video.mp4",
      source: "oak:server/src/testing/fixtures/wt-sample.mp4",
      bytes: 58261,
      sha256: "98ce2eb8fb12bdf3ffb6c96776c475876acbbaa7f57354c95ff9d2d7fcc9c025",
      kind: "video",
      backup: false,
    },
    {
      path: "steps/01.strudel",
      source: "oak:sample",
      bytes: 31,
      sha256: "f90e5e68f62670440f7b6255e8965786c93518ac293421e9cf3444b3fb251d28",
      kind: "step",
      backup: true,
    },
    {
      path: "steps/02.strudel",
      source: "oak:sample",
      bytes: 69,
      sha256: "194f7454a3a8359e43b548e33719005599d6873dc289cb03525a066a3d8ffad1",
      kind: "step",
      backup: true,
    },
    {
      path: "steps/03.strudel",
      source: "oak:sample",
      bytes: 112,
      sha256: "9bc884c548dfd870425b3e0dc413d240bf20ba39a8482e7ae2eefa7eced31b62",
      kind: "step",
      backup: true,
    },
  ],
  steps: [
    {
      n: 1,
      title: "A kick on every beat",
      chapter: 0,
      fromSec: 0,
      toSec: 3,
      note: "The loop starts with the pulse alone: four kicks to the bar at 120 BPM. Write `drums:` with `bd*4`, so every beat has a kick and nothing else plays.",
      file: "steps/01.strudel",
      sha256: "f90e5e68f62670440f7b6255e8965786c93518ac293421e9cf3444b3fb251d28",
      toolsUsed: STEP_TOOLS_1,
      uncatalogued: [],
    },
    {
      n: 2,
      title: "Hats and a backbeat",
      chapter: 0,
      fromSec: 3,
      toSec: 6,
      note: "Eight closed hats fill the space between the kicks, and a snare on beats 2 and 4 gives the beat its backbeat. Add `hats:` with `hh*8`, then `snare:` with `~ sd ~ sd`. Keep the kick as it is.",
      file: "steps/02.strudel",
      sha256: "194f7454a3a8359e43b548e33719005599d6873dc289cb03525a066a3d8ffad1",
      toolsUsed: STEP_TOOLS_2,
      uncatalogued: [],
    },
    {
      n: 3,
      title: "A bass line over four bars",
      chapter: 1,
      fromSec: 6,
      toSec: 9,
      note: 'One bass note per bar turns the beat into a four-bar loop: C, A, F, G, then round again. Add `bass:` with `note("<c2 a1 f1 g1>")` on Oak\'s plain bass. The angle brackets play one note per bar.',
      file: "steps/03.strudel",
      sha256: "9bc884c548dfd870425b3e0dc413d240bf20ba39a8482e7ae2eefa7eced31b62",
      toolsUsed: STEP_TOOLS_3,
      uncatalogued: [],
    },
  ],
  unit: "U02",
});
