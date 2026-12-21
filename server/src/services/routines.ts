// Post-graduation lifelong practice routines, 4 starter presets, and deterministic weekly Studio prompts.
import type {
  PracticeRoutine,
  PracticeRoutineCreate,
  PracticeRoutinePreset,
  PracticeRoutinesResponse,
  PracticeRoutineUpdate,
  WeeklyStudioPrompt,
} from "@oak/api";
import type { FamilyId } from "@oak/content-kit";
import { notFound } from "../errors.ts";
import { dayIndex, weekStart } from "../lib/days.ts";
import type { ServiceContext } from "./context.ts";
import { LearnerTime, newId } from "./context.ts";

export const ROUTINE_PRESETS: readonly PracticeRoutinePreset[] = [
  {
    id: "preset-jazz",
    name: "Jazz Ear & Voicings",
    description: "Warm-up review, seventh chords, ii-V ear training, guide tones, and a standard study.",
    blocks: [
      { kind: "due-srs", minutes: 5 },
      {
        kind: "focus-families",
        familyIds: ["fam.chd.quality-7th", "fam.jzz.ii-v", "fam.jzz.guide"] as FamilyId[],
        minutes: 8,
      },
      { kind: "gym-repertoire", songId: null, minutes: 7 },
    ],
  },
  {
    id: "preset-pocket",
    name: "Pocket & Odd Meters",
    description: "Warm-up review, rhythm echo and reading, odd groupings, and a groove sketch.",
    blocks: [
      { kind: "due-srs", minutes: 4 },
      {
        kind: "focus-families",
        familyIds: ["fam.rhy.echo", "fam.rhy.read", "fam.rhy.odd-grouping"] as FamilyId[],
        minutes: 10,
      },
      {
        kind: "studio-prompt",
        prompt: "Draft an 8-bar pocket in 5/4 or 7/8 with one quiet bar.",
        minutes: 8,
      },
    ],
  },
  {
    id: "preset-sight",
    name: "Sight-Reading & Transcribing",
    description: "Warm-up review, melodic dictation, sight-singing, notation reading, and repertoire.",
    blocks: [
      { kind: "due-srs", minutes: 4 },
      {
        kind: "focus-families",
        familyIds: ["fam.mel.dictation", "fam.mel.sight", "fam.not.read"] as FamilyId[],
        minutes: 9,
      },
      { kind: "gym-repertoire", songId: null, minutes: 7 },
    ],
  },
  {
    id: "preset-songwriter",
    name: "Songwriter's Daily Sketch",
    description: "Warm-up review, Roman numerals, cadences, triads, and a 10-minute sketch constraint.",
    blocks: [
      { kind: "due-srs", minutes: 4 },
      {
        kind: "focus-families",
        familyIds: ["fam.har.rn", "fam.har.cadence", "fam.chd.quality-triad"] as FamilyId[],
        minutes: 6,
      },
      {
        kind: "studio-prompt",
        prompt: "Sketch 8 bars with one borrowed chord and a melody that rests on bar 4.",
        minutes: 10,
      },
    ],
  },
];

