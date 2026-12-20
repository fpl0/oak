import { MessageCircle } from "lucide-react";
import { useTutorContext } from "../tutor/context.ts";
import { prepareQuestion } from "../tutor/drafts.ts";
import { Button } from "../ui/kit/Button.tsx";

// Wording chosen by the activity only. A draft can outlive a change of
// sharing settings, so never insert score text, a filename or a saved note.
const questions = {
  ending:
    "I'm trying to match the last note of a short melody in Strudel. Suggest a listening test using my own voice or a piano note. Let me find the pitch myself.",
  chords:
    "I’m trying two chords over the same bar. Give me one thing to predict and one sound to follow when I compare them. Leave the choice to me.",
  answer:
    "I want to write an answer to a phrase I transcribed. Help me choose one thing to keep and one to change. Let me write the notes.",
  revision:
    "I’ve written an answer to my transcription. Give me a listening test for the last two bars, then ask what made me keep or undo my edit.",
};

export function AskAboutMusic({ kind }: { kind: keyof typeof questions }) {
  const enabled = useTutorContext(
    (s) => s.availability === "ready" && s.subject?.thread.subjectKind === "sketch" && s.subject.tutorOpen,
  );
  if (!enabled) return null;
  return (
    <Button
      size="sm"
      variant="link"
      icon={<MessageCircle className="size-4" aria-hidden />}
      title="Edit the question before sending."
      onClick={() => prepareQuestion(questions[kind])}
    >
      Draft a tutor question
    </Button>
  );
}
