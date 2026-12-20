import { MessageCircle } from "lucide-react";
import { useEffect, useId } from "react";
import { Button } from "../ui/kit/Button.tsx";
import { useTutorContext } from "./context.ts";
import { closePracticeQuestion, preparePracticeQuestion } from "./drafts.ts";

// Only a choice of authored questions crosses the boundary to General.
// No score, pitch, target, progress record or learner reflection is attached.
const questions = {
  starts:
    "I’m writing a rhythm by ear in Strudel. Give me one way to find the start of a note against the beat, then ask what I hear when I try it. Leave the pattern to me.",
  opening:
    "I’m trying to find the first note of a melody by ear. How can I use a reference pitch to test its height and octave? Give me one short experiment and wait for my guess.",
  pitch:
    "I can hear a melody but I’m unsure about a jump. How can I use a known note and a piano to test the distance by ear? Give me one small experiment, then wait for my guess.",
  chord:
    "I’m finding one voice inside a chord by ear. Give me a listening exercise for following that voice into the next chord. Let me find the notes.",
  holds:
    "I’m comparing a note that rings out with a note followed by a rest. Help me hear where to leave space and try that change in Strudel. Leave the line to me.",
  tone: "I’m trying to match the sound of a Strudel part by ear. Give me one thing to listen for and a reversible test I can make with a single control.",
  answer:
    "I transcribed a line and want to answer it in Strudel. Ask me which detail I’ll keep and give me a listening test for one change. Let me write the reply.",
  choice:
    "I have two replies to the same phrase. Help me listen to A and B in turn, choose which one fits my intention and explain the musical difference in my own words. Leave both replies to me.",
  revision:
    "I’ve played a call and my own answer. Help me compare two possible endings by ear, then ask which one I kept and why. Let me write the notes.",
};
export type PracticeQuestionKind = keyof typeof questions;

export function PracticeQuestion({ kind, stop }: { kind: PracticeQuestionKind; stop(): void }) {
  const owner = `${useId()}:${kind}`;
  const ready = useTutorContext((s) => s.availability === "ready" && !s.subject);
  const queued = useTutorContext((s) => !!s.queue.length);
  useEffect(() => () => closePracticeQuestion(owner), [owner]);
  if (!ready) return null;
  return (
    <Button
      size="sm"
      variant="link"
      disabled={queued}
      icon={<MessageCircle className="size-4" aria-hidden />}
      title="Edit a question in General chat. Your code and audio stay here."
      onClick={() => {
        if (preparePracticeQuestion(owner, questions[kind])) stop();
      }}
    >
      Draft a tutor question
    </Button>
  );
}
