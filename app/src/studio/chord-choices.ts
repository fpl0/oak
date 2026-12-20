import { type CodeLine, chainLinks, type KeySpec, labelledLines } from "@oak/content-kit";
import { type ChordId, chordNotes, chordOf, diatonicChords, pcOf, toCode, toLeadSheet } from "@oak/theory";
import { toneName } from "../lib/tone-name.ts";
import type { ViewEvent } from "../workbench/model.ts";

type MelodyNote = Pick<
  ViewEvent,
  "midi" | "track" | "bar" | "onset" | "end" | "gain" | "band" | "drum" | "chordSymbol"
>;

export function melodyAnchors(events: readonly MelodyNote[]) {
  const anchors: Record<number, number> = {};
  const durations: Record<number, number> = {};
  for (const e of events) {
    if (
      e.midi === null ||
      !Number.isInteger(e.midi) ||
      e.midi < 12 ||
      e.midi > 119 ||
      e.gain <= 0 ||
      e.band ||
      e.drum ||
      e.chordSymbol
    )
      continue;
    if (!/^(?:mel|lead|tune|vox|voice|horn|main|\$0)/i.test(e.track)) continue;
    const duration = e.end - e.onset;
    if (duration > (durations[e.bar] ?? 0)) {
      durations[e.bar] = duration;
      anchors[e.bar] = e.midi;
    }
  }
  return anchors;
}

/** Keep the actual first bass pitch. Avoid implying one inversion throughout
 * a moving bar, or naming a downbeat where the bass rests. */
export function bassStarts(events: readonly MelodyNote[]) {
  const starts: Record<number, { midi: number; onset: number; moving: boolean }> = {};
  for (const e of events) {
    if (
      !/^bass/i.test(e.track) ||
      e.midi === null ||
      !Number.isInteger(e.midi) ||
      e.midi < 12 ||
      e.midi > 119 ||
      e.gain <= 0 ||
      e.band ||
      e.drum ||
      e.chordSymbol
    )
      continue;
    const prev = starts[e.bar];
    if (!prev) {
      starts[e.bar] = { midi: e.midi, onset: e.onset, moving: false };
      continue;
    }
    prev.moving ||= prev.midi % 12 !== e.midi % 12;
    if (e.onset < prev.onset || (e.onset === prev.onset && e.midi < prev.midi)) {
      prev.midi = e.midi;
      prev.onset = e.onset;
    }
  }
  return starts;
}
export function chordOverBass(chord: ChordChoice, bass: number, palette: KeySpec) {
  const pitch = bass % 12;
  if (!chord.pitches[0] || pcOf(chord.pitches[0]) === pitch) return chord.label;
  const name = chord.pitches.find((p) => pcOf(p) === pitch) ?? toneName(bass, palette).replace(/\d+$/, "");
  return `${chord.label}/${name}`;
}

export interface ChordChoice {
  label: string;
  symbol: string;
  pitches: string[];
  group: string;
  shares: boolean;
}
const home: KeySpec = { tonic: "C", mode: "major" };
/** Two possible colours of the same melody note, never a correctness test.
 * Use natural minor's collection and include a raised leading note on V. */
export function chordChoices(key: KeySpec | null, midi?: number) {
  let palette = key ?? home;
  let chords: ChordId[];
  try {
    chords = diatonicChords(palette);
    if (chords.length !== 7) throw Error();
  } catch {
    palette = { tonic: palette.tonic, mode: /minor|blues/.test(palette.mode) ? "minor" : "major" };
    chords = diatonicChords(palette);
  }
  const fifth = chords[4];
  if (palette.mode === "minor" && fifth) chords.push(chordOf(fifth.root, "maj"));
  const choices: ChordChoice[] = chords.map((c) => {
    const pitches = chordNotes(c);
    // Keep roots in G2–F♯3 under an ordinary first melody around middle C.
    const bottom = c.rootPc >= 7 ? 36 + c.rootPc : 48 + c.rootPc;
    const notes = pitches.map((name) => bottom + ((pcOf(name) - c.rootPc + 12) % 12));
    return {
      label: toLeadSheet(c),
      symbol: toCode(c),
      pitches,
      group: `[${notes.map((n) => toneName(n, palette).toLowerCase()).join(",")}]`,
      shares: midi !== undefined && notes.some((n) => n % 12 === midi % 12),
    };
  });
  const shares = choices.filter((c) => c.shares);
  const a = shares[0] ?? choices[0];
  const b =
    shares.find((c) => c !== a && c === choices[5]) ??
    shares[1] ??
    choices.find((c) => c !== a && c === choices[4]) ??
    choices[1];
  return { palette, choices, a, b };
}

