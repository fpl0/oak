// Ladder L8 and CF-T (contracts §2.9, §6.6 CF-T; content/specs/CF.md; wave6.md §5.4): a full arrangement of a
// public-domain standard, taken down in four stages that open in order — the form map (correct), the bass (0.90),
// the changes (0.85 of the bars, at seventh depth), the melody (0.90) — the three code stages one section at a
// time. What the learner is given (never the form), the stage strip, each section's state, the draft skeleton
// written from a passed form map (one const per distinct section and track, one arrange() per track), the chord
// chart of one section in that code, and a check's verdict. Pure, so every rule is unit-tested; the capstone's
// CF-T workspace uses the same pieces.

import type { LadderSubmitResult } from "@oak/api";
import type { KeySpec } from "@oak/content-kit";
import { scaleName } from "@oak/pitch";
import { METERS, tempoLine } from "@oak/theory";
import { type Node, parse } from "acorn";
import { chartCells, chartLine } from "./chart-expression.ts";
import {
  type FormMap,
  type FormSection,
  formComment,
  normalizeFormMap,
  sectionsOf,
  withFormComment,
} from "./form-map.ts";
import { checkLines, keyMismatchText } from "./ladder.ts";
import { keyText, pickupChip, pickupText, type SongGiven, type SpanStatus, songTitleText } from "./song.ts";

export const STANDARD_STAGES = ["form", "bass", "changes", "melody"] as const;
export type StandardStage = (typeof STANDARD_STAGES)[number];
export type StandardCodeStage = Exclude<StandardStage, "form">;

export const isStandardLevel = (level: number | null | undefined): level is 8 => level === 8;

/** Pass marks (contracts §6.6 CF-T; `STANDARD_LADDER_PASS` of @oak/grader, pinned equal in the test). */
export const STANDARD_PASS: Readonly<Record<StandardStage, number>> = {
  form: 1,
  bass: 0.9,
  changes: 0.85,
  melody: 0.9,
};

export const STANDARD_STAGE_LABEL: Record<StandardStage, string> = {
  form: "Form",
  bass: "Bass",
  changes: "Changes",
  melody: "Melody",
};
export const STANDARD_STAGE_TASK: Record<StandardStage, string> = {
  form: "Hear the whole tune. Cut the bars where a new section starts and name each section: the same letter for music that comes back.",
  bass: "Write the bass of each different section once. There are two notes per bar, the root first. Keep the direction of each jump and the length of each note. You can move the whole section by an octave.",
  changes:
    "Each bar's chord over the bass you found, with its quality: a plain triad where the song plays a seventh chord does not count. Listen for a dominant 7th that leans on the next chord.",
  melody:
    "Write one section at a time. Use note names for notes outside the scale, or degrees with n(). Ties, dots and triplets are welcome.",
};
/** The mark as a learner reads it: the form is right or not; the others are a share. */
export const passMarkText = (stage: StandardStage): string =>
  stage === "form" ? "every section right" : `≥ ${Math.round(STANDARD_PASS[stage] * 100)}%`;

// --- stages and sections ---------------------------------------------------------------------------------

export type StandardStageMarks = Partial<Record<StandardStage, "passed" | "revealed">>;

export interface SectionProgress {
  /** 1-based sections with a pass. */
  passed: number[];
  /** 1-based sections shown on request (no graded pass). */
  revealed: number[];
}

export interface StandardMarks {
  stages: StandardStageMarks;
  sections: Record<StandardCodeStage, SectionProgress>;
  /** The form map that passed (or was shown): the sections every later stage is worked in. */
  form: FormMap | null;
}
export const EMPTY_STANDARD_MARKS: StandardMarks = {
  stages: {},
  sections: {
    bass: { passed: [], revealed: [] },
    changes: { passed: [], revealed: [] },
    melody: { passed: [], revealed: [] },
  },
  form: null,
};

/** Each stage opens after the one before passed or was shown: form → bass → changes → melody. */
export function standardStageStates(
  marks: StandardStageMarks,
): { stage: StandardStage; status: SpanStatus }[] {
  const cur = currentStandardStage(marks);
  return STANDARD_STAGES.map((stage) => ({
    stage,
    status: marks[stage] ?? (stage === cur ? "open" : "locked"),
  }));
}
export const currentStandardStage = (marks: StandardStageMarks): StandardStage | null =>
  STANDARD_STAGES.find((s) => marks[s] === undefined) ?? null;

