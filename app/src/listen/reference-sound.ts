import { chainLinks } from "@oak/content-kit";
import type { AudioPlan } from "@oak/drills";
import type { OakStrudel } from "@oak/strudel";

/** Only pitched instruments the writing starters use. An unrecognised voice
 * or a drum can load successfully without sounding the requested pitch. */
export const keySounds = {
  piano: "Piano",
  rhodes: "Electric piano",
  cleangtr: "Clean guitar",
  acgtr: "Acoustic guitar",
  crunch: "Crunch guitar",
  ebass: "Electric bass",
  fingerbass: "Finger bass",
  horns: "Brass",
  tenor: "Tenor sax",
  vibes: "Vibraphone",
  marimba: "Marimba",
  triangle: "Triangle",
  sawtooth: "Sawtooth",
};
type KeySound = keyof typeof keySounds;

// Keep the sample's attack and decay. Fit its release inside each note and let the
// next pitch fade a previous quick tap without touching the recording underneath.
const articulation = { release: 0.08, cut: "oak:reference-keys" };

/** The visible starter supplies a timbre only. Never inspect a hidden part,
 * evaluate a draft or inherit its pitch changes, effects or volume. */
export function partSound(starter: string): KeySound | null {
  const links = chainLinks(starter.trim().replace(/^[a-zA-Z_$][\w$]*\s*:\s*/, ""));
  if (!links?.some(({ name }) => name === "note" || name === "scale")) return null;
  if (links.some(({ name }) => name === "bank")) return null;
  const voices = links.filter(({ name }) => name === "s" || name === "sound");
  if (voices.length !== 1) return null;
  const sound = /^(['"`])([a-z]+)\1$/.exec(voices[0]?.args ?? "")?.[2];
  return sound && sound !== "piano" && Object.hasOwn(keySounds, sound) ? (sound as KeySound) : null;
}

/** Audition one pitch or a learner-chosen pair independently of the song's transport.
 * A missing file is reported by preload even when its promise resolves. */
export async function playReference(
  oak: Pick<OakStrudel, "unlock" | "preload" | "playNote">,
  midi: number,
  requested: KeySound,
  current: () => boolean,
  pair?: { from: number; play(plan: AudioPlan): void },
): Promise<KeySound | null> {
  if (!current()) return null;
  if (!(await oak.unlock())) throw Error("Audio is asleep");
  const notes = pair ? [pair.from, midi] : [midi];
  const choices: KeySound[] = requested === "piano" ? ["piano"] : [requested, "piano"];
  for (const s of choices) {
    if (!current()) return null;
    try {
      const { missing } = await oak.preload({ sounds: [{ s, notes }] });
      if (!current()) return null;
      if (missing.length) continue;
      const gain = s === "sawtooth" ? 0.18 : s === "triangle" ? 0.27 : 0.62;
      if (pair) {
        pair.play({
          events: notes.map((note, index) => ({
            at: index * 0.56,
            dur: 0.46 - articulation.release,
            value: { s, note, gain, ...articulation },
          })),
          preload: [],
          durationSec: 1.02,
        });
      } else oak.playNote({ s, note: midi, dur: 0.65 - articulation.release, gain, ...articulation });
      return s;
    } catch {
      // Try the same pitch on piano if this voice could not start.
    }
  }
  throw Error("Could not play the reference key");
}
