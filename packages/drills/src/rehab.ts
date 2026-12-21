// Targeted A/B contrast rehab generator (Milestone 2.2):
//   Stage 1 (Listen & Compare, unscored): side-by-side A and B on the SAME root/tonic, highlighting
//     the single distinguishing note or interval (reusing @oak/drills kernel tables).
//   Stage 2 (Binary Discrimination, 4 trials): draws only from {a, b} (same root first, then roving).
//   Stage 3 (Re-entry, 2 trials): restores the full open level pool to confirm transfer.
import type { ChordQuality, FamilyId, KeySpec, LearnerProfile, ScaleMode, Trial } from "@oak/content-kit";
import { trialAudio } from "./audio.ts";
import { DEFAULT_PROFILE, generateTrial, openCategoriesOf, setPreload } from "./engine.ts";
import { CHORD_TONES, MODE_STEPS, parsePc, scaleNames, spellChord } from "./kernel.ts";
import { createRng, hashString, trialSeed } from "./rng.ts";
import type { AudioPlan, DrillFamilyRuntime, SetPlan, TrialSpec } from "./types.ts";

export interface RehabCompareSide {
  category: string;
  label: string;
  trial: Trial;
  audioPlan: AudioPlan;
  notes: string[];
  /** Indices within `notes` that differ from the opposite side. */
  diffIndices: number[];
}

export interface RehabCompareModel {
  familyId: FamilyId;
  rootLabel: string;
  a: RehabCompareSide;
  b: RehabCompareSide;
  /** Concise note naming the distinguishing interval/degree (e.g., "b5 vs 5", "6 vs b6"). */
  distinguishingNote: string;
  preload: string[];
}

export interface RehabContrastSpec extends TrialSpec {
  rehabStage: "binary" | "reentry" | "focused";
  preferRoot?: string;
}

export interface RehabContrastPlan extends SetPlan {
  pair: [string, string] | null;
  compare: RehabCompareModel | null;
  trials: RehabContrastSpec[];
}

const INTERVAL_BY_SEMI: Record<number, string> = {
  0: "1",
  1: "♭2",
  2: "2",
  3: "♭3",
  4: "3",
  5: "4",
  6: "♭5",
  7: "5",
  8: "♭6",
  9: "6",
  10: "♭7",
  11: "7",
  12: "8",
};

function isChordQuality(cat: string): cat is ChordQuality {
  return Object.hasOwn(CHORD_TONES, cat);
}

function isModeId(cat: string): cat is ScaleMode {
  return Object.hasOwn(MODE_STEPS, cat);
}

function extractRootPc(trial: Trial): number | null {
  const key = trial.params.key as KeySpec | undefined;
  if (key?.tonic) {
    try {
      return parsePc(key.tonic).pc;
    } catch {
      // ignore unparseable key
    }
  }
  const root = trial.params.root;
  if (typeof root === "string") {
    try {
      return parsePc(root).pc;
    } catch {
      // ignore
    }
  }
  if (typeof trial.params.rootPc === "number" && Number.isFinite(trial.params.rootPc)) {
    return ((trial.params.rootPc % 12) + 12) % 12;
  }
  const firstPitch = trial.events.find((e) => typeof e.midi === "number")?.midi;
  return typeof firstPitch === "number" ? ((firstPitch % 12) + 12) % 12 : null;
}

function rootLabelOf(trial: Trial): string {
  const key = trial.params.key as KeySpec | undefined;
  if (key?.tonic) return key.tonic;
  if (typeof trial.params.root === "string") return trial.params.root;
  const pc = extractRootPc(trial);
  const NAMES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  return pc !== null ? (NAMES[pc] ?? "C") : "C";
}

const CHORD_INTERVAL_BY_DEG_AND_SEMI: Record<string, string> = {
  "1:0": "1",
  "3:3": "♭3",
  "3:4": "3",
  "4:5": "4",
  "5:6": "♭5",
  "5:7": "5",
  "5:8": "♯5",
  "6:9": "6",
  "7:9": "𝄫7",
  "7:10": "♭7",
  "7:11": "7",
};

function chordIntervalLabel(degree: number | undefined, semi: number | undefined): string {
  if (semi === undefined) return "—";
  if (degree !== undefined) {
    const exact = CHORD_INTERVAL_BY_DEG_AND_SEMI[`${degree}:${semi}`];
    if (exact) return exact;
  }
  return INTERVAL_BY_SEMI[semi] ?? String(semi);
}