/** The server's passed stages (`LadderSong.passedStages`) merged with this browser's marks. */
export function mergeStandardStages(
  passed: readonly string[],
  local: StandardStageMarks,
): StandardStageMarks {
  const out: StandardStageMarks = { ...local };
  for (const s of passed)
    if ((STANDARD_STAGES as readonly string[]).includes(s)) out[s as StandardStage] = "passed";
  return out;
}

const uniq = (xs: readonly number[]) => [...new Set(xs)].sort((a, b) => a - b);

/** A section of a code stage passed (or was shown); the stage is done once every section is. */
export function markSection(
  marks: StandardMarks,
  stage: StandardCodeStage,
  section: number,
  how: "passed" | "revealed",
  count: number,
): StandardMarks {
  const cur = marks.sections[stage];
  const next: SectionProgress =
    how === "passed"
      ? { passed: uniq([...cur.passed, section]), revealed: cur.revealed.filter((n) => n !== section) }
      : { passed: cur.passed, revealed: uniq([...cur.revealed, section]) };
  const all = Array.from({ length: count }, (_, i) => i + 1).every(
    (n) => next.passed.includes(n) || next.revealed.includes(n),
  );
  const stageMark: "passed" | "revealed" | undefined = all
    ? next.revealed.length > 0
      ? "revealed"
      : "passed"
    : undefined;
  return {
    ...marks,
    sections: { ...marks.sections, [stage]: next },
    stages: stageMark ? { ...marks.stages, [stage]: stageMark } : marks.stages,
  };
}

/** A song is a graded pass when all four stages passed and nothing was shown (CF.md "Level-up"). */
export const standardGraded = (marks: StandardStageMarks): boolean =>
  STANDARD_STAGES.every((s) => marks[s] === "passed");

/**
 * The sections the code stages are worked in: the learner's own map once it passed; when the form was shown, or
 * passed on another device, the song's phrases as the server lists them (named by number until a map is known).
 */
export function workSections(
  form: FormMap | null,
  phrases: readonly (readonly [number, number])[] | null,
  bars: number,
): FormSection[] {
  if (form) return sectionsOf(form);
  const spans =
    phrases && phrases.length > 0
      ? phrases
      : Array.from(
          { length: Math.ceil(bars / 8) },
          (_, i) => [i * 8 + 1, Math.min(bars, i * 8 + 8)] as const,
        );
  return spans.map((p, index) => ({
    index,
    label: "",
    from: p[0],
    to: p[1],
    bars: p[1] - p[0] + 1,
  }));
}

/** A pool song's progress in words: phrases at L5, three stages at L6, four at L8 with the one that is next. */
export function songProgress(song: {
  level: number;
  passedPhrases: readonly number[];
  phrases: readonly unknown[];
  passedStages: readonly string[];
  clearedPhrases?: readonly number[] | undefined;
  clearedStages?: readonly string[] | undefined;
}): string {
  const stages = song.clearedStages ?? song.passedStages;
  const phrases = song.clearedPhrases ?? song.passedPhrases;
  if (stages.length > song.passedStages.length || phrases.length > song.passedPhrases.length) {
    if (song.level === 5)
      return `${song.passedPhrases.length} passed · ${phrases.length - song.passedPhrases.length} shown`;
    const next = STANDARD_STAGES.find((s) => (s !== "form" || song.level === 8) && !stages.includes(s));
    return next ? `Guided practice · ${STANDARD_STAGE_LABEL[next]} next` : "Guided practice complete";
  }
  if (song.level === 5) return `${song.passedPhrases.length} of ${song.phrases.length} phrases`;
  if (song.level === 8) {
    const done = STANDARD_STAGES.filter((s) => song.passedStages.includes(s));
    const next = STANDARD_STAGES.find((s) => !song.passedStages.includes(s));
    return `${done.length} of 4 stages${next && done.length > 0 ? ` · next: the ${STANDARD_STAGE_LABEL[next].toLowerCase()}` : ""}`;
  }
  return `${song.passedStages.filter((s) => s !== "form").length} of 3 stages`;
}

