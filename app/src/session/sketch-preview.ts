// Today and the return recap hear the same saved version. Neither writes a sketch nor grades one.
import {
  type SketchVersion,
  stepSectionIds,
  type TakeStep,
  type UnitSongDef,
  type UnitSongTake,
} from "@oak/api";
import type { BandSetup } from "@oak/strudel";
import { songLengthBars } from "@oak/strudel/song-compose";
import { barSeconds, tempoOfCode } from "@oak/theory";
import { type ExportBandContext, statedBars, versionBandOf } from "../capstone/export.ts";
import { MAX_CAPSTONE_BARS } from "../capstone/piece.ts";
import { bandMutesOf, songBandSetupOf } from "../lesson/band.ts";
import { songChipLabel, todayLoopOf } from "../lesson/song-make.ts";
import { phraseLength, pickupStart } from "../lib/pickup.ts";
import { songBandOf } from "../song/model.ts";
import { listeningSections } from "../song/take-parts.ts";
import { playbackLint } from "./playback.ts";

interface PreviewContext {
  recap: boolean;
  studioBars?: number;
  band?: ExportBandContext;
  song?: { def: UnitSongDef; step: TakeStep; takes: readonly UnitSongTake[] };
}

export function previewRange(fromBar: number, bars: number, length: number, pickup = false): string {
  if (fromBar === 0 && pickup && bars !== length)
    return bars === 1 ? "Pickup" : bars === 2 ? "Pickup + bar 1" : `Pickup + bars 1–${bars - 1}`;
  if (fromBar === 0 && bars === length) return phraseLength(bars, pickup);
  return bars === 1 ? `Bar ${fromBar + 1}` : `Bars ${fromBar + 1}–${fromBar + bars}`;
}

/** In saved sketches the transport shows the original part names ("Kick (Oak)",
 * "Bass (yours)") without exposing the internal unit, lesson and track identifiers. */
export function savedSongTrackLabel(track: string) {
  return songChipLabel(track, { partName: () => null, lessonTitle: () => null });
}

export function previewOfSketch(v: SketchVersion, ctx: PreviewContext) {
  if (v.flags.reviewBeforeRun) return { kind: "review" } as const;
  if (!v.code.trim()) return { kind: "empty" } as const;
  const stored = v.band;
  let band: BandSetup | null = null;
  let fromBar = 0;
  let length: number;
  let bars: number;
  const sketchLength = () => {
    const saved = statedBars(v.code) ?? ctx.studioBars ?? v.analysis?.bars ?? 4;
    return Number.isInteger(saved) && saved > 0 ? Math.min(MAX_CAPSTONE_BARS, saved) : 4;
  };
  if (stored?.song) {
    // Rebuild only the takes the Make heard, in their saved order. Including the take
    // created by this very save (or a later edit) could double or replace its part.
    if (!ctx.song || ctx.song.def.unit !== stored.song.unitId) return { kind: "missing" } as const;
    const { def, step } = ctx.song;
    if (v.meter && v.meter !== def.meter) return { kind: "missing" } as const;
    const byId = new Map(ctx.song.takes.map((t) => [t.id, t]));
    const takes: UnitSongTake[] = [];
    for (const id of stored.song.takeIds) {
      const t = byId.get(id);
      if (!t?.code.trim()) return { kind: "missing" } as const;
      if (t.reviewBeforeRun) return { kind: "review" } as const;
      takes.push(t);
    }
    const sections = listeningSections(def, stepSectionIds(def, step), v.code);
    if (sections.length) {
      const flavour = stored.flavour;
      const song = songBandOf(def, { flavour, takes }, { flavour, live: step });
      band = songBandSetupOf(null, song);
      // Start on the learner’s passage even if the song has a long intro before it.
      const passage = todayLoopOf(def, { sections });
      fromBar = passage?.from ?? 0;
      length = songLengthBars(def);
      bars = passage?.bars ?? length;
    } else {
      // A partial Make can name only sections outside its slot. Playing the
      // song would hide the entire sketch behind the previous arrangement.
      length = sketchLength();
      bars = length;
    }
  } else {
    if (stored) {
      if (!ctx.band?.bands.some((b) => b.id === stored.bandId)) return { kind: "missing" } as const;
      // A fully muted accompaniment is intentionally silent.
      band = versionBandOf(stored, v.key, ctx.band);
    }
    length = sketchLength();
    bars = length;
  }
  const meter = v.meter ?? band?.song?.def.meter ?? "4/4";
  const bpm = tempoOfCode(v.code, meter) ?? v.bpm ?? band?.song?.bpm ?? v.analysis?.bpm ?? 90;
  if (band?.song) band.song.bpm = bpm;
  const start = v.meter && !band?.song ? pickupStart(v.meter, v.analysis?.pickup) : 0;
  // A return card has 30 seconds. End at the last complete bar that fits.
  if (ctx.recap) bars = Math.min(bars, Math.max(1, Math.floor(30 / barSeconds(bpm, meter) + start + 1e-9)));
  return {
    kind: "ready",
    bars,
    fromBar,
    // A copy in Studio has no capstone brief to choose the Band's roles. Keep exactly
    // the roles that sounded, even when the learner supplied the drums or bass.
    savedBand:
      stored && !stored.song && ctx.band?.capstone
        ? { ...stored, mutes: bandMutesOf(band ?? { tracks: [] }) }
        : stored?.song && !band
          ? null
          : stored,
    draft: {
      code: v.code,
      lint: playbackLint({ meter, key: v.key }),
      lessonCtx: {
        key: v.key,
        meter,
        defaultBpm: bpm,
        loopBars: length,
        ...(start && { pickupStart: start }),
      },
      band,
    },
  } as const;
}
