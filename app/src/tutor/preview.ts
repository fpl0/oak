import type { CardData } from "@oak/api";
import type { KeySpec, LintContext, MeterId, UnlockableId } from "@oak/content-kit";
import { keyOf, METERS, tempoOfCode } from "@oak/theory";
import { getOak } from "../lib/oak.ts";
import { useShell } from "../lib/shell-store.ts";
import { toast } from "../ui/kit/Toast.tsx";

/** Old cards were created in 4/4. Local review suggestions inherit the reviewed work's meter. */
export function cardMusic(card: CardData, fallback?: { meter: MeterId; key: KeySpec | null }) {
  const meter =
    card.music && Object.hasOwn(METERS, card.music.meter)
      ? (card.music.meter as MeterId)
      : (fallback?.meter ?? "4/4");
  const key = card.music?.key ? keyOf(card.music.key) : (fallback?.key ?? null);
  const bpm = tempoOfCode(card.code, meter) ?? card.music?.bpm ?? null;
  const bars = Math.max(1, Math.min(16, Math.round(card.bars) || 4));
  return { meter, key, bpm, bars };
}

export function previewDraft(
  code: string,
  music: ReturnType<typeof cardMusic>,
  unlocked: ReadonlySet<string>,
) {
  const { meter, key, bpm, bars } = music;
  const lint: LintContext = {
    profile: "tutor-card",
    allowPreview: true,
    meter,
    key,
    unlocked: unlocked as ReadonlySet<UnlockableId>,
  };
  return { code, lint, band: null, lessonCtx: { meter, key, defaultBpm: bpm ?? 120, loopBars: bars } };
}

/** Tokens can play a cadence and then a note. Opening another token or
 * leaving the tutor cancels all remaining notes, including during loading. */
export function playChords(chords: readonly (readonly number[])[], gapMs = 420): () => void {
  const shell = useShell.getState();
  shell.nowPlaying?.stop();
  let stopped = false;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const item = {
    label: "Tutor · listening example",
    stop() {
      stopped = true;
      for (const timer of timers) clearTimeout(timer);
      if (useShell.getState().nowPlaying === item) shell.setNowPlaying(null);
    },
  };
  shell.setNowPlaying(item);
  void (async () => {
    try {
      const oak = await getOak();
      if (stopped) return;
      if (!(await oak.unlock())) throw new Error("Check your audio output and try again.");
      if (stopped) return;
      await oak.preload({ sounds: [{ s: "piano", notes: chords.flat() }] });
      if (stopped) return;
      for (const [i, notes] of chords.entries()) {
        timers.push(
          setTimeout(() => {
            if (stopped || useShell.getState().nowPlaying !== item) return;
            oak.playNote({
              s: "piano",
              note: [...notes],
              dur: i === chords.length - 1 ? 0.9 : 0.4,
              gain: 0.8,
            });
          }, i * gapMs),
        );
      }
      timers.push(setTimeout(item.stop, Math.max(0, chords.length - 1) * gapMs + 950));
    } catch (error) {
      if (stopped) return;
      item.stop();
      toast.error("The example couldn’t play", error instanceof Error ? error.message : undefined);
    }
  })();
  return item.stop;
}