/**
 * A map from the server's phrases (1-based inclusive bars) and, when the form is known as letters ("AABA", one per
 * phrase), its names: what the strip shows after a form that was shown, or passed on another device. `null`
 * without phrases.
 */
export function formMapOfPhrases(
  phrases: readonly (readonly [number, number])[] | null,
  bars: number,
  letters: string | null,
): FormMap | null {
  if (!phrases || phrases.length === 0) return null;
  const named = letters && /^[A-H]+$/.test(letters) && letters.length === phrases.length ? letters : null;
  return normalizeFormMap({
    bars,
    cuts: phrases.map((p) => Math.max(1, p[0])),
    labels: phrases.map((_, i) => named?.[i] ?? ""),
  });
}

// --- what is given ------------------------------------------------------------------------------------

/** The givens of a standard as chips: tempo, meter, key and home, pickup, feel, length. Never the form. */
export function standardGivenChips(g: SongGiven): string[] {
  return [
    `${Math.round(g.bpm)} BPM`,
    g.meter,
    keyText(g.key),
    pickupChip(g),
    ...(g.swing ? ["Swing 8ths"] : []),
    `One chorus, ${g.bars} bars`,
  ];
}

// --- the code ---------------------------------------------------------------------------------------------

/** The labels of STYLE §2 (`mel` is the lead line), which are also the roles the section consts are named for. */
const TRACKS = ["bass", "chords", "mel"] as const;
type StandardTrack = (typeof TRACKS)[number];
const TRACK_OF_STAGE: Record<StandardCodeStage, StandardTrack> = {
  bass: "bass",
  changes: "chords",
  melody: "mel",
};

const head = (g: SongGiven): string =>
  [
    tempoLine(Math.round(g.bpm), g.meter),
    `// ${songTitleText(g)} · ${keyText(g.key)} · ${g.meter}`,
    `// ${pickupText(g)}.${g.swing ? " Swing 8ths: write straight eighths; the check straightens the swing." : ""}`,
  ].join("\n");

/** The code a standard opens with: the givens and nothing to fill in yet (the draft is written from the map). */
export function standardStarter(g: SongGiven): string {
  return `${head(g)}\n// First the form: cut the bar strip above into sections and name them.\n// When the map is right, Oak writes one line per section here.\n`;
}

/**
 * Code with nothing in it yet: only the tempo line and comments (the starter, whatever its header says). A passed
 * map writes the skeleton over such a draft, and never over anything the learner wrote.
 */
export function isBareDraft(code: string): boolean {
  return code
    .split("\n")
    .map((l) => l.trim())
    .every((l) => l === "" || l.startsWith("//") || /^setcp[ms]\([^()]*\)$/.test(l));
}

/**
 * The const suffix of a section label (STYLE §10: `<role><Section>`): a letter keeps its capital (`A`, `A2`), a
 * word is capitalised (`Bridge`, `Chorus2`); anything else falls back to `S<n>`.
 */
export function sectionSuffix(label: string, index: number): string {
  const t = label.trim();
  if (/^[A-Za-z]\d*$/.test(t)) return t.toUpperCase();
  const word = t.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (/^[a-z][a-z]*\d*$/.test(word)) return word.charAt(0).toUpperCase() + word.slice(1);
  return `S${index + 1}`;
}
export const sectionConst = (stage: StandardCodeStage, label: string, index: number): string =>
  `${TRACK_OF_STAGE[stage]}${sectionSuffix(label, index)}`;

const angle = (cells: readonly string[]) =>
  cells.length === 1 ? (cells[0] as string) : `<${cells.join(" ")}>`;

/**
 * The draft skeleton of a mapped tune (CF.md "When it passes"): one const per distinct section and track, and one
 * `arrange()` per track with the sections in order, so a section that comes back is written once. A pickup bar is
 * its own one-bar section (`melPickup`; bass and chords rest in it). Oak 2.0 W4 F7 (`empty: true`, a form borrowed
 * for a sketch or a bare capstone draft): every const is rests and names no sound (no `.s(…)`), so the skeleton plays
 * nothing and nothing Oak writes reads as the learner's habit (W1 fidelity rule 4).
 */