export const WEEKLY_PROMPTS: readonly Omit<WeeklyStudioPrompt, "weekStart">[] = [
  {
    id: "wp-tritone-backdoor",
    title: "Tritone and backdoor cadence",
    brief: "Reharmonise 8 bars in Eb major using one tritone substitution and one backdoor bVII7 chord.",
    key: { tonic: "Eb", mode: "major" },
    meter: "4/4",
    bpm: 96,
    starterCode: [
      "// Reharmonise 8 bars in Eb major: includes a tritone sub (Gb7->Fm7) and a backdoor cadence (Db7->Eb^7).",
      "setcpm(96/4)",
      'chords: chord("<Eb^7 Cm7 Fm7 Bb7 Eb^7 Gb7 Fm7 Db7>").voicing().s("piano").gain(0.7)',
    ].join("\n"),
  },
  {
    id: "wp-dorian-motif",
    title: "Three-note Dorian motif",
    brief: "Build an 8-bar D Dorian groove where one three-note motif shifts rhythmically across bars.",
    key: { tonic: "D", mode: "dorian" },
    meter: "4/4",
    bpm: 102,
    starterCode: [
      "// D Dorian groove built around one 3-note motif displaced across the bar.",
      "setcpm(102/4)",
      'mel: n("<[0 2 5] ~ [~ 0 2] 5>").scale("D4:dorian").s("piano").gain(0.8)',
    ].join("\n"),
  },
  {
    id: "wp-pedal-harmony",
    title: "Pedal bass harmony",
    brief: "Keep a steady G pedal in the bass while moving upper triads over 8 bars in G major.",
    key: { tonic: "G", mode: "major" },
    meter: "4/4",
    bpm: 88,
    starterCode: [
      "// Steady G pedal bass with changing upper triads.",
      "setcpm(88/4)",
      'bass: note("G2").s("ebass").gain(0.75)',
      'chords: chord("<G C D G>").voicing().s("piano").gain(0.6)',
    ].join("\n"),
  },
  {
    id: "wp-odd-meter-ostinato",
    title: "Quiet pocket in 5/4",
    brief: "Write a calm 5/4 ostinato grouped as 3+2 with a sparse melody floating over the top.",
    key: { tonic: "A", mode: "minor" },
    meter: "5/4",
    bpm: 108,
    starterCode: [
      "// 5/4 ostinato grouped 3+2 with space for a sparse melody.",
      "setcpm(108/5)",
      'drums: s("bd ~ ~ sd ~").gain(0.7)',
      'chords: chord("<Am7 F^7 Dm7 Em7>").voicing().s("piano").gain(0.55)',
    ].join("\n"),
  },
  {
    id: "wp-call-response",
    title: "Call and response phrasing",
    brief: "Compose 8 bars in F major where odd bars ask a question ending away from 1 and even bars answer.",
    key: { tonic: "F", mode: "major" },
    meter: "4/4",
    bpm: 92,
    starterCode: [
      "// Odd bars ask; even bars answer gently toward home.",
      "setcpm(92/4)",
      'chords: chord("<F^7 Dm7 Gm7 C7>").voicing().s("piano").gain(0.6)',
    ].join("\n"),
  },
  {
    id: "wp-minor-walk",
    title: "Chromatic bass walk",
    brief: "Write a 4-bar minor progression in C minor connected by a descending line from C down to G.",
    key: { tonic: "C", mode: "minor" },
    meter: "4/4",
    bpm: 84,
    starterCode: [
      "// Descending line cliche bass from C down to G in C minor.",
      "setcpm(84/4)",
      'bass: note("<[C3 B2] [Bb2 A2] [Ab2 G2] G2>").s("fingerbass").gain(0.75)',
    ].join("\n"),
  },
  {
    id: "wp-lydian-colour",
    title: "Lydian brightness",
    brief: "Highlight the raised 4th in an 8-bar E Lydian texture using slow, sustained voicings.",
    key: { tonic: "E", mode: "lydian" },
    meter: "4/4",
    bpm: 80,
    starterCode: [
      "// Sustained E Lydian voicings spotlighting the #4 (A#) over an E pedal.",
      "setcpm(80/4)",
      'bass: note("E2").s("upright").gain(0.55)',
      'chords: chord("<E^7 F#7 E^7 F#7>").voicing().s("piano").gain(0.6)',
    ].join("\n"),
  },
  {
    id: "wp-compound-sway",
    title: "6/8 swaying melody",
    brief: "Shape a gentle 6/8 melody in Bb major with two chords per bar and lingering dotted quarters.",
    key: { tonic: "Bb", mode: "major" },
    meter: "6/8",
    bpm: 72,
    starterCode: [
      "// Gentle 6/8 sway in Bb major with two chords per bar.",
      "setcpm(72/2)",
      'chords: chord("<[Bb^7 Eb^7] [Gm7 F7]>").voicing().s("piano").gain(0.6)',
    ].join("\n"),
  },
];

export function weeklyPromptForDay(day: string): WeeklyStudioPrompt {
  const ws = weekStart(day);
  const idx = Math.abs(Math.floor(dayIndex(ws) / 7)) % WEEKLY_PROMPTS.length;
  const pick = WEEKLY_PROMPTS[idx] ?? WEEKLY_PROMPTS[0];
  if (!pick) throw new Error("WEEKLY_PROMPTS is empty");
  return { ...pick, weekStart: ws };
}

export class RoutinesService {
  readonly time: LearnerTime;
  constructor(private readonly ctx: ServiceContext) {
    this.time = new LearnerTime(ctx);
  }

  list(now: Date = this.ctx.clock.now()): PracticeRoutinesResponse {
    const day = this.time.day(now);
    return {
      items: this.ctx.repos.adaptive.listRoutines(),
      presets: [...ROUTINE_PRESETS],
      weeklyPrompt: weeklyPromptForDay(day),
    };
  }

  create(body: PracticeRoutineCreate, now: Date = this.ctx.clock.now()): PracticeRoutine {
    const at = now.toISOString();
    const active = body.active ?? false;
    if (active) {
      for (const existing of this.ctx.repos.adaptive.listRoutines()) {
        if (existing.active)
          this.ctx.repos.adaptive.saveRoutine({ ...existing, active: false, updatedAt: at });
      }
    }
    const routine: PracticeRoutine = {
      id: newId("rtn"),
      name: body.name,
      active,
      daysMask: body.daysMask ?? 127,
      blocks: body.blocks,
      createdAt: at,
      updatedAt: at,
    };
    return this.ctx.repos.adaptive.saveRoutine(routine);
  }

  update(id: string, body: PracticeRoutineUpdate, now: Date = this.ctx.clock.now()): PracticeRoutine {
    const existing = this.ctx.repos.adaptive.getRoutine(id);
    if (existing === null) throw notFound(`routine ${id}`);
    const at = now.toISOString();
    if (body.active === true && !existing.active) {
      for (const other of this.ctx.repos.adaptive.listRoutines()) {
        if (other.id !== id && other.active) {
          this.ctx.repos.adaptive.saveRoutine({ ...other, active: false, updatedAt: at });
        }
      }
    }
    const next: PracticeRoutine = {
      ...existing,
      ...(body.name === undefined ? {} : { name: body.name }),
      ...(body.active === undefined ? {} : { active: body.active }),
      ...(body.daysMask === undefined ? {} : { daysMask: body.daysMask }),
      ...(body.blocks === undefined ? {} : { blocks: body.blocks }),
      updatedAt: at,
    };
    return this.ctx.repos.adaptive.saveRoutine(next);
  }

  delete(id: string): void {
    const removed = this.ctx.repos.adaptive.deleteRoutine(id);
    if (!removed) throw notFound(`routine ${id}`);
  }
}
