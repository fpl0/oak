import type { NEvent } from "@oak/content-kit";
import type { Normalized } from "../types.ts";
import { normalizedFromEvents } from "./tracks.ts";

// Oak's piano and pitched sample aliases use Superdough's sampler. Its
// playback rate shifts pitch, unlike a synth oscillator or a GM soundfont.
const samples = new Set([
  "piano",
  "rhodes",
  "upright",
  "ebass",
  "fingerbass",
  "organ",
  "jazzgtr",
  "cleangtr",
  "strings",
  "trumpet",
  "tenor",
  "vibes",
  "mutetpt",
  "marimba",
  "kalimba",
  "glockenspiel",
  "plainbass",
  "plainkeys",
  "plainlead",
]);

const unpitched = new Set(["white", "pink", "brown", "crackle", "speech", "fall", "drone", "tape", "vinyl"]);

/** Only sampled instruments change pitch or fall silent with playback speed.
 * The synthesised bass drum uses an oscillator despite its percussion role. */
export function samplePlaybackRate(e: Pick<NEvent, "s" | "drum" | "controls">): number {
  const sound = e.s?.toLowerCase().replace(/^src_/, "") ?? "";
  const sampler = e.drum ? sound !== "sbd" : samples.has(sound) || ["drone", "tape", "vinyl"].includes(sound);
  return sampler ? Math.abs(Number(e.controls?.speed ?? 1)) : 1;
}

/** What a named note produces after sample-rate changes. Noise and unpitched
 * effects have no target note. A sample with zero playback speed does not play. */
export function instrumentMidi(e: NEvent): number | null {
  const sound = e.s?.toLowerCase() ?? "";
  if (e.drum || e.midi === null || unpitched.has(sound)) return null;
  const speed = samplePlaybackRate(e);
  if (!speed || !Number.isFinite(speed)) return null;
  return e.midi + (e.cents ?? 0) / 100 + 12 * Math.log2(speed);
}

/** Grade what the listener hears, preserving the original event IDs for editor links.
 * Noise and drums still contribute rhythm. A stopped sample does not make an attack.
 * Leave the source notation untouched for the rest of the editor. */
export function soundingNotes(n: Normalized): Normalized {
  const events: NEvent[] = [];
  let changed = false;
  for (const e of n.all) {
    const speed = samplePlaybackRate(e);
    if (!speed || !Number.isFinite(speed)) {
      changed = true;
      continue;
    }
    const heard = instrumentMidi(e);
    if (speed === 1 && (heard !== null || (e.midi === null && !e.chordSymbol))) {
      events.push(e);
      continue;
    }
    const midi = heard === null ? null : Math.round(heard);
    const note = { ...e, midi };
    delete note.written;
    delete note.cents;
    if (midi === null || e.midi === null || (midi - e.midi) % 12 !== 0) delete note.chordSymbol;
    if (heard !== null && midi !== null && heard !== midi) note.cents = Math.round((heard - midi) * 100);
    if (speed !== 1 && note.controls) {
      note.controls = { ...note.controls };
      delete note.controls.speed;
    }
    events.push(note);
    changed = true;
  }
  if (!changed) return n;
  const result = normalizedFromEvents([...events, ...n.band], n);
  for (const track of Object.keys(n.byTrack)) result.byTrack[track] ??= [];
  return result;
}