export function skeletonOfForm(g: SongGiven, m: FormMap, opts: { empty?: boolean } = {}): string {
  return `${head(g)}\n${formComment(m)}\n\n${sectionLines(g, m, opts)}`;
}

function sectionLines(
  g: SongGiven,
  m: FormMap,
  { empty, keepBass }: { empty?: boolean; keepBass?: boolean },
): string {
  const key: KeySpec = g.key ?? { tonic: "C", mode: "major" };
  const sections = sectionsOf(m);
  const distinct = new Map<string, FormSection>();
  for (const s of sections) {
    const k = sectionSuffix(s.label, s.index);
    if (!distinct.has(k)) distinct.set(k, s);
  }
  const consts: string[] = [];
  for (const [suffix, s] of distinct) {
    const rests = Array.from({ length: s.bars }, () => "~");
    consts.push(`// ${suffix}: ${s.bars} bars (first heard at bar ${s.from})`);
    if (!keepBass)
      consts.push(
        empty
          ? `const bass${suffix} = n("${angle(rests)}").scale("${scaleName(key, 2)}")`
          : `const bass${suffix} = n("${angle(rests.map(() => "0"))}").scale("${scaleName(key, 2)}").s("ebass")`,
      );
    consts.push(
      `const chords${suffix} = note("${angle(rests)}")`,
      `const mel${suffix} = n("${angle(rests)}").scale("${scaleName(key, 4)}")${empty ? "" : '.s("piano")'}`,
      "",
    );
  }
  const pickup = g.pickupBeats !== null;
  if (pickup) {
    const units = METERS[g.meter]?.unitsPerBar ?? 4;
    const lead = Math.max(0, Math.round(units - (g.pickupBeats ?? 0)));
    const tail = Math.max(1, Math.round(g.pickupBeats ?? 1));
    const cell = `[${[...Array(lead).fill("~"), ...Array(tail).fill(empty ? "~" : "0")].join(" ")}]`;
    consts.push(
      "// The pickup: the notes before bar 1",
      `const melPickup = n("${cell}").scale("${scaleName(key, 4)}")${empty ? "" : '.s("piano")'}`,
      "",
    );
  }
  const arrange = (track: StandardTrack) => {
    const parts = sections.map((s) => `[${s.bars}, ${track}${sectionSuffix(s.label, s.index)}]`);
    if (pickup) parts.unshift(`[1, ${track === "mel" ? "melPickup" : "silence"}]`);
    return `${track}: arrange(${parts.join(", ")})`;
  };
  const tracks = TRACKS.filter((track) => !keepBass || track !== "bass");
  return `${consts.join("\n")}\n${tracks.map(arrange).join("\n")}\n`;
}

type Statement = ReturnType<typeof parse>["body"][number];

/** A single labelled note pattern, with its own sound and scale. Do not infer a
 * bass from a comment, a helper, a second track, or an unfinished arrangement. */
function isContinuousBass(row: Statement): boolean {
  if (row.type !== "LabeledStatement" || row.label.name !== "bass" || row.body.type !== "ExpressionStatement")
    return false;
  let expr = row.body.expression;
  while (expr.type === "CallExpression" && expr.callee.type === "MemberExpression") {
    const { object, property, computed } = expr.callee;
    if (
      computed ||
      property.type !== "Identifier" ||
      object.type !== "CallExpression" ||
      !["scale", "s", "sound", "gain", "pan", "clip", "lpf"].includes(property.name) ||
      expr.arguments.length !== 1 ||
      expr.arguments[0]?.type !== "Literal"
    )
      return false;
    expr = object;
  }
  return (
    expr.type === "CallExpression" &&
    expr.callee.type === "Identifier" &&
    (expr.callee.name === "n" || expr.callee.name === "note") &&
    expr.arguments.length === 1 &&
    expr.arguments[0]?.type === "Literal" &&
    typeof expr.arguments[0].value === "string"
  );
}

/** Append silent chart and melody parts. The original bass runs through the
 * piece as written, even if its second A has a different rhythm or ending. */
