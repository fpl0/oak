import { describe, expect, mock, test } from "bun:test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const NEVER7 =
  /!|congratulations|well done|course complete|you're done|sessions left|days left|countdown|(?<!(never|none is) )required|behind (schedule|pace)|falling behind|failed/i;

mock.module("@tanstack/react-router", () => ({
  Link: ({ children, className, to }: { children?: ReactNode; className?: string; to?: string }) => (
    <a href={to ?? "#mock"} className={className}>
      {children}
    </a>
  ),
  useNavigate: () => () => Promise.resolve(),
}));

mock.module("../../lib/content.ts", () => ({
  useContent: () => ({
    data: {
      families: [
        { id: "fam.chd.quality-7th", title: "Seventh-chord qualities", generator: "chord-quality" },
        { id: "fam.jzz.ii-v", title: "ii-V ear training", generator: "progression" },
      ],
    },
  }),
}));

mock.module("../../lib/queries.ts", () => ({
  usePracticeDiagnostics: () => ({
    data: { leeches: [], shelvedLeeches: [], topConfusions: [], trendDeltas: [] },
  }),
  useLeechAction: () => ({ mutateAsync: async () => ({}), isPending: false }),
  usePracticeRoutines: () => ({
    data: {
      items: [
        {
          id: "rtn_1",
          name: "Jazz Ear & Voicings",
          active: true,
          daysMask: 127,
          blocks: [
            { kind: "due-srs", minutes: 5 },
            { kind: "focus-families", familyIds: ["fam.chd.quality-7th", "fam.jzz.ii-v"], minutes: 8 },
            { kind: "gym-repertoire", songId: null, minutes: 7 },
          ],
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-01T00:00:00.000Z",
        },
      ],
      presets: [
        {
          id: "preset-jazz",
          name: "Jazz Ear & Voicings",
          description: "Seventh chords and ii-V ear training.",
          blocks: [{ kind: "due-srs", minutes: 5 }],
        },
        {
          id: "preset-pocket",
          name: "Pocket & Odd Meters",
          description: "Rhythm echo and odd groupings.",
          blocks: [{ kind: "due-srs", minutes: 4 }],
        },
      ],
      weeklyPrompt: {
        id: "wp-tritone-backdoor",
        weekStart: "2026-11-30",
        title: "Tritone and backdoor cadence",
        brief: "Reharmonise 8 bars in Eb major using one tritone substitution and one backdoor bVII7 chord.",
        key: { tonic: "Eb", mode: "major" },
        meter: "4/4",
        bpm: 96,
        starterCode: 'setcpm(96/4)\n$: chord("<Eb^7 Db7>").voicing().s("piano")',
      },
    },
  }),
  useRoutineCreate: () => ({ mutateAsync: async () => ({}), isPending: false }),
  useRoutineUpdate: () => ({ mutateAsync: async () => ({}), isPending: false }),
  useRoutineDelete: () => ({ mutateAsync: async () => ({}), isPending: false }),
}));

mock.module("../../studio/use-start-sketch.ts", () => ({
  useStartSketch: () => ({ mutateAsync: async () => ({ sketch: { id: "sk_1" } }), isPending: false }),
}));

const { TodayGraduate } = await import("./TodayGraduate.tsx");

describe("TodayGraduate", () => {
  test("renders routine checklist with all pinned family links, presets, weekly prompt, no start-session, and clean NEVER7 copy", () => {
    const html = renderToStaticMarkup(<TodayGraduate />);
    expect(html).toContain('data-testid="today-graduate"');
    expect(html).toContain('data-testid="routine-checklist"');
    expect(html).toContain('data-testid="weekly-prompt-card"');
    expect(html).toContain('data-testid="weekly-prompt-open"');
    expect(html).toContain('data-testid="routine-block-toggle-0"');
    expect(html).toContain("Seventh-chord qualities");
    expect(html).toContain("ii-V ear training");
    expect(html).toContain("Jazz Ear &amp; Voicings");
    expect(html).toContain("Pocket &amp; Odd Meters");
    expect(html).not.toContain('data-testid="start-session"');

    const textOnly = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(NEVER7.test(textOnly)).toBe(false);
  });
});
