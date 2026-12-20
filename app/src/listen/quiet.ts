import type { Contrast } from "../tutor/ear-examples.ts";
import type { Rebuild } from "./rebuild/types.ts";
import type { Study } from "./studies.ts";
import type { WritingStudy } from "./write/types.ts";

// Change the way a learner responds to a sound while keeping the same score,
// answer, draft and review history. Never transform a learner's own writing.
export function quietStudy(s: Study): Study {
  return { ...s, cue: s.quietCue ?? s.cue, why: s.quietWhy ?? s.why, tryIt: s.quietTryIt ?? s.tryIt };
}

export function quietRebuild(p: Rebuild): Rebuild {
  return {
    ...p,
    cue: p.quietCue ?? p.cue,
    read: p.quietRead ?? p.read,
    tryIt: p.quietTryIt ?? p.tryIt,
    slots: p.slots.map((slot) => ({ ...slot, hint: slot.quietHint ?? slot.hint })),
  };
}

export function quietWriting(w: WritingStudy): WritingStudy {
  return { ...w, cue: w.quietCue ?? w.cue, hint: w.quietHint ?? w.hint, reply: w.quietReply ?? w.reply };
}

export function quietContrast(c: Contrast): Contrast {
  return {
    ...c,
    cue: c.quietCue ?? c.cue,
    predict: c.quietPredict ?? c.predict,
    transfer: c.quietTransfer ?? c.transfer,
  };
}