export function addPartsToBass(code: string, given: SongGiven, map: FormMap): string | null {
  if (!/\bbass\s*:/.test(code) || map.bars !== given.bars) return null;
  // The chart edits a named line. Even a commented-out example inside a
  // block comment would make its target ambiguous.
  if (/^\s*const\s+(?:chords|mel)\w*\s*=/m.test(code)) return null;
  let rows: Statement[];
  try {
    rows = parse(code, { ecmaVersion: "latest" }).body;
  } catch {
    return null;
  }
  const bass = rows.at(-1);
  if (!bass || !isContinuousBass(bass) || rows.length > 2) return null;
  const tempo = rows[0];
  if (
    rows.length === 2 &&
    (!tempo || !/^setcp[ms]\s*\([\d.\s/]+\);?$/.test(code.slice(tempo.start, tempo.end)))
  )
    return null;
  // Two distinct names can collapse to one const suffix. A shared chart also
  // needs the same bar count on each return. Decline an ambiguous addition.
  const seen = new Map<string, FormSection>();
  for (const section of sectionsOf(map)) {
    const name = sectionSuffix(section.label, section.index);
    if (name === "Pickup" && given.pickupBeats !== null) return null;
    const old = seen.get(name);
    if (old && (old.bars !== section.bars || old.label !== section.label)) return null;
    seen.set(name, section);
  }
  return `${code}\n\n${formComment(map)}\n\n${sectionLines(given, map, { empty: true, keepBass: true })}`;
}

/** Whether the code already has the skeleton's lines for this map (so a passed map never overwrites work). */
export function hasSkeleton(code: string, m: FormMap): boolean {
  const s = sectionsOf(m)[0];
  if (!s) return false;
  const suffix = sectionSuffix(s.label, s.index);
  const has = (track: StandardTrack) => new RegExp(`^\\s*const\\s+${track}${suffix}\\s*=`, "m").test(code);
  return has("bass") || (has("chords") && has("mel") && /^\s*bass\s*:/m.test(code));
}

const constLine = (name: string) => new RegExp(`^(\\s*const\\s+${name}\\s*=\\s*)(.*)$`, "m");

/**
 * One section's chart in the code: the symbols of `const chordsA = chord("<…>")`, one entry per bar (`""` a rest,
 * two chords in a bar as `"C7 F7"` from `[C7 F7]`); `null` when the const is missing or is not a plain chord line.
 */
export function changesOfSection(code: string, name: string, bars: number): string[] | null {
  const m = constLine(name).exec(code);
  if (!m) return null;
  return chartCells(m[2] as string, bars, true);
}

/** The code with one section's chords const written from its chart; a bar with two symbols becomes `[C7 F7]`. */
export function withSectionChanges(code: string, name: string, chart: readonly string[]): string {
  const cells = chart.map((raw) => {
    const syms = raw.trim().split(/\s+/).filter(Boolean);
    return syms.length === 0 ? "~" : syms.length === 1 ? (syms[0] as string) : `[${syms.join(" ")}]`;
  });
  const re = constLine(name);
  if (re.test(code))
    return code.replace(re, (_, lead: string, body: string) => lead + chartLine(body, angle(cells)));
  return `const ${name} = ${chartLine("", angle(cells))}\n${code}`;
}

/** A continuous bass stays independent. All arranged parts must agree on
 * their lengths, suffixes and pickup. A partial edit never defines a section. */