function chordDiff(
  root: string,
  a: ChordQuality,
  b: ChordQuality,
): { notesA: string[]; notesB: string[]; diffA: number[]; diffB: number[]; summary: string } {
  const notesA = spellChord(root, a);
  const notesB = spellChord(root, b);
  const semiA = CHORD_TONES[a].semis;
  const semiB = CHORD_TONES[b].semis;
  const degA = CHORD_TONES[a].degrees;
  const degB = CHORD_TONES[b].degrees;
  const diffA: number[] = [];
  const diffB: number[] = [];
  const diffs: string[] = [];
  const maxLen = Math.max(notesA.length, notesB.length);
  for (let i = 0; i < maxLen; i++) {
    const sa = semiA[i];
    const sb = semiB[i];
    if (sa !== sb) {
      if (i < notesA.length) diffA.push(i);
      if (i < notesB.length) diffB.push(i);
      const da = chordIntervalLabel(degA[i], sa);
      const db = chordIntervalLabel(degB[i], sb);
      diffs.push(
        `${a}: ${da}${notesA[i] ? ` (${notesA[i]})` : ""} vs ${b}: ${db}${notesB[i] ? ` (${notesB[i]})` : ""}`,
      );
    }
  }
  return {
    notesA,
    notesB,
    diffA,
    diffB,
    summary: diffs.length > 0 ? diffs.join(" · ") : `${a} vs ${b} on ${root}`,
  };
}

function modeDiff(
  root: string,
  a: ScaleMode,
  b: ScaleMode,
): { notesA: string[]; notesB: string[]; diffA: number[]; diffB: number[]; summary: string } {
  const notesA = scaleNames({ tonic: root, mode: a });
  const notesB = scaleNames({ tonic: root, mode: b });
  const semiA = MODE_STEPS[a];
  const semiB = MODE_STEPS[b];
  const diffA: number[] = [];
  const diffB: number[] = [];
  const diffs: string[] = [];
  const maxLen = Math.max(semiA.length, semiB.length);
  for (let i = 0; i < maxLen; i++) {
    const sa = semiA[i];
    const sb = semiB[i];
    if (sa !== sb) {
      if (i < notesA.length) diffA.push(i);
      if (i < notesB.length) diffB.push(i);
      const ia = sa !== undefined ? (INTERVAL_BY_SEMI[sa] ?? String(sa)) : "—";
      const ib = sb !== undefined ? (INTERVAL_BY_SEMI[sb] ?? String(sb)) : "—";
      diffs.push(
        `${a}: ${ia}${notesA[i] ? ` (${notesA[i]})` : ""} vs ${b}: ${ib}${notesB[i] ? ` (${notesB[i]})` : ""}`,
      );
    }
  }
  return {
    notesA,
    notesB,
    diffA,
    diffB,
    summary: diffs.length > 0 ? diffs.join(" · ") : `${a} vs ${b} on ${root}`,
  };
}

/** Resolve a grader/confusion token (`"3"`, `"#4"`, `"2+3"`) to a family level's category ID. */
export function resolveRehabCategory(categories: readonly string[], token: string): string | null {
  if (categories.includes(token)) return token;
  const deg = `deg.${token.replace(/^#/, "s")}`;
  if (categories.includes(deg)) return deg;
  const suffixed = categories.find((c) => /^\d+\/\d+:/.test(c) && c.slice(c.indexOf(":") + 1) === token);
  if (suffixed) return suffixed;
  return null;
}

/** Combine cue + stimulus cleanly into one playable AudioPlan for Stage 1 A/B comparison. */
function combinedPlan(trial: Trial): AudioPlan {
  const audio = trialAudio(trial);
  const cue = audio.cue;
  if (!cue) return audio.stimulus;
  return {
    events: [...cue.events, ...audio.stimulus.events.map((e) => ({ ...e, at: e.at + cue.durationSec }))],
    durationSec: cue.durationSec + audio.stimulus.durationSec,
    preload: [...new Set([...cue.preload, ...audio.stimulus.preload])].sort(),
    ...(audio.stimulus.cps ? { cps: audio.stimulus.cps } : {}),
  };
}

/**
 * Generates a pair of unscored Stage 1 comparison trials on the SAME root/tonic whenever possible,
 * highlighting the single distinguishing note/interval between categories `a` and `b`.
 */
