import { chainLinks, type KeySpec, labelledLines, type NEvent } from "@oak/content-kit";
import { toneName } from "../lib/tone-name.ts";
import { primaryRanges } from "./code-roles.ts";

/** Expand the actual pitches the learner heard. The range of every chord atom
 * must be known, even after a rest or inside a nested split beat. Skip guesses
 * about generated patterns, changing voicings or transformations of pitch. */
export function handChords(code: string, notes: readonly NEvent[], key: KeySpec | null) {
  const pitched = notes.filter((e) => e.pitchSource === "voicing");
  const names = new Set(pitched.map((e) => e.track));
  if (names.size !== 1) return null;
  const lines = labelledLines(code).filter((l) => !l.muted && names.has(l.label));
  const line = lines[0];
  if (!line || lines.length !== 1) return null;
  const links = chainLinks(line.text.slice(line.text.indexOf(":") + 1));
  if (links?.[0]?.name !== "chord" || links[1]?.name !== "voicing" || links[1].args !== "") return null;
  const keep = new Set([
    "s",
    "sound",
    "gain",
    "velocity",
    "pan",
    "bank",
    "lpf",
    "hpf",
    "room",
    "roomsize",
    "attack",
    "release",
    "sustain",
    "decay",
    "delay",
    "delaytime",
    "delayfeedback",
    "clip",
    "legato",
  ]);
  if (links.slice(2).some((link) => !keep.has(link.name))) return null;
  const header = /^(\w+\s*:\s*)chord\s*\(\s*("(?:[^"\\]*)"|'(?:[^'\\]*)')\s*\)\s*\.\s*voicing\s*\(\s*\)/.exec(
    line.text,
  );
  if (!header?.[1] || !header[2] || header[2] !== links[0].args) return null;
  const from = line.from + header[0].indexOf(header[2]) + 1;
  const pattern = header[2].slice(1, -1);
  const atoms = new Map<number, { end: number; groups: Map<string, number[]> }>();
  for (const e of pitched) {
    const ranges = primaryRanges(code, e.locs, true);
    const r = ranges[0];
    if (
      ranges.length !== 1 ||
      !r ||
      r.from < from ||
      r.to > from + pattern.length ||
      r.from >= r.to ||
      e.midi === null ||
      !Number.isInteger(e.midi) ||
      e.midi < 12 ||
      e.midi > 119 ||
      e.cents
    )
      return null;
    const atom = atoms.get(r.from) ?? { end: r.to, groups: new Map<string, number[]>() };
    if (atom.end !== r.to) return null;
    const at = e.onset.join("/");
    const group = atom.groups.get(at) ?? [];
    group.push(e.midi);
    atom.groups.set(at, group);
    atoms.set(r.from, atom);
  }
  let expanded = "",
    index = 0;
  let widest = 0;
  for (const [pos, atom] of [...atoms].sort(([a], [b]) => a - b)) {
    const gap = pattern.slice(index, pos - from);
    if (pos - from < index || /[^\s<>[\]~,_!@\d.*/]/.test(gap)) return null;
    const groups = [...atom.groups.values()].map((ns) => ns.sort((a, b) => a - b));
    const first = groups[0];
    if (!first || first.length !== new Set(first).size || groups.some((ns) => ns.join() !== first.join()))
      return null;
    const pitches = first.map((n) => toneName(n, key).toLowerCase()).join(",");
    expanded += `${gap}[${pitches}]`;
    widest = Math.max(widest, first.length);
    index = atom.end - from;
  }
  const tail = pattern.slice(index);
  if (!widest || /[^\s<>[\]~,_!@\d.*/]/.test(tail)) return null;
  const start = line.from + header[1].length;
  const text = `note("${expanded}${tail}")`;
  return {
    label: line.label,
    widest,
    code: code.slice(0, start) + text + code.slice(line.from + header[0].length),
  };
}

/** Re-evaluate the edited take before offering it. Note spelling and chord
 * annotations change, but pitch, onset, duration, sound and effects must agree. */
export function samePlayedNotes(a: readonly NEvent[], b: readonly NEvent[]) {
  const shape = (es: readonly NEvent[]) =>
    es
      .map((e) =>
        JSON.stringify([
          e.track,
          e.onset,
          e.clipDur ?? e.dur,
          e.midi,
          e.cents ?? 0,
          e.s,
          e.bank,
          e.sampleN,
          e.gain,
          e.controls,
        ]),
      )
      .sort();
  if (a.length !== b.length) return false;
  const right = shape(b);
  return shape(a).every((item, i) => item === right[i]);
}