function readArrangement(code: string, sections: FormSection[]) {
  let program: ReturnType<typeof parse>;
  try {
    program = parse(code, { ecmaVersion: "latest" });
  } catch {
    return null;
  }
  const definitions = new Map<string, { end: number; value: Node }>();
  for (const statement of program.body) {
    if (statement.type !== "VariableDeclaration" || statement.kind !== "const") continue;
    for (const item of statement.declarations)
      if (item.id.type === "Identifier" && item.init)
        definitions.set(item.id.name, { end: statement.end, value: item.init });
  }
  const suffixes: string[] = [];
  const parts: { track: StandardTrack; names: Node[] }[] = [];
  let pickup: number | undefined;
  for (const track of TRACKS) {
    const rows = program.body.filter((n) => n.type === "LabeledStatement" && n.label.name === track);
    const statement = rows[0];
    if (
      rows.length !== 1 ||
      statement?.type !== "LabeledStatement" ||
      statement.body.type !== "ExpressionStatement"
    )
      return null;
    if (track === "bass" && isContinuousBass(statement)) {
      if ([...definitions.keys()].some((name) => name.startsWith("bass"))) return null;
      continue;
    }
    const call = statement.body.expression;
    if (call.type !== "CallExpression" || call.callee.type !== "Identifier" || call.callee.name !== "arrange")
      return null;
    const offset = call.arguments.length - sections.length;
    pickup ??= offset;
    if ((offset !== 0 && offset !== 1) || offset !== pickup) return null;
    if (offset) {
      const first = call.arguments[0];
      if (first?.type !== "ArrayExpression" || first.elements.length !== 2) return null;
      const [length, name] = first.elements;
      if (
        length?.type !== "Literal" ||
        length.value !== 1 ||
        name?.type !== "Identifier" ||
        name.name !== (track === "mel" ? "melPickup" : "silence") ||
        (track === "mel" && !definitions.has(name.name))
      )
        return null;
    }
    const names: Node[] = [];
    for (const part of sections) {
      const pair = call.arguments[part.index + offset];
      if (pair?.type !== "ArrayExpression" || pair.elements.length !== 2) return null;
      const [length, name] = pair.elements;
      if (
        length?.type !== "Literal" ||
        length.value !== part.bars ||
        name?.type !== "Identifier" ||
        !name.name.startsWith(track) ||
        !definitions.has(name.name)
      )
        return null;
      const suffix = name.name.slice(track.length);
      suffixes[part.index] ??= suffix;
      if (suffixes[part.index] !== suffix) return null;
      names.push(name);
    }
    parts.push({ track, names });
  }
  return { definitions, suffixes, parts };
}

const splitLabel = (suffix: string) => (/^[A-Z]\d*$/.test(suffix) ? suffix : suffix.toLowerCase());

/** An ending belongs to this editor version. Keep the student's source map
 * intact so Undo, a fresh draft or an earlier check can bring back the links.
 * Only a new numbered copy of an existing repeat can differ. Never reinterpret
 * distinct labels already in the map (e.g. "verse 1" and "verse 2"). */
export function arrangementMap(code: string, source: FormMap): FormMap {
  if (!code.includes("arrange") || !/\bconst\s+(?:bass|chords)[A-Za-z]+\d+\s*=/.test(code)) return source;
  const sections = sectionsOf(source);
  const original = sections.map((s) => sectionSuffix(s.label, s.index));
  const parsed = readArrangement(code, sections);
  if (!parsed) return source;
  const { suffixes } = parsed;
  const labels = [...source.labels];
  let changed = false;
  for (const { index, label } of sections) {
    const was = sectionSuffix(label, index);
    const now = suffixes[index];
    if (was === now) continue;
    const copy = now?.match(/^([A-Za-z]+)([2-9]|[1-9]\d+)$/);
    if (
      !now ||
      !copy ||
      copy[1] !== was.replace(/\d+$/, "") ||
      original.includes(now) ||
      suffixes.indexOf(now) !== suffixes.lastIndexOf(now) ||
      !sections.some((s) => s.label === label && suffixes[s.index] === was)
    )
      return source;
    labels[index] = splitLabel(now);
    changed = true;
  }
  return changed ? { ...source, labels } : source;
}

/**
 * Gives section `index` its own copy of each arranged track: `A` becomes `A2` (the next
 * free digit), its consts are copies of the originals placed after them, and the section's entry in each
 * `arrange()` points at the copy. Returns the new map and code; unchanged when the section is the only one with
 * its name.
 */
