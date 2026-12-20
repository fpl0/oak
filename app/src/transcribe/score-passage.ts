import type { TranscriptionDetail } from "@oak/api";
import {
  type KeyPlanEntry,
  type NEvent,
  type PickupSpec,
  R,
  type Rat,
  type SwingSpec,
} from "@oak/content-kit";
import { phraseWindow } from "@oak/grader";
import type { NotationInput } from "@oak/notation";
import { keyAtBar, keySpansOf } from "./keyplan.ts";
import { layerOfTrack, type SongGiven, spanLoop } from "./song.ts";
import { songLead } from "./variation.ts";

export type Excerpt = Pick<
  NotationInput,
  "startBar" | "pickup" | "phrasePickup" | "endsPiece" | "keyChanges"
>;

/** Match the checked phrase, including its pickup, without exposing the rest of the neighbouring phrases.
 * The transport loops whole bars. The staff keeps the actual bar numbers but prints only the heard part. */
export function scorePassage(
  project: Pick<TranscriptionDetail, "given" | "stimulus">,
  given: SongGiven,
  span: [number, number],
  layer: "melody" | "bass" | "chords",
) {
  const events = (project.stimulus?.events ?? []).filter((e) => {
    const part = layerOfTrack(e.track);
    return part === layer || (layer === "chords" && part === "bass");
  });
  return checkedScore(
    events,
    {
      meter: given.meter,
      key: given.key,
      bars: given.bars,
      pickup: songLead(given, project.given?.pickup),
      keyPlan: project.given?.keyPlan,
      swing: project.given?.swing ?? (given.swing ? { subdivision: 8, amount: 1 / 3 } : null),
    },
    span,
    layer === "melody",
  );
}

/** Source events here are only the checked part. X1 supplies its selected answer layer directly. */
export function checkedScore(
  source: readonly NEvent[],
  given: Pick<SongGiven, "meter" | "key" | "bars"> & {
    keyPlan?: readonly KeyPlanEntry[] | null | undefined;
    pickup?: PickupSpec | null;
    swing?: SwingSpec | null;
  },
  span: [number, number],
  melody: boolean,
) {
  const { pickup } = given;
  const loop = spanLoop(span, !!pickup, melody);
  const window = phraseWindow(
    { meter: given.meter, ...(pickup ? { pickup } : {}), answerKey: { phrases: [span] } },
    1,
  );
  const from = R.max([loop.fromBar, 1], window.from);
  const events = source.flatMap((e) => {
    const end = R.min(window.to, R.add(e.onset, e.clipDur ?? e.dur));
    const onset: Rat = R.max(from, e.onset);
    if (!R.lt(onset, end)) return [];
    const dur = R.sub(end, onset);
    return [{ ...e, onset, dur, clipDur: dur }];
  });
  const plan = keySpansOf(given.keyPlan, given.key, given.bars, !!pickup);
  const startBar = loop.fromBar;
  const keyChanges = plan
    .filter((k) => k.fromCycle > startBar && k.fromCycle < startBar + loop.bars)
    .map((k) => ({ bar: k.fromCycle, key: k.key }));
  const excerpt: Excerpt = {
    startBar,
    ...(pickup ? { pickup, phrasePickup: melody } : {}),
    ...(keyChanges.length ? { keyChanges } : {}),
    // The following pickup belongs to a different phrase. Omit its time here.
    endsPiece: !!pickup || span[1] === given.bars,
  };
  return {
    events,
    bars: loop.bars,
    meter: given.meter,
    keySpec: keyAtBar(plan, startBar + (pickup ? 0 : 1)) ?? given.key,
    swing: given.swing ?? null,
    excerpt,
  };
}
