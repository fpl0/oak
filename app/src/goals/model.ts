import type { Album, Goal, GoalCreate, GoalKind, GoalStep } from "@oak/api";

export const places = {
  studio: { label: "Studio", to: "/studio" },
  practice: { label: "Practice", to: "/practice" },
  today: { label: "Today", to: "/" },
  transcribe: { label: "Transcribe", to: "/transcribe" },
  album: { label: "Album", to: "/album" },
} as const;
export const kinds: Record<
  GoalKind,
  { title: string; placeholder: string; how: string; unit: string; target: number | null }
> = {
  project: {
    title: "Project",
    placeholder: "Write my first bass line",
    how: "Choose where to work on each step. Tick it off when you’re done.",
    unit: "step",
    target: null,
  },
  lessons: {
    title: "Lessons",
    placeholder: "Learn something new",
    how: "Oak counts new lessons you finish after creating this goal. Replays don’t count twice.",
    unit: "lesson",
    target: 3,
  },
  days: {
    title: "Practice days",
    placeholder: "Play a little each day",
    how: "Earn one day each time you fill a new dot in your weekly rhythm. Your total carries over to the next week.",
    unit: "day",
    target: 5,
  },
  sessions: {
    title: "Sessions",
    placeholder: "Get back into a rhythm",
    how: "Every session you finish from now on counts, even if you play twice in one day.",
    unit: "session",
    target: 5,
  },
};
export function habitTitle(kind: GoalKind, count: number | null) {
  if (kind === "project" || !count) return "";
  const start = { lessons: "Finish", days: "Practise on", sessions: "Complete" }[kind];
  return `${start} ${count}${kind === "lessons" ? " new" : ""} ${kinds[kind].unit}${count === 1 ? "" : "s"}`;
}
export function emptyStep(): GoalStep {
  return { text: "", destination: "studio", done: false };
}
export function newGoal(pinned: boolean): GoalCreate {
  return {
    title: "",
    kind: "project",
    note: "",
    steps: [emptyStep()],
    pinned,
    target: null,
    targetDate: null,
  };
}
export const independentProjects = {
  compose: {
    title: "Compose from scratch",
    aim: "Hear an idea in your head, then try two endings in Strudel.",
    steps: [
      ["studio", "Hum or tap an idea. Write it in Strudel from memory. Play it and name your first version."],
      [
        "studio",
        "Keep the rhythm and change the ending. Save it. In Versions, choose Compare on your first phrase. Which ending sounds more settled?",
      ],
      ["today", "Before I play it again, I can sing or tap my chosen ending and say where it comes to rest."],
    ],
  },
  transcribe: {
    title: "Transcribe and vary a phrase",
    aim: "Pick out a phrase from a recording by ear, then give it a new ending.",
    steps: [
      [
        "transcribe",
        "Loop one phrase in a recording. Sing or tap it back. Write what you heard in Strudel and save a version.",
      ],
      [
        "transcribe",
        "On another day, sing or tap it before pressing play. Compare your take with the recording. Fix one detail and save a version.",
      ],
      [
        "studio",
        "Keep the opening and write a new ending. Save it. In Versions, choose Compare on the original phrase. Where do they part ways?",
      ],
      [
        "today",
        "Without the recording or code, I can sing or tap both endings and name the first place they differ.",
      ],
    ],
  },
} as const;

export function independentGoal(kind: keyof typeof independentProjects, pinned: boolean): GoalCreate {
  const { title, steps } = independentProjects[kind];
  return {
    ...newGoal(pinned),
    title,
    steps: steps.map(([destination, text]) => ({ destination, text, done: false })),
  };
}

/** A project can take one recording through several listening passes. Keep
 * the pointer with the Transcribe steps so removing them detaches it. */