export function buildRehabCompare(
  family: DrillFamilyRuntime,
  pair: readonly [string, string],
  level: number,
  profile: LearnerProfile = DEFAULT_PROFILE,
  openCategories?: readonly string[],
  seedKey = "compare",
): RehabCompareModel {
  const def = family.def;
  const lvlNo = Math.max(1, Math.min(def.levels.length, level));
  const lvl = def.levels[lvlNo - 1];
  if (!lvl) throw new Error(`Missing level ${lvlNo} for family ${def.id}`);
  const open = openCategories && openCategories.length > 0 ? openCategories : lvl.categories;
  const [catA, catB] = pair;

  const drawFor = (category: string, attempt: number) =>
    generateTrial(
      family,
      {
        index: attempt,
        family: def.id,
        level: lvlNo,
        category,
        seed: trialSeed(def.id, `${seedKey}:${category}`, attempt),
      },
      profile,
      open,
    );

  // Search for a shared root/tonic pair (preferring C/D for readability on keyboard & voice).
  let trialA = drawFor(catA, 0);
  let trialB = drawFor(catB, 0);
  const byRootA = new Map<number, Trial>();
  const byRootB = new Map<number, Trial>();
  for (let i = 0; i < 48; i++) {
    const a = drawFor(catA, i);
    const b = drawFor(catB, i);
    const ra = extractRootPc(a);
    const rb = extractRootPc(b);
    if (ra !== null && !byRootA.has(ra)) byRootA.set(ra, a);
    if (rb !== null && !byRootB.has(rb)) byRootB.set(rb, b);
    // Prefer C (0) or D (2) when both exist.
    const preferred = [0, 2].find((pc) => byRootA.has(pc) && byRootB.has(pc));
    if (preferred !== undefined) {
      const hitA = byRootA.get(preferred);
      const hitB = byRootB.get(preferred);
      if (hitA && hitB) {
        trialA = hitA;
        trialB = hitB;
        break;
      }
    }
    if (ra !== null) {
      const hitB = byRootB.get(ra);
      if (hitB) {
        trialA = a;
        trialB = hitB;
        break;
      }
    }
    if (rb !== null) {
      const hitA = byRootA.get(rb);
      if (hitA) {
        trialA = hitA;
        trialB = b;
        break;
      }
    }
  }

  const rootLabel = rootLabelOf(trialA);
  let notesA: string[] = [];
  let notesB: string[] = [];
  let diffA: number[] = [];
  let diffB: number[] = [];
  let distinguishingNote = `${catA} vs ${catB}`;

  if (isChordQuality(catA) && isChordQuality(catB)) {
    const d = chordDiff(rootLabel, catA, catB);
    notesA = d.notesA;
    notesB = d.notesB;
    diffA = d.diffA;
    diffB = d.diffB;
    distinguishingNote = d.summary;
  } else if (isModeId(catA) && isModeId(catB)) {
    const d = modeDiff(rootLabel, catA, catB);
    notesA = d.notesA;
    notesB = d.notesB;
    diffA = d.diffA;
    diffB = d.diffB;
    distinguishingNote = d.summary;
  }

  return {
    familyId: def.id,
    rootLabel,
    a: {
      category: catA,
      label: catA,
      trial: trialA,
      audioPlan: combinedPlan(trialA),
      notes: notesA,
      diffIndices: diffA,
    },
    b: {
      category: catB,
      label: catB,
      trial: trialB,
      audioPlan: combinedPlan(trialB),
      notes: notesB,
      diffIndices: diffB,
    },
    distinguishingNote,
    preload: setPreload([trialA, trialB]),
  };
}

/**
 * Plans a tight 6-trial rehab micro-set:
 * - When `categories: [a, b]` is provided (and valid for the family/level):
 *   - Stage 1: unscored same-root A/B `compare` model
 *   - Stage 2: 4 binary discrimination trials strictly from `{a, b}` (same root first, then roving)
 *   - Stage 3: 2 re-entry trials with full `openCategories` pool restored
 * - Fallback (no confusion pair): 6 focused trials one level down (min level 1).
 */