const simple = /^(\w+\s*:\s*)(note|chord)\s*\(\s*(["'])([^"'\\\n]+)\3\s*\)/;
/** Only split between whole bars. Nested chord groups and duration weights
 * inside a bar are kept byte for byte if a different bar is changed. */
function cells(raw: string) {
  const pattern = raw.trim();
  if (!pattern || /[{}|!?$]/.test(pattern)) return null;
  if (!/[<>]/.test(pattern)) return [pattern];
  if (!pattern.startsWith("<") || !pattern.endsWith(">")) return null;
  const items: string[] = [];
  let depth = 0,
    token = "";
  for (const c of pattern.slice(1, -1)) {
    if (c === "[") depth++;
    if (c === "]") depth--;
    if (depth < 0 || c === "<" || c === ">" || (!depth && /[*/@,_:%]/.test(c))) return null;
    if (depth === 0 && /\s/.test(c)) {
      if (token) items.push(token);
      token = "";
    } else token += c;
  }
  if (token) items.push(token);
  return items.length && depth === 0 ? items : null;
}
export interface ChordTarget {
  label: string;
  add: boolean;
  symbols: boolean;
  change(choice: ChordChoice): string;
}

function readLine(
  code: string,
  line: CodeLine,
  bars: number,
  index: number,
  choices?: readonly Pick<ChordChoice, "symbol">[],
): ChordTarget | null {
  const match = simple.exec(line.text);
  if (!match?.[4] || !match[3]) return null;
  const symbols = match[2] === "chord";
  const chain = chainLinks(line.text.slice(line.text.indexOf(":") + 1));
  if (!chain || chain[0]?.args !== match[3] + match[4] + match[3]) return null;
  if (symbols && !chain.some((c) => c.name === "voicing")) return null;
  if (
    chain
      .slice(1)
      .some(
        (c) =>
          ![
            "voicing",
            "dict",
            "gain",
            "sound",
            "s",
            "bank",
            "velocity",
            "lpf",
            "hpf",
            "room",
            "roomsize",
            "attack",
            "release",
            "sustain",
            "decay",
            "pan",
            "delay",
            "delaytime",
            "delayfeedback",
            "clip",
            "legato",
          ].includes(c.name),
      )
  )
    return null;
  if (symbols) {
    const dictLinks = chain.slice(1).filter((c) => c.name === "dict");
    for (const d of dictLinks) {
      const dm = /^(["'])([^"'\\\n]+)\1$/.exec(d.args);
      if (!dm?.[2]) return null;
    }
    const lastDict = dictLinks.at(-1);
    const dict = lastDict ? (/^(["'])([^"'\\\n]+)\1$/.exec(lastDict.args)?.[2] ?? null) : null;
    if (dict === "lefthand" || dict === "guidetones") return null;
    if (dict === "triads" && choices?.some((c) => c.symbol.endsWith("aug"))) return null;
  }
  const groups = cells(match[4]);
  if (!groups || groups.length > bars || bars % groups.length !== 0) return null;
  const start = line.from + match[0].indexOf(match[3]) + 1;
  const end = start + match[4].length;
  return {
    label: line.label,
    add: false,
    symbols,
    change(choice) {
      const value = symbols ? choice.symbol : choice.group;
      const next = Array.from({ length: bars }, (_, i) => (i === index ? value : groups[i % groups.length]));
      return `${code.slice(0, start)}<${next.join(" ")}>${code.slice(end)}`;
    },
  };
}

export function chordTargets(
  code: string,
  bars: number,
  bar: number,
  choices?: readonly Pick<ChordChoice, "symbol">[],
): ChordTarget[] {
  if (!Number.isInteger(bars) || bars < 1 || bars > 256 || !Number.isInteger(bar) || bar < 1 || bar > bars)
    return [];
  const lines = labelledLines(code);
  const index = bar - 1;
  const harmony = lines.filter(
    (l) => !l.muted && (/^(?:chord|comp|keys|harmony)/i.test(l.label) || /\bchord\s*\(/.test(l.text)),
  );
  if (harmony.length)
    return harmony.flatMap((line) => {
      if (lines.filter((l) => l.label === line.label).length > 1) return [];
      const read = readLine(code, line, bars, index, choices);
      return read ? [read] : [];
    });
  if (!lines.some((l) => !l.muted) && !/^(?:\s*(?:\/\/[^\n]*|set[cC]p[ms]\([^)]*\);?))*\s*$/.test(code))
    return [];
  return [
    {
      label: "chords",
      add: true,
      symbols: false,
      change(choice) {
        const groups = Array.from({ length: bars }, (_, i) => (i === index ? choice.group : "~"));
        const sep = code.length === 0 || code.endsWith("\n") ? "" : "\n";
        return `${code}${sep}chords: note("<${groups.join(" ")}>").s("rhodes").gain(.42)`;
      },
    },
  ];
}