export function splitSection(code: string, m: FormMap, index: number): { code: string; map: FormMap } {
  const sections = sectionsOf(m);
  const s = sections[index];
  if (!s) return { code, map: m };
  const suffix = sectionSuffix(s.label, s.index);
  const same = sections.filter((x) => sectionSuffix(x.label, x.index) === suffix);
  if (same.length < 2) return { code, map: m };
  const base = suffix.replace(/\d+$/, "");
  const used = new Set(sections.map((x) => sectionSuffix(x.label, x.index)));
  const unchanged = { code, map: m };
  const draft = readArrangement(code, sections);
  if (!draft || sections.some((x) => draft.suffixes[x.index] !== sectionSuffix(x.label, x.index)))
    return unchanged;
  const { definitions, parts } = draft;
  let k = 2;
  while (used.has(`${base}${k}`) || TRACKS.some((t) => definitions.has(`${t}${base}${k}`))) k++;
  const next = `${base}${k}`;
  const edits: { from: number; to: number; text: string }[] = [];
  for (const { track, names } of parts) {
    const original = definitions.get(track + suffix);
    const name = names[index];
    if (!original || !name) return unchanged;
    edits.push({ from: name.start, to: name.end, text: track + next });
    const value = code.slice(original.value.start, original.value.end);
    edits.push({ from: original.end, to: original.end, text: `\nconst ${track}${next} = ${value}` });
  }
  let out = code;
  for (const { from, to, text } of edits.sort((a, b) => b.from - a.from))
    out = out.slice(0, from) + text + out.slice(to);
  const label = splitLabel(next);
  const map = { ...m, labels: m.labels.map((l, i) => (i === index ? label : l)) };
  if (parts.length < TRACKS.length) {
    // The lines added to an existing bass have their own heading underneath
    // it. Never update a "// Form:" note the learner wrote above their bass.
    const heading = `\n${formComment(m)}\n`;
    const at = out.lastIndexOf(heading);
    if (at >= 0) out = `${out.slice(0, at)}\n${formComment(map)}\n${out.slice(at + heading.length)}`;
    return { code: out, map };
  }
  return { code: withFormComment(out, formComment(map)), map };
}

// --- a check ------------------------------------------------------------------------------------------

export interface StandardCheckTarget {
  stage: StandardStage;
  /** Code stages: the 1-based section checked. */
  section: number | null;
  /** The section's label, when the learner's map is known ("A", "bridge"). */
  label: string | null;
}

const pct = (x: number) => Math.round(x * 100);

/** What a check answered, in words: "The form", "Bass, section 2 (A)", "Melody, section 3 (B)". */
export function standardTargetText(t: StandardCheckTarget): string {
  if (t.stage === "form") return "The form";
  const what = STANDARD_STAGE_LABEL[t.stage];
  if (t.section === null) return `The ${what.toLowerCase()}`;
  return `${what}, section ${t.section}${t.label ? ` (${t.label})` : ""}`;
}

/**
 * One calm sentence for a code-stage check (ux §7.11): what it answered, the score against its mark, and where it
 * differs. The per-bar lines follow it (`checkLines`).
 */
export function standardVerdict(
  r: Pick<LadderSubmitResult, "passed" | "result">,
  t: StandardCheckTarget,
): string {
  const what = standardTargetText(t);
  if (r.result.status === "error") return `${what}: that code didn't run, so nothing was checked.`;
  if (r.passed) return `${what}: that's it (${pct(r.result.score)}%).`;
  const key = keyMismatchText(r.result);
  if (key) return `${what}: not yet. ${key} Write it in the recording's key.`;
  const bars = [...new Set(checkLines(r.result).flatMap((l) => (l.bar === null ? [] : [l.bar])))];
  const where =
    bars.length === 0
      ? ""
      : bars.length === 1
        ? ` Bar ${bars[0]} differs.`
        : ` Bars ${bars.slice(0, -1).join(", ")} and ${bars.at(-1)} differ.`;
  return `${what}: not yet, ${pct(r.result.score)}% right; ${pct(STANDARD_PASS[t.stage])}% passes.${where} Loop the section and listen again.`;
}

// --- kept between visits --------------------------------------------------------------------------------

const KEY = (id: string) => `oak.transcribe.standard.${id}`;
export function readStandardMarks(id: string): StandardMarks {
  try {
    const raw = localStorage.getItem(KEY(id));
    if (raw) {
      const m = JSON.parse(raw) as Partial<StandardMarks>;
      return {
        stages: m.stages ?? {},
        sections: { ...EMPTY_STANDARD_MARKS.sections, ...(m.sections ?? {}) },
        form: m.form ?? null,
      };
    }
  } catch {
    // storage blocked: the server's passed stages still show
  }
  return EMPTY_STANDARD_MARKS;
}
export function writeStandardMarks(id: string, m: StandardMarks): void {
  try {
    localStorage.setItem(KEY(id), JSON.stringify(m));
  } catch {
    // a convenience; the server keeps the graded versions and the passed stages
  }
}