export function planRehabContrastSet(
  family: DrillFamilyRuntime,
  input: {
    setId: string;
    categories: readonly [string, string] | null;
    level: number;
    openCategories: readonly string[];
    profile?: LearnerProfile;
  },
): RehabContrastPlan {
  const def = family.def;
  const rng = createRng(hashString(`${def.id}|${input.setId}|rehab`));
  const requestedLvl = Math.max(1, Math.min(def.levels.length, input.level));
  const profile = input.profile ?? DEFAULT_PROFILE;

  // Find a level that actually includes both categories (resolving deg.*/meter aliases).
  let level = requestedLvl;
  let validPair: [string, string] | null = null;
  if (input.categories && input.categories[0] !== input.categories[1]) {
    const [a, b] = input.categories;
    const reqCats = def.levels[requestedLvl - 1]?.categories ?? [];
    const ra = resolveRehabCategory(reqCats, a);
    const rb = resolveRehabCategory(reqCats, b);
    if (ra && rb && ra !== rb) {
      validPair = [ra, rb];
    } else {
      for (let i = 0; i < def.levels.length; i++) {
        const cats = def.levels[i]?.categories ?? [];
        const la = resolveRehabCategory(cats, a);
        const lb = resolveRehabCategory(cats, b);
        if (la && lb && la !== lb) {
          level = i + 1;
          validPair = [la, lb];
          break;
        }
      }
    }
  }

  const lvlParams = def.levels[level - 1];
  if (!lvlParams) throw new Error(`Missing level ${level} for family ${def.id}`);
  const open = openCategoriesOf(lvlParams, input.openCategories);

  if (!validPair) {
    // Non-categorical or no confusion pair fallback: 6 focused trials one level down.
    const focusLvl = Math.max(1, level - 1);
    const focusLvlParams = def.levels[focusLvl - 1] ?? lvlParams;
    const focusPool = openCategoriesOf(focusLvlParams, input.openCategories);
    const trials: RehabContrastSpec[] = Array.from({ length: 6 }, (_, index) => ({
      index,
      family: def.id,
      level: focusLvl,
      category: focusPool[index % focusPool.length] ?? lvlParams.categories[0] ?? "",
      seed: trialSeed(def.id, input.setId, index),
      rehabStage: "focused",
    }));
    return {
      setId: input.setId,
      family: def.id,
      level: focusLvl,
      trials,
      estSec: 90,
      preload: [],
      blockedIntro: false,
      pair: null,
      compare: null,
    };
  }

  const compare = buildRehabCompare(family, validPair, level, profile, open, `${input.setId}:cmp`);
  const [a, b] = validPair;
  // 4 binary trials: 2 of `a`, 2 of `b`, alternating/shuffled without 3 in a row.
  const firstTwo = rng.next() < 0.5 ? [a, b] : [b, a];
  const nextTwo = rng.next() < 0.5 ? [a, b] : [b, a];
  const binaryOrder = [...firstTwo, ...nextTwo];
  const reentryOrder = rng.next() < 0.5 ? [a, b] : [b, a];

  const trials: RehabContrastSpec[] = [
    ...binaryOrder.map((category, index) => ({
      index,
      family: def.id,
      level,
      category,
      seed: trialSeed(def.id, input.setId, index),
      rehabStage: "binary" as const,
      ...(index < 2 ? { preferRoot: compare.rootLabel } : {}),
    })),
    ...reentryOrder.map((category, offset) => ({
      index: 4 + offset,
      family: def.id,
      level,
      category,
      seed: trialSeed(def.id, input.setId, 4 + offset),
      rehabStage: "reentry" as const,
    })),
  ];

  return {
    setId: input.setId,
    family: def.id,
    level,
    trials,
    estSec: 90,
    preload: compare.preload,
    blockedIntro: true,
    pair: validPair,
    compare,
  };
}

/** Generates the 6 concrete trials for a `RehabContrastPlan`, enforcing binary choice restrictions in Stage 2. */
export function generateRehabContrastTrials(
  family: DrillFamilyRuntime,
  plan: RehabContrastPlan,
  profile: LearnerProfile = DEFAULT_PROFILE,
  openCategories: readonly string[] = [],
): Trial[] {
  const out: Trial[] = [];
  for (const spec of plan.trials) {
    let chosen: Trial;
    if (spec.rehabStage === "binary" && plan.pair && spec.preferRoot) {
      let targetPc: number | null = null;
      try {
        targetPc = parsePc(spec.preferRoot).pc;
      } catch {
        targetPc = null;
      }
      chosen = generateTrial(family, spec, profile, plan.pair, out.at(-1));
      if (targetPc !== null && extractRootPc(chosen) !== targetPc) {
        for (let attempt = 1; attempt < 32; attempt++) {
          const probe = generateTrial(
            family,
            { ...spec, seed: hashString(`${spec.seed}|root|${attempt}`) },
            profile,
            plan.pair,
            out.at(-1),
          );
          if (extractRootPc(probe) === targetPc) {
            chosen = probe;
            break;
          }
        }
      }
    } else if (spec.rehabStage === "binary" && plan.pair) {
      chosen = generateTrial(family, spec, profile, plan.pair, out.at(-1));
    } else {
      const levelCats = family.def.levels[spec.level - 1]?.categories ?? [];
      const coversPair = !plan.pair || plan.pair.every((c) => openCategories.includes(c));
      const fullOpen =
        openCategories.length > 0 && coversPair && openCategories.includes(spec.category)
          ? [...openCategories]
          : levelCats.length > 0
            ? [...levelCats]
            : [...openCategories];
      chosen = generateTrial(family, spec, profile, fullOpen, out.at(-1));
      chosen.params = {
        ...chosen.params,
        availableCategories: fullOpen,
        rehabStage: spec.rehabStage,
      };
      out.push(chosen);
      continue;
    }

    if (spec.rehabStage === "binary" && plan.pair) {
      chosen.params = {
        ...chosen.params,
        availableCategories: [...plan.pair],
        rehabStage: "binary",
      };
    } else {
      chosen.params = {
        ...chosen.params,
        rehabStage: spec.rehabStage,
      };
    }
    out.push(chosen);
  }
  return out;
}