export function recordingOf(goal: Pick<GoalCreate, "steps">) {
  return goal.steps.find((s) => s.destination === "transcribe" && s.transcriptionId)?.transcriptionId;
}
export function linkRecording(steps: GoalStep[], id?: string): GoalStep[] {
  return steps.map(({ transcriptionId: _, ...step }) =>
    step.destination === "transcribe" && id ? { ...step, transcriptionId: id } : step,
  );
}
export function needsStudioCopy(goal: Goal) {
  return !goal.source && !goal.sketchId && goal.steps.some((s) => s.destination === "studio" && !s.done);
}
export function copyFromRecording(goal: Goal) {
  return !!recordingOf(goal) && needsStudioCopy(goal);
}

/** Offer an alternate source only for a fresh recording project. Preserve
 * every custom checklist, finished step and previous link. */
export function canUseStarterTune(goal: Goal) {
  const starter = independentProjects.transcribe.steps;
  return (
    goal.kind === "project" &&
    !goal.source &&
    !goal.sketchId &&
    !recordingOf(goal) &&
    goal.steps.length === starter.length &&
    goal.steps.every((s, i) => {
      // Also recognise the original, unedited recall instruction in older projects.
      const text =
        i === 1
          ? s.text.replace("sing it before pressing play.", "sing or tap it before pressing play.")
          : s.text;
      return !s.done && s.destination === starter[i]?.[0] && text === starter[i]?.[1];
    })
  );
}

export function starterTuneSteps(): GoalStep[] {
  return [
    {
      destination: "studio",
      done: false,
      text: "Sing or tap the phrase I heard, then play my transcription. Do the notes and rests land where I expected?",
    },
    {
      destination: "studio",
      done: false,
      text: "On another day, sing or tap it before pressing Play. Compare my memory with the first version and fix one detail.",
    },
    {
      destination: "studio",
      done: false,
      text: "Keep the opening and write a different ending. Play both and describe where the two part ways.",
    },
    {
      destination: "today",
      done: false,
      text: "With the editor closed, I can sing or tap both endings and explain which one I kept.",
    },
  ];
}

export function nextStep(goal: Goal): GoalStep | undefined {
  return goal.steps.find((step) => !step.done);
}
export function goalCount(goal: Goal) {
  return `${goal.progress} of ${goal.total} ${kinds[goal.kind].unit}${goal.total === 1 ? "" : "s"}`;
}
export function goalDate(date: string) {
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(date));
}

export type ProjectPlace =
  | { page: GoalStep["destination"] }
  | { page: "track" | "sketch"; sketchId: string }
  | { page: "transcription"; transcriptionId: string };

/** A link from a project is specific. If the step has since changed, never
 * substitute another project just because it happens to be pinned. */
export function projectAt(goals: readonly Goal[], place: ProjectPlace, requested?: string) {
  const relevant = goals.filter((goal) => {
    if (goal.kind !== "project" || goal.progress >= goal.total) return false;
    const step = nextStep(goal);
    if (!step) return false;
    switch (place.page) {
      case "sketch":
        return goal.sketchId === place.sketchId;
      case "track":
        return goal.sketchId === place.sketchId && step.destination === "album";
      case "transcription": {
        const linked = recordingOf(goal);
        // Offer to attach only after an explicit visit from this goal.
        return linked
          ? linked === place.transcriptionId
          : requested === goal.id && step.destination === "transcribe";
      }
      case "studio":
        return !goal.sketchId && !goal.source && !copyFromRecording(goal) && step.destination === "studio";
      default:
        return step.destination === place.page;
    }
  });
  return requested
    ? relevant.find((goal) => goal.id === requested)
    : (relevant.find((goal) => goal.pinned) ?? relevant[0]);
}

/** A song can share a backing sketch with a project. Its release is the
 * whole arrangement, so it isn't a cut of this sketch. Keep Shelf cuts
 * separate even when reading an older album without a shelved flag. */
export function projectCuts(album: Album, songIds: ReadonlySet<string>, sketchId: string) {
  const cuts = (tracks: Album["tracks"], shelf: boolean) =>
    tracks.flatMap((t) =>
      t.side === "Bside" && !t.capstoneId && t.sketchId === sketchId && !songIds.has(t.id)
        ? [{ id: t.id, title: t.title, shelf: shelf || !!t.shelved }]
        : [],
    );
  return [...cuts(album.tracks, false), ...cuts(album.shelf ?? [], true)];
}
