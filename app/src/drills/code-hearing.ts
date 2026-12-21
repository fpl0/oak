import type { Trial } from "@oak/api";
import { type AudioPlan, codeChoicePlan, trialAudio } from "@oak/drills";
import { noteToMidi } from "@oak/theory";

/** Use only printed names, sorted by pitch. Neither the order of the target
 * keys nor the correct register should be signalled by the reference cue. */
export function codeReference(trial: Trial<unknown>) {
  if (trial.family !== "fam.code.functions") return null;
  const options = trial.params.options;
  if (!Array.isArray(options)) return null;
  const names = new Map<number, string>();
  const add = (name: string) => {
    const midi = noteToMidi(name);
    if (midi !== null) names.set(midi, name);
  };
  for (const code of options) {
    if (typeof code !== "string") continue;
    if (trial.category === "root-notes") {
      const first = /chord\("<([A-G][#b]?)/.exec(code)?.[1];
      const octave = /\.rootNotes\((\d+)\)/.exec(code)?.[1];
      if (first && octave) add(first + octave);
    } else if (trial.category === "transpose" || trial.category === "arp") {
      const first = /note\("[<[]*([a-g][#bsf]*\d+)/i.exec(code)?.[1];
      if (first) add(first);
    } else {
      for (const m of code.matchAll(/([A-G][#b]*\d+):major/g)) if (m[1]) add(m[1]);
    }
  }
  if (!names.size) return null;
  const pitches = [...names.keys()].sort((a, b) => a - b);
  const voice = trial.events[0];
  const s = voice?.s ?? "piano";
  const plan: AudioPlan = {
    events: pitches.map((note, i) => ({
      at: i * 0.85,
      dur: 0.6,
      value: { s, note, gain: voice?.gain ?? 0.7, release: 0.06 },
    })),
    preload: [s],
    durationSec: (pitches.length - 1) * 0.85 + 0.7,
  };
  const labels = pitches.map((p) => names.get(p)).join(", then ");
  const label = `Hear ${labels}`;
  const flat = [...names.values()].some((name) => name.includes("b"))
    ? " The b after a letter means flat."
    : "";
  let guide: string;
  switch (trial.category) {
    case "scale":
    case "scale-patterned":
      guide = "In n, 0 plays the named home note and 7 plays it an octave higher.";
      if (trial.category === "scale-patterned")
        guide += " Angle brackets < > use one scale per bar. The four numbers repeat.";
      else guide += " The number after the letter sets the octave. The bar plays twice.";
      guide += flat;
      break;
    case "transpose":
      guide = "Hear the first note before the shift. How far above it does the tune start?";
      break;
    case "root-notes":
      guide = "Each chord lasts one bar. The number in rootNotes sets the octave of the bass.";
      break;
    case "arp":
      guide = "In arp, 0 picks the first note in the bracket, 1 the next and 2 the last.";
      break;
    case "add":
    case "add-seventh":
      guide =
        "The numbers inside add sound together as a chord. Listen for the bottom note and the notes above it.";
      break;
    case "scale-transpose":
      guide = "Each step of scaleTranspose moves every note one place up the scale.";
      break;
    case "mask":
      guide = "In mask, 1 lets the bar play and 0 silences it.";
      break;
    case "arrange":
      guide = "Each pair in arrange sets how many bars a pattern plays before moving to the next.";
      break;
    default:
      guide = trial.params.motif
        ? "A soft tick marks the start of each bar. Listen for where the first note falls and where the gaps go."
        : "Read the numbers backwards for each line ending in .rev().";
  }
  return { label, plan, guide };
}

function groupNotes(plan: AudioPlan, cps: number) {
  const groups: { at: number; notes: number[] }[] = [];
  for (const e of plan.events) {
    if (typeof e.value.note !== "number") continue;
    const at = Math.round(e.at * cps * 960);
    const prev = groups.at(-1);
    if (prev && prev.at === at) prev.notes.push(e.value.note);
    else groups.push({ at, notes: [e.value.note] });
  }
  return groups;
}

/** Find the first audible difference. A, B and their comparison all use the
 * generated instrument and timing. Keep rests and the original bar boundary. */
export function codeDifference(trial: Trial<unknown>, code: string | undefined) {
  if (trial.family !== "fam.code.functions" || !code) return null;
  const choice = codeChoicePlan(trial, code);
  if (!choice) return null;
  const sound = trialAudio(trial).stimulus;
  const picked = groupNotes(choice, trial.cps);
  const heard = groupNotes(sound, trial.cps);
  const maxLen = Math.max(picked.length, heard.length);
  let index = -1;
  for (let i = 0; i < maxLen; i++) {
    const p = picked[i];
    const h = heard[i];
    if (!p || !h || p.at !== h.at || p.notes.join() !== h.notes.join()) {
      index = i;
      break;
    }
  }
  if (index < 0) return null;
  const a = picked[index];
  const b = heard[index];
  const aBar = a ? Math.floor(a.at / 960) : Number.POSITIVE_INFINITY;
  const bBar = b ? Math.floor(b.at / 960) : Number.POSITIVE_INFINITY;
  const bar = Math.min(aBar, bBar);
  const n = heard.slice(0, index).filter((e) => Math.floor(e.at / 960) === bar).length + 1;
  let tip: string;
  if (!b || aBar < bBar) {
    tip = `In bar ${bar + 1}, your choice plays where the music is silent.`;
  } else if (!a || bBar < aBar) {
    tip = `In bar ${bar + 1}, your choice is silent where the music plays.`;
  } else if (a.at !== b.at) {
    tip = `In bar ${bar + 1}, note ${n} in your choice starts ${a.at < b.at ? "earlier" : "later"}. Listen for its distance from the tick.`;
  } else if (a.notes.length !== b.notes.length) {
    tip = `In bar ${bar + 1}, chord ${n} in your choice has ${a.notes.length} notes. Listen for ${b.notes.length} sounding together.`;
  } else {
    const j = a.notes.findIndex((m, i) => m !== b.notes[i]);
    const diff = Number(a.notes[j]) - Number(b.notes[j]);
    const dir = diff > 0 ? "higher" : "lower";
    const distance =
      Math.abs(diff) === 12
        ? "one octave"
        : Math.abs(diff) === 1
          ? "one half step"
          : Math.abs(diff) === 2
            ? "one whole step"
            : `${Math.abs(diff)} half steps`;
    const shifted = heard.every(
      (note, i) =>
        note.at === picked[i]?.at &&
        note.notes.length === 1 &&
        Number(picked[i]?.notes[0]) - Number(note.notes[0]) === diff,
    );
    if (shifted) tip = `Your choice plays the same pattern ${distance} ${dir} throughout.`;
    else if (trial.category === "scale-patterned")
      tip = `${bar ? "Bar 1 matches. " : ""}Your choice starts bar ${bar + 1} ${dir}. Compare the home notes for that bar.`;
    else if (a.notes.length > 1) {
      const voice =
        j === 0
          ? "bottom"
          : j === a.notes.length - 1
            ? "top"
            : a.notes.length === 3
              ? "middle"
              : (["bottom", "second", "third", "fourth", "fifth"][j] ?? `note ${j + 1}`);
      tip = `In bar ${bar + 1}, listen to chord ${n}. The ${voice} note in your choice is ${dir}.`;
    } else tip = `In bar ${bar + 1}, note ${n} in your choice is ${distance} ${dir}.`;
  }
  const isolate = (plan: AudioPlan): AudioPlan => ({
    ...plan,
    events: plan.events
      .filter((e) => Math.floor(e.at * trial.cps + 1e-8) === bar)
      .map((e) => ({ ...e, at: e.at - bar / trial.cps })),
    durationSec: 1 / trial.cps,
  });
  return { tip, bar: bar + 1, choice: isolate(choice), target: isolate(sound) };
}
