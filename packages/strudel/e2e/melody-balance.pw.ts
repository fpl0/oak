// A deliberately sparse start to an eight-bar melody. Measure where the line actually sounds,
// independent of the full-phrase loudness budget. Never boost or rewrite the learner's part.
import { expect, test } from "@playwright/test";
import { songBandOf } from "../../../app/src/song/model.ts";
import { snapshotBand } from "../../../app/src/song/surfaces-model.ts";
import { testTake } from "../../../app/src/song/test-song.ts";
import { U03_SONG as def } from "../../../content/unit-songs/U03.ts";
import { songBandToWire } from "../src/song-compose.ts";
import type { RenderInput } from "./songs-host.ts";

test("the Indie guitar leaves room for a sparse melody in Make and both released choruses", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/songs.html");
  await page.waitForFunction(() => window.__songs?.ready);
  const step = def.plan.find((p) => p.lesson === "U03.L11");
  if (step?.kind !== "take") throw new Error("Missing melody take");
  const flavour = "flavour.indie";
  const live = songBandOf(def, null, { flavour, live: step });
  const windowLevels = (input: RenderInput) =>
    page.evaluate(
      (input) =>
        window.__songs.windows(
          input,
          [
            [16, 19],
            [48, 51],
          ],
          {
            first: [16, 19],
            return: [48, 51],
          },
        ),
      input,
    );
  for (const sound of ["piano", "acgtr"]) {
    const code = `setcpm(88/4)
mel: n("<[2 4 1 ~] [3 ~ 5 ~] [0 ~ ~ ~] ~ ~ ~ ~ ~>").scale("C4:major").s("${sound}")`;
    const take = testTake(1, step.lesson, code, ["lead@chorus1", "lead@chorus2"], {
      bpm: def.bpm,
      labels: { mel: "lead" },
    });
    const album = snapshotBand({
      id: 1,
      unitId: def.unit,
      songId: def.id,
      songVersion: def.version,
      albumTrackId: null,
      albumVersion: 1,
      title: def.title,
      createdAt: take.createdAt,
      reviewBeforeRun: false,
      def,
      bpm: def.bpm,
      oakCode: def.code[flavour],
      flavour,
      takes: [{ ...take, takeId: take.id }],
    });
    const input = {
      song: songBandToWire(live),
      code,
      muted: [],
      leadBars: 1,
      raw: false,
      sampleRate: 44100,
    };
    const learner = await windowLevels({ ...input, mute: "oak" });
    const backing = await windowLevels({ ...input, mute: "learner" });
    const make = await windowLevels(input);
    const released = await windowLevels({ ...input, song: songBandToWire(album), code: "" });
    for (const x of [learner, backing, make, released]) {
      expect(x.missing).toEqual([]);
      expect(x.cps).toBeCloseTo(def.bpm / 240);
      expect(x.peakDb).toBeLessThan(-1);
    }
    for (const key of ["first", "return"]) {
      const phrase = (x: typeof make) => {
        const part = x.spans[key];
        if (!part || !Number.isFinite(part.lufs)) throw new Error("Missing melody window");
        return part.lufs;
      };
      expect
        .soft(phrase(learner), `${key} ${sound} relative to band`)
        .toBeGreaterThanOrEqual(phrase(backing) - 3);
      expect(Math.abs(phrase(make) - phrase(released))).toBeLessThan(0.3);
      expect(phrase(make)).toBeGreaterThan(phrase(backing));
    }
  }
});
