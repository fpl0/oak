// Invitations to try something musical. Use only the activity and the evidence still shared with
// this turn. No starter, reference solution, expected pitch or exercise choice is needed here.
import { firstBarToPractice } from "../lib/practice-bar.ts";
import { type ChipId, subjectSections, type TutorSubject } from "./context.ts";

function writingPrompts(s: TutorSubject, code: string): string[] {
  if (s.thread.subjectKind === "sketch") {
    switch (s.studioTask) {
      case "first":
        return [
          "Walk me through hearing one edit in Strudel.",
          "How do I tell a higher note from a longer one?",
        ];
      case "ending":
        return [
          "Help me compare the last two notes by ear without naming the target.",
          "How can I hear whether my ending is too high or too low?",
        ];
      case "beat":
        return [
          "How can I hear the space between the drum hits?",
          "Help me try a rhythm under the same melody.",
        ];
      case "reply":
        return [
          "Help me vary the second bar while keeping the beat.",
          "What should I listen for as my answer loops back?",
        ];
      case "ear":
        return [
          "How can I keep following one voice in a band?",
          "Help me change the reply but keep the opening.",
        ];
      case "chords":
        return [
          "What should I listen for when I try two chords?",
          "How does the bass change a chord’s sound?",
        ];
      case "answer":
        return [
          "Help me plan an answer to my transcription.",
          "How can I reuse a rhythm with different notes?",
        ];
      case "revision":
        return ["Suggest one listening test for my ending.", "Help me describe what changed in my answer."];
    }
  }
  if (!code.replace(/\/\/[^\n]*|setcp[ms]\s*\([^)]*\)/g, "").trim())
    return ["How can I sketch a pulse in Strudel?", "How do I turn a tune in my head into a loop?"];
  if (subjectSections(s).length > 0)
    return ["How could I make one section stand out?", "What could I take away before the return?"];
  if (/\b(?:bass|sub)\s*:/.test(code))
    return ["How can I test where the bass lands?", "What could I mute for one listen?"];
  if (/\bchord\s*\(/.test(code))
    return ["How can I hear one voice through the changes?", "Help me try a different ending."];
  if (/\b(?:note|n)\s*\(/.test(code))
    return ["How could I change the rhythm but keep my tune?", "How can I write an answering phrase?"];
  return ["How can I vary the last beat?", "Help me make space for a second part."];
}

export function suggestedPrompts(s: TutorSubject, excluded: readonly ChipId[] = []): string[] {
  if (!s.tutorOpen) return [];
  const kind = s.thread.subjectKind;
  const code = excluded.includes("code") ? "" : (s.code ?? "");
  const result = excluded.includes("result") ? null : s.lastResult;
  const answer = excluded.includes("answer") ? null : s.answer;
  const passed = result?.status === "pass" || s.passed;
  const where = firstBarToPractice(result ?? null);
  const bar = where === 0 ? "the pickup" : where === null ? null : `bar ${where}`;
  if (result?.status === "error" && code)
    return ["Help me read the first error.", "How can I test one line on its own?"];
  if (kind === "checkpoint")
    return answer?.kind === "checkpoint" && answer.status === "passed"
      ? ["How could I use one of these skills in a new loop?", "Give me a challenge to try by ear."]
      : ["What should I listen for next time?", "Give me a short exercise to try in Strudel."];
  if (kind === "drill") return ["What can I practise slowly?", "Give me a listening cue for the next set."];
  if (kind === "transcription") {
    // A phrase check can pass before the last line is written. Only the
    // finished project is an invitation to turn the transcription into a piece.
    if (s.passed) {
      const transfer = "Give me a short challenge to try from memory.";
      if (s.ladderLevel === 1)
        return [
          "How could I move a kick and keep the pulse?",
          "Where could I leave space for a fill?",
          transfer,
        ];
      if (s.ladderLevel === 2)
        return [
          "How could I lead the bass back to the start?",
          "How can I try a new bass rhythm in Strudel?",
          transfer,
        ];
      if (s.ladderLevel === 3)
        return [
          "How could I write a tune over the changes?",
          "How could I move just one chord voice?",
          transfer,
        ];
      if (s.ladderLevel === 8)
        return [
          "How could I vary just the last return?",
          "Which layer could I leave out for one section?",
          transfer,
        ];
      if (s.ladderLevel && [4, 5, 6].includes(s.ladderLevel))
        return [
          "How could I write an answering phrase?",
          s.ladderLevel === 6
            ? "How can I fit a new tune to the same bass?"
            : "How can I change the ending in Strudel?",
          transfer,
        ];
      return [
        "How could I make a piece from one bar?",
        "How can I check the timing against my recording?",
        transfer,
      ];
    }
    const beat = {
      "2/4": "How can I feel a return every two beats in 2/4?",
      "3/4": "How can I find beat one in 3/4?",
      "4/4": "How can I find beat one?",
      "5/4": "How can I count five beats without losing the pulse?",
      "5/8": "How do I hear the longer group in 5/8?",
      "6/8": "How do I hear the two big beats in 6/8?",
      "7/8": "How can I hear where the longer group falls in 7/8?",
      "9/8": "How do I feel the three big beats in 9/8?",
      "9/8i": "How can I hear the longer group in 9/8?",
      "12/8": "How do I follow the four big beats in 12/8?",
    }[s.editor?.meter ?? "4/4"];
    const replay = bar ? `Help me check the timing in ${bar}.` : beat;
    if (s.ladderLevel === 1)
      return [replay, "How do I separate kick, snare and hats?", "Help me count the gaps in Strudel."];
    if (s.ladderLevel === 2 || s.ladderLevel === 4 || s.ladderLevel === 5)
      return [replay, "How can I hear the shape of the line?", "How can I find a note by ear?"];
    if (s.ladderLevel === 3 || s.ladderLevel === 6)
      return [replay, "How can I follow the bass?", "How do I hear where the chords change?"];
    if (s.ladderLevel === 8)
      return [replay, "How do I spot a changed return?", "How can I check one layer at a time?"];
    return [replay, "How do I match one note to my recording?", "How can I hear the bass under the melody?"];
  }
  if (kind === "capstone" && /^(X\d+|CF-T)$/.test(s.thread.subjectId))
    return [
      "How do I find beat one?",
      "Help me separate bass and melody by ear.",
      "How can I check my draft?",
    ];
  if (kind === "capstone" && s.thread.subjectId === "C5")
    return ["Does my turnaround lead back to bar 1?", "How could my riff answer itself?"];
  if (kind === "capstone" && ["C3", "C4"].includes(s.thread.subjectId))
    return [
      "Does my chorus contrast enough with the verse?",
      "Where could the energy rise?",
      "Is my bass locked to the kick?",
    ];
  if (kind === "sketch" || kind === "track" || kind === "capstone")
    return excluded.includes("code")
      ? ["How do I test a variation by ear?", "What can I listen for on a second pass?"]
      : writingPrompts(s, code);

  if (bar && (result?.status === "fail" || (result?.status === "pass" && result.score < 1))) {
    return [
      passed ? `Help me hear the remaining difference in ${bar}.` : `What should I check first in ${bar}?`,
      s.stepKind === "tap" ? "How can I practise this slowly?" : "How can I check the rhythm on its own?",
    ];
  }
  if (s.stepKind === "make" || s.exerciseKind === "code-make") {
    if (result?.status === "fail")
      return ["Help me understand one unmet check.", "How can I keep my idea while I fix it?"];
    if (passed)
      return ["How could I vary one part and keep the feel?", "Give me a fresh challenge from memory."];
    return ["Which part should I try first?", "Give me one change to try by ear."];
  }
  if (answer?.kind === "by-ear" || s.stepKind === "dictate" || s.exerciseKind === "transcribe-step")
    return passed
      ? ["How could I play it in a new key?", "Help me write a reply to this phrase."]
      : ["How can I catch the rhythm first?", "Help me turn what I hear into Strudel."];
  if (s.stepKind === "sing" || answer?.kind === "sung")
    return answer?.kind === "sung" && answer.quiet
      ? ["How can I practise silently?", "Help me trace the shape of the tune."]
      : ["How can I find my starting pitch?", "Help me practise a small jump."];
  if (s.stepKind === "tap")
    return ["How do I keep the pulse through a rest?", "Help me practise one beat slowly."];
  if (s.stepKind === "notate" || answer?.kind === "staff")
    return ["Where do I start reading?", "How can I check it on the keyboard?"];
  if (s.stepKind === "listen" || s.stepKind === "ear" || s.stepKind === "compare")
    return ["What should I listen for on the next play?", "How could I copy one sound by ear?"];
  if (passed || s.stepKind === "reflect")
    return ["What made this work?", "Give me a new example to try on my own."];
  if (result?.status === "fail") return ["What should I check first?", "How can I test a smaller example?"];
  if (s.stepKind === "predict" || s.stepKind === "investigate" || s.stepKind === "run" || code)
    return ["How do I count the events in this pattern?", "What should I predict before I press Play?"];
  if (s.lessonId) return ["Can you explain this in plain words?", "How could I hear this in a short loop?"];
  return ["How do I make my first beat?", "How can I copy a tune by ear?", "What should I practise today?"];
}
